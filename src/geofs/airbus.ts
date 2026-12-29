import { addToDisplay } from "./attach";
import { AIRBUS_BARS, drawBars, drawGroundStick } from "./bars";
import { autopilotTargets, isAirbus, isAirborne, isOnGround, readAircraft, type GeofsPage } from "./geofs";
import { createGuidance } from "./guidance";
import { createRoute } from "./route";

const page = window as unknown as GeofsPage;

function createAirbus() {
  const guide = createGuidance();
  const route = createRoute(page);

  return (g: CanvasRenderingContext2D) => {
    // Other Airbuses share this display, so the aircraft is checked on every draw.
    if (!isAirbus(page)) return;
    if (isOnGround(page)) return drawGroundStick(g, page.controls?.pitch ?? 0, page.controls?.roll ?? 0);

    const targets = autopilotTargets(page) ?? route();
    const now = readAircraft(page, performance.now() / 1000);
    if (targets && now && isAirborne(page)) drawBars(g, now, guide(now, targets), AIRBUS_BARS);
  };
}

// The name dates from the A350-only versions, so an old copy left installed does not draw a second set of bars.
addToDisplay(page, "PFDAirbus", "a350FlightDirectorLoaded", createAirbus());
