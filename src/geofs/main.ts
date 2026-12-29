import { AIRBUS_BARS, BOEING_BARS, drawBars, drawGroundStick, drawModes } from "./bars";
import {
  autopilotTargets, isAirbus, isAirborne, isBoeing, isOnGround, readAircraft, readToga, type GeofsPage, type Renderer,
} from "./geofs";
import { createGuidance } from "./guidance";
import { createRoute } from "./route";
import { createPathFilter, createToga } from "./toga";

const page = window as unknown as GeofsPage & { a350FlightDirectorLoaded?: boolean };

type Renderers = NonNullable<NonNullable<GeofsPage["instruments"]>["renderers"]>;
type Draw = (g: CanvasRenderingContext2D) => void;

/** Draws on top of a GeoFS cockpit display. */
function addTo(renderers: Renderers, name: string, draw: Draw) {
  const drawDisplay = renderers[name];
  if (!drawDisplay) return;
  renderers[name] = function (renderer: Renderer) {
    drawDisplay.call(this, renderer);
    try {
      draw(renderer.canvasAPI.context);
    } catch (error) {
      // Never let the add-on take the cockpit display down with it.
      console.error("[flight director]", error);
    }
  };
}

function createAirbus(): Draw {
  const guide = createGuidance();
  const route = createRoute(page);

  return (g) => {
    // Other Airbuses share this display, so the aircraft is checked on every draw.
    if (!isAirbus(page)) return;
    if (isOnGround(page)) return drawGroundStick(g, page.controls?.pitch ?? 0, page.controls?.roll ?? 0);

    const targets = autopilotTargets(page) ?? route();
    const now = readAircraft(page, performance.now() / 1000);
    if (targets && now && isAirborne(page)) drawBars(g, now, guide(now, targets), AIRBUS_BARS);
  };
}

function createBoeing(): Draw {
  const guide = createGuidance();
  const route = createRoute(page);
  const toga = createToga();
  const pathAfterGoAround = createPathFilter();

  return (g) => {
    if (!isBoeing(page)) return;
    const now = readAircraft(page, performance.now() / 1000);
    const input = now && readToga(page, now);
    if (!now || !input) return;

    const climb = toga(input);
    const autopilot = autopilotTargets(page);
    const path = pathAfterGoAround(climb?.phase === "go-around", autopilot ? null : route());

    if (climb) {
      const turning = climb.mayTurn && path;
      const { bankDeg } = guide(now, { headingDeg: turning ? path.headingDeg : climb.headingDeg });
      // Wings level until the wheels are off the runway.
      drawBars(g, now, { pitchDeg: climb.pitchDeg, bankDeg: input.onGround ? 0 : bankDeg }, BOEING_BARS);
      return drawModes(g, turning ? "LNAV" : "TO/GA", "TO/GA");
    }

    const targets = autopilot ?? path;
    // The bars go away in the last 50 ft, where the landing is flown by looking outside.
    if (!targets || !isAirborne(page)) return;
    drawBars(g, now, guide(now, targets), BOEING_BARS);
    // With the autopilot on, GeoFS shows its own modes here.
    if (path) drawModes(g, path.onBeam ? "VOR/LOC" : "LNAV", path.belowGlideslopeDeg !== null ? "G/S" : path.altitudeFt === undefined ? "" : "VNAV");
  };
}

// Running the script twice would draw everything twice.
// The name dates from the A350-only versions, so an old copy left installed does not draw a second set of bars.
if (!page.a350FlightDirectorLoaded) {
  page.a350FlightDirectorLoaded = true;
  const wait = setInterval(() => {
    const renderers = page.instruments?.renderers;
    if (!renderers?.PFDAirbus || !renderers.PFDBoeing || !page.geofs?.aircraft?.instance) return;
    clearInterval(wait);
    addTo(renderers, "PFDAirbus", createAirbus());
    addTo(renderers, "PFDBoeing", createBoeing());
  }, 500);
}
