import "./style.css";
import { followBars, newAircraft, readSensors, step, verticalSpeed, type Stick } from "./aircraft";
import { draw, SIZE, type CueStyle } from "./display";
import { clamp } from "./flight-math";
import { computeCommand, type LateralMode, type Targets } from "./guidance";

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>("pfd");
const ratio = Math.max(1, window.devicePixelRatio || 1);
canvas.width = SIZE.width * ratio;
canvas.height = SIZE.height * ratio;
const g = canvas.getContext("2d")!;
g.scale(ratio, ratio);

/** Reads a number field, keeping the last good value while the field is empty or invalid. */
function numberField(id: string) {
  const input = el<HTMLInputElement>(id);
  let value = input.valueAsNumber;
  input.addEventListener("input", () => {
    if (Number.isFinite(input.valueAsNumber)) value = clamp(input.valueAsNumber, +input.min, +input.max);
  });
  input.addEventListener("change", () => { input.value = String(value); });
  return () => value;
}

// Hand the arrow keys back to the aircraft once a menu choice is made.
document.querySelectorAll("select").forEach((s) => s.addEventListener("change", () => s.blur()));

const altitude = numberField("altitude");
const direction = numberField("direction");
const rate = numberField("rate");
const speed = numberField("speed");
const windFrom = numberField("wind-from");
const windSpeed = numberField("wind-speed");
const mode = el<HTMLSelectElement>("mode");
const cue = el<HTMLSelectElement>("cue");
const demo = el<HTMLInputElement>("demo");
const pause = el<HTMLButtonElement>("pause");

let aircraft = newAircraft();
let paused = false;
const held = new Set<string>();
const KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

window.addEventListener("keydown", (e) => {
  const inField = e.target instanceof HTMLElement && e.target.matches("input[type=number], select");
  if (inField) {
    if (e.key === "Enter") (e.target as HTMLElement).blur();
    return;
  }
  if (KEYS.includes(e.key)) {
    e.preventDefault();
    held.add(e.key);
  }
});
window.addEventListener("keyup", (e) => held.delete(e.key));
window.addEventListener("blur", () => held.clear());

document.querySelectorAll<HTMLButtonElement>("[data-key]").forEach((b) => {
  const key = b.dataset.key!;
  b.addEventListener("pointerdown", (e) => {
    b.setPointerCapture(e.pointerId);
    held.add(key);
  });
  for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) {
    b.addEventListener(end, () => held.delete(key));
  }
});

pause.addEventListener("click", () => {
  paused = !paused;
  pause.textContent = paused ? "Resume" : "Pause";
});
el("reset").addEventListener("click", () => { aircraft = newAircraft(); });

const stickFromKeys = (): Stick => ({
  pitch: Number(held.has("ArrowUp")) - Number(held.has("ArrowDown")),
  roll: Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft")),
});

const targets = (): Targets => ({
  altitudeFt: altitude(),
  directionDeg: direction(),
  verticalSpeedFpm: rate(),
  lateralMode: mode.value as LateralMode,
});

const STEP_S = 1 / 60;
let last = performance.now();
let owed = 0;

function frame(now: number) {
  // A hidden tab stops calling us; skip that gap instead of flying it all at once.
  owed += Math.min((now - last) / 1000, 0.25);
  last = now;
  aircraft = { ...aircraft, airspeedKt: speed() };
  const wind = { fromDeg: windFrom(), speedKt: windSpeed() };
  const command = () => computeCommand(readSensors(aircraft, wind), targets());
  for (; owed >= STEP_S; owed -= STEP_S) {
    if (paused) continue;
    aircraft = step(aircraft, demo.checked ? followBars(aircraft, command()) : stickFromKeys(), STEP_S);
  }
  draw(g, {
    sensors: readSensors(aircraft, wind),
    targets: targets(),
    command: command(),
    verticalSpeedFpm: verticalSpeed(aircraft),
    cue: cue.value as CueStyle,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
