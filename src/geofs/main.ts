import { drawBars } from "./bars";
import { autopilotTargets, isA350, isAirborne, readAircraft, type GeofsPage } from "./geofs";
import { createGuidance } from "./guidance";
import { createPanel } from "./panel";

const page = window as unknown as GeofsPage;

function start(renderers: NonNullable<NonNullable<GeofsPage["instruments"]>["renderers"]>) {
  const panel = createPanel();
  const guide = createGuidance();
  const now = () => readAircraft(page, performance.now() / 1000);
  let wasA350 = false;

  panel.onHoldNow(() => {
    const r = now();
    if (r) panel.holdNow(r);
  });

  setInterval(() => {
    const active = isA350(page);
    if (active && !wasA350) {
      const r = now();
      if (!r) return;
      panel.holdNow(r);
      if (!isAirborne(page)) panel.targets.altitudeFt = Math.ceil(r.altitudeFt / 1000) * 1000 + 5000;
    }
    wasA350 = active;
    panel.setVisible(active);
    if (active) panel.follow(autopilotTargets(page, panel.targets));
  }, 250);

  // Other Airbuses share this display, so the aircraft is checked on every draw.
  const drawDisplay = renderers.PFDAirbus;
  renderers.PFDAirbus = function (renderer) {
    drawDisplay.call(this, renderer);
    try {
      if (!isA350(page) || !panel.isOn() || !isAirborne(page)) return;
      const r = now();
      if (r) drawBars(renderer.canvasAPI.context, r, guide(r, autopilotTargets(page, panel.targets) ?? panel.targets));
    } catch (error) {
      // Never let the add-on take the cockpit display down with it.
      console.error("[A350 flight director]", error);
    }
  };
}

const wait = setInterval(() => {
  const renderers = page.instruments?.renderers;
  if (!renderers?.PFDAirbus || !page.geofs?.aircraft?.instance) return;
  clearInterval(wait);
  start(renderers);
}, 500);
