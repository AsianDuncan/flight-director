import { clamp } from "../flight-math";
import type { Reading, Targets } from "./guidance";

const FIELDS = [
  { key: "altitudeFt", label: "ALT ft", min: 0, max: 43000, step: 100 },
  { key: "headingDeg", label: "HDG °", min: 0, max: 360, step: 1 },
  { key: "verticalSpeedFpm", label: "V/S ft/min", min: 100, max: 4000, step: 100 },
] as const;

const CSS = `
#a350-fd{position:fixed;top:56px;left:12px;z-index:1000;padding:8px;border-radius:8px;background:#101826e6;color:#fff;font:13px system-ui,sans-serif;display:flex;gap:8px;align-items:end}
#a350-fd[hidden]{display:none}
#a350-fd label{display:grid;gap:3px}
#a350-fd input{width:76px;height:30px;box-sizing:border-box;padding:0 6px;border:1px solid #52627d;border-radius:5px;background:#05090f;color:#4de3ff;font:15px ui-monospace,monospace}
#a350-fd input:disabled{opacity:.6}
#a350-fd button{height:30px;padding:0 10px;border:1px solid #52627d;border-radius:5px;background:#22304a;color:#fff;font:inherit;cursor:pointer}
#a350-fd button[aria-pressed=true]{background:#0b6b2a;border-color:#00ff08}
#a350-fd :focus-visible{outline:2px solid #4de3ff}`;

/** The small target panel. It exists because GeoFS hides its own while the autopilot is off. */
export function createPanel() {
  const targets: Targets = { altitudeFt: 5000, headingDeg: 0, verticalSpeedFpm: 1800 };
  let on = true;

  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);

  const root = document.createElement("div");
  root.id = "a350-fd";
  root.hidden = true;

  const power = document.createElement("button");
  power.type = "button";
  power.textContent = "FD";
  power.title = "Flight director on or off";
  power.setAttribute("aria-pressed", "true");
  power.addEventListener("click", () => {
    on = !on;
    power.setAttribute("aria-pressed", String(on));
    power.blur();
  });
  root.append(power);

  const inputs = FIELDS.map((f) => {
    const input = document.createElement("input");
    Object.assign(input, { type: "number", min: f.min, max: f.max, step: f.step });
    input.addEventListener("change", () => {
      if (Number.isFinite(input.valueAsNumber)) targets[f.key] = clamp(input.valueAsNumber, f.min, f.max);
      show(targets);
    });
    const label = document.createElement("label");
    label.append(f.label, input);
    root.append(label);
    return input;
  });

  const sync = document.createElement("button");
  sync.type = "button";
  sync.textContent = "Hold now";
  sync.title = "Set altitude and heading to what you are flying now";
  root.append(sync);

  // GeoFS flies with the keyboard, so typing here must not reach it.
  for (const type of ["keydown", "keyup", "keypress"]) {
    root.addEventListener(type, (e) => {
      e.stopPropagation();
      if ((e as KeyboardEvent).key === "Enter" && e.target instanceof HTMLInputElement) e.target.blur();
    });
  }
  document.body.append(root);

  function show(t: Targets) {
    FIELDS.forEach((f, i) => {
      const text = String(Math.round(t[f.key]));
      if (document.activeElement !== inputs[i] && inputs[i].value !== text) inputs[i].value = text;
    });
  }

  return {
    targets,
    isOn: () => on,
    setVisible(visible: boolean) { root.hidden = !visible; },
    holdNow(r: Reading) {
      targets.altitudeFt = clamp(Math.round(r.altitudeFt / 100) * 100, 0, 43000);
      targets.headingDeg = Math.round(r.headingDeg) % 360;
      show(targets);
    },
    onHoldNow(action: () => void) {
      sync.addEventListener("click", () => { action(); sync.blur(); });
    },
    /** Shows the autopilot's targets, locked, or hands the panel back to the pilot. */
    follow(autopilot: Targets | null) {
      if (autopilot) {
        targets.altitudeFt = autopilot.altitudeFt;
        targets.headingDeg = autopilot.headingDeg;
        targets.verticalSpeedFpm = autopilot.verticalSpeedFpm;
      }
      for (const el of [...inputs, sync]) el.disabled = autopilot !== null;
      show(targets);
    },
  };
}
