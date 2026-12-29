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
    y: clamp((now.pitchDeg - command.pitchDeg) * PX_PER_PITCH_DEGREE, -TRAVEL, TRAVEL),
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
    g.moveTo(CENTRE.x - HALF_LENGTH, CENTRE.y + y);
    g.lineTo(CENTRE.x + HALF_LENGTH, CENTRE.y + y);
    g.moveTo(CENTRE.x + x, CENTRE.y - HALF_LENGTH);
    g.lineTo(CENTRE.x + x, CENTRE.y + HALF_LENGTH);
    g.stroke();
  }
  g.restore();
}
