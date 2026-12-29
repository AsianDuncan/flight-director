import { clamp } from "../flight-math";
import type { Command, Reading } from "./guidance";

/** Where GeoFS draws the aircraft symbol, and its pitch scale. The same on its Airbus and Boeing displays. */
const CENTRE = { x: 223, y: 245 };
const PX_PER_PITCH_DEGREE = 5;
const PX_PER_BANK_DEGREE = 2.4;
const TRAVEL = 60;
const MODE_GREEN = "#00ff08";

export interface BarStyle {
  color: string;
  /** Half the length of the horizontal and of the vertical bar. */
  halfWidth: number;
  halfHeight: number;
}

export const AIRBUS_BARS: BarStyle = { color: "#00ff08", halfWidth: 62, halfHeight: 62 };
export const BOEING_BARS: BarStyle = { color: "#d67bff", halfWidth: 76, halfHeight: 67 };

/** Bar offsets from the aircraft symbol in pixels. Up is negative, as on any canvas. */
export function barOffsets(now: Pick<Reading, "pitchDeg" | "bankDeg">, command: Command) {
  return {
    x: clamp((command.bankDeg - now.bankDeg) * PX_PER_BANK_DEGREE, -TRAVEL, TRAVEL),
    y: command.pitchDeg === null ? null : clamp((now.pitchDeg - command.pitchDeg) * PX_PER_PITCH_DEGREE, -TRAVEL, TRAVEL),
  };
}

export function drawBars(g: CanvasRenderingContext2D, now: Reading, command: Command, style: BarStyle) {
  const { x, y } = barOffsets(now, command);
  g.save();
  g.lineCap = "butt";
  g.lineWidth = 4;
  g.strokeStyle = style.color;
  g.beginPath();
  if (y !== null) {
    g.moveTo(CENTRE.x - style.halfWidth, CENTRE.y + y);
    g.lineTo(CENTRE.x + style.halfWidth, CENTRE.y + y);
  }
  g.moveTo(CENTRE.x + x, CENTRE.y - style.halfHeight);
  g.lineTo(CENTRE.x + x, CENTRE.y + style.halfHeight);
  g.stroke();
  g.restore();
}

/** What the bars are following, where the Boeing display shows its roll and pitch modes. */
export function drawModes(g: CanvasRenderingContext2D, roll: string, pitch: string) {
  g.save();
  g.fillStyle = MODE_GREEN;
  g.textAlign = "center";
  g.font = "18px sans-serif";
  g.fillText(roll, 230, 20);
  g.fillText(pitch, 325, 20);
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
