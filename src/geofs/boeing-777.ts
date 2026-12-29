import { addToDisplay } from "./attach";
import { B777_BARS, drawBars, drawModes } from "./bars";
import { autopilotTargets, groundTrack, is777300ER, isAirborne, readAircraft, readToga, type GeofsPage } from "./geofs";
import { createGuidance } from "./guidance";
import { createRoute } from "./route";
import { createPathFilter, createToga } from "./toga";

const page = window as unknown as GeofsPage;

function create777() {
  const guide = createGuidance();
  const route = createRoute(page);
  const toga = createToga();
  const pathAfterGoAround = createPathFilter();

  return (g: CanvasRenderingContext2D) => {
    if (!is777300ER(page)) return;
    const now = readAircraft(page, performance.now() / 1000);
    const input = now && readToga(page, now);
    if (!now || !input) return;

    // Steering by the track over the ground instead of the nose corrects for crosswind.
    const track = input.onGround ? now.headingDeg : groundTrack(page) ?? now.headingDeg;
    const overGround = { ...now, headingDeg: track };

    const climb = toga({ ...input, headingDeg: track });
    const autopilot = autopilotTargets(page);
    const path = pathAfterGoAround(climb?.phase === "go-around", autopilot ? null : route());

    if (climb) {
      const turning = climb.mayTurn && path;
      const { bankDeg } = guide(overGround, { headingDeg: turning ? path.headingDeg : climb.headingDeg });
      // Wings level until the wheels are off the runway.
      drawBars(g, now, { pitchDeg: climb.pitchDeg, bankDeg: input.onGround ? 0 : bankDeg }, B777_BARS);
      return drawModes(g, turning ? "LNAV" : "TO/GA", "TO/GA");
    }

    const targets = autopilot ?? path;
    // The bars go away in the last 50 ft, where the landing is flown by looking outside.
    if (!targets || !isAirborne(page)) return;
    // The GeoFS autopilot holds a heading, so with it on the bars do too.
    drawBars(g, now, guide(autopilot ? now : overGround, targets), B777_BARS);
    // With the autopilot on, GeoFS shows its own modes here.
    if (path) drawModes(g, path.onBeam ? "VOR/LOC" : "LNAV", path.belowGlideslopeDeg !== null ? "G/S" : path.altitudeFt === undefined ? "" : "VNAV");
  };
}

addToDisplay(page, "PFDBoeing", "boeing777FlightDirectorLoaded", create777());
