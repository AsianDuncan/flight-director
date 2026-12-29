import { drawBars, drawGroundStick } from "./bars";
import { autopilotTargets, isSupported, isAirborne, isOnGround, readAircraft, type GeofsPage } from "./geofs";
import { createGuidance } from "./guidance";
import { createRoute } from "./route";

const page = window as unknown as GeofsPage & { a350FlightDirectorLoaded?: boolean };

function start(renderers: NonNullable<NonNullable<GeofsPage["instruments"]>["renderers"]>) {
  const guide = createGuidance();
  const route = createRoute(page);

  // Other Airbuses share this display, so the aircraft is checked on every draw.
  const drawDisplay = renderers.PFDAirbus;
  renderers.PFDAirbus = function (renderer) {
    drawDisplay.call(this, renderer);
    try {
      if (!isSupported(page)) return;
      const g = renderer.canvasAPI.context;
      if (isOnGround(page)) return drawGroundStick(g, page.controls?.pitch ?? 0, page.controls?.roll ?? 0);

      const targets = autopilotTargets(page) ?? route();
      const now = readAircraft(page, performance.now() / 1000);
      if (targets && now && isAirborne(page)) drawBars(g, now, guide(now, targets));
    } catch (error) {
      // Never let the add-on take the cockpit display down with it.
      console.error("[Airbus flight director]", error);
    }
  };
}

// Running the script twice would draw everything twice.
// The name dates from the A350-only versions, so an old copy left installed does not draw a second set of bars.
if (!page.a350FlightDirectorLoaded) {
  page.a350FlightDirectorLoaded = true;
  const wait = setInterval(() => {
    const renderers = page.instruments?.renderers;
    if (!renderers?.PFDAirbus || !page.geofs?.aircraft?.instance) return;
    clearInterval(wait);
    start(renderers);
  }, 500);
}
