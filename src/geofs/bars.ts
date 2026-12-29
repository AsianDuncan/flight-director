import { clamp } from "../flight-math";
import type { Command, Reading } from "./guidance";

/** Where GeoFS draws the aircraft symbol on its 512 x 512 Airbus display, and its pitch scale. */
const CENTRE = { x: 223, y: 245 };
const PX_PER_PITCH_DEGREE = 5;
const PX_PER_BANK_DEGREE = 2.4;
const TRAVEL = 60;
const HALF_LENGTH = 62;
const GREEN = "#00ff08";

/** Bar offsets from the aircraft symbol in pixels. Up is negative, as on any canvas. */
export function barOffsets(now: Pick<Reading, "pitchDeg" | "bankDeg">, command: Command) {
  return {
    x: clamp((command.bankDeg - now.bankDeg) * PX_PER_BANK_DEGREE, -TRAVEL, TRAVEL),
    y: command.pitchDeg === null ? null : clamp((now.pitchDeg - command.pitchDeg) * PX_PER_PITCH_DEGREE, -TRAVEL, TRAVEL),
  };
}

export function drawBars(g: CanvasRenderingContext2D, now: Reading, command: Command) {
  const { x, y } = barOffsets(now, command);
  g.save();
  g.lineCap = "butt";
  for (const [width, colour] of [[7, "#000"], [4, GREEN]] as const) {
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.beginPath();
    if (y !== null) {
      g.moveTo(CENTRE.x - HALF_LENGTH, CENTRE.y + y);
      g.lineTo(CENTRE.x + HALF_LENGTH, CENTRE.y + y);
    }
    g.moveTo(CENTRE.x + x, CENTRE.y - HALF_LENGTH);
    g.lineTo(CENTRE.x + x, CENTRE.y + HALF_LENGTH);
    g.stroke();
  }
  g.restore();
}

/** The box the sidestick cross can travel in: half width and half height. */
const BOX = { x: 94, y: 75 };
const CORNER = 17;

/** The Airbus ground picture: four corners, and a cross that moves with the sidestick. */
export function drawGroundStick(g: CanvasRenderingContext2D, pitch: number, roll: number) {
  const x = CENTRE.x + clamp(roll, -1, 1) * BOX.x;
  const y = CENTRE.y - clamp(pitch, -1, 1) * BOX.y;
  g.save();
  g.lineCap = "butt";
  g.lineWidth = 3;
  g.strokeStyle = "#fff";
  g.beginPath();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = CENTRE.x + sx * BOX.x;
    const cy = CENTRE.y + sy * BOX.y;
    g.moveTo(cx - sx * CORNER, cy);
    g.lineTo(cx, cy);
    g.lineTo(cx, cy - sy * CORNER);
  }
  // Open in the middle, so the aircraft symbol stays visible.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    g.moveTo(x + dx * 5, y + dy * 5);
    g.lineTo(x + dx * 18, y + dy * 18);
  }
  g.stroke();
  g.restore();
}
