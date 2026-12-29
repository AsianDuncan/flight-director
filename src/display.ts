import { clamp, DEG, wrap180, wrap360 } from "./flight-math";
import type { Command, Sensors, Targets } from "./guidance";

export type CueStyle = "cross" | "vbar";

export const SIZE = { width: 640, height: 480 };
const CX = SIZE.width / 2;
const CY = 225;
const PX_PER_DEG = 8;
const MAX_TRAVEL = 90;

/**
 * Where the bars sit relative to the aircraft symbol.
 * Cross-pointer: y is the pitch bar and x the roll bar. V-bar: y moves it, tiltDeg rolls it.
 * Screen y grows downward, so a pitch-up command is negative.
 */
export function cuePosition(s: Pick<Sensors, "pitchDeg" | "bankDeg">, c: Pick<Command, "pitchDeg" | "bankDeg">) {
  const pitchError = c.pitchDeg - s.pitchDeg;
  const bankError = c.bankDeg - s.bankDeg;
  return {
    x: clamp(bankError * 3, -MAX_TRAVEL, MAX_TRAVEL) + 0,
    y: clamp(-pitchError * PX_PER_DEG, -MAX_TRAVEL, MAX_TRAVEL) + 0,
    tiltDeg: clamp(bankError, -45, 45),
  };
}

export interface Frame {
  sensors: Sensors;
  targets: Targets;
  command: Command;
  verticalSpeedFpm: number;
  cue: CueStyle;
}

type Ctx = CanvasRenderingContext2D;

const FONT = "ui-monospace, Menlo, Consolas, monospace";
const CUE = "#ff5cf4";
const TARGET = "#4de3ff";

function line(g: Ctx, x1: number, y1: number, x2: number, y2: number) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function label(g: Ctx, text: string, x: number, y: number, color = "#fff", align: CanvasTextAlign = "center", size = 15) {
  g.font = `600 ${size}px ${FONT}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillText(text, x, y);
}

function drawHorizon(g: Ctx, s: Sensors) {
  g.save();
  g.translate(CX, CY);
  g.rotate(-s.bankDeg * DEG);
  g.translate(0, s.pitchDeg * PX_PER_DEG);
  g.fillStyle = "#1f6fc4";
  g.fillRect(-900, -1200, 1800, 1200);
  g.fillStyle = "#7a4f26";
  g.fillRect(-900, 0, 1800, 1200);
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  line(g, -900, 0, 900, 0);
  for (let deg = -30; deg <= 30; deg += 5) {
    if (deg === 0 || Math.abs(deg - s.pitchDeg) > 16) continue;
    const half = deg % 10 === 0 ? 45 : 22;
    const y = -deg * PX_PER_DEG;
    line(g, -half, y, half, y);
    if (deg % 10 === 0) {
      label(g, String(Math.abs(deg)), -half - 16, y);
      label(g, String(Math.abs(deg)), half + 16, y);
    }
  }
  g.restore();
}

function drawBankScale(g: Ctx, s: Sensors) {
  const r = 170;
  g.save();
  g.translate(CX, CY);
  g.save();
  g.rotate(-s.bankDeg * DEG);
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  for (const mark of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    g.save();
    g.rotate(mark * DEG);
    line(g, 0, -r, 0, -r - (mark % 30 === 0 ? 16 : 9));
    g.restore();
  }
  g.restore();
  g.fillStyle = "#ffd84d";
  g.beginPath();
  g.moveTo(0, -r + 2);
  g.lineTo(-9, -r + 17);
  g.lineTo(9, -r + 17);
  g.fill();
  g.restore();
}

function drawCue(g: Ctx, f: Frame) {
  const { x, y, tiltDeg } = cuePosition(f.sensors, f.command);
  g.save();
  g.translate(CX, CY);
  g.lineCap = "round";
  if (f.cue === "cross") {
    g.lineWidth = 9;
    g.strokeStyle = "#0008";
    line(g, -85, y, 85, y);
    line(g, x, -85, x, 85);
    g.lineWidth = 5;
    g.strokeStyle = CUE;
    line(g, -85, y, 85, y);
    line(g, x, -85, x, 85);
  } else {
    // The inverted V sits just above the triangular aircraft symbol when centred.
    g.translate(0, y);
    g.rotate(tiltDeg * DEG);
    g.beginPath();
    g.moveTo(-96, 31);
    g.lineTo(0, -7);
    g.lineTo(96, 31);
    g.lineWidth = 11;
    g.strokeStyle = "#0008";
    g.stroke();
    g.lineWidth = 7;
    g.strokeStyle = CUE;
    g.stroke();
  }
  g.restore();
}

function drawAircraftSymbol(g: Ctx, cue: CueStyle) {
  g.save();
  g.translate(CX, CY);
  g.fillStyle = "#ffd84d";
  g.strokeStyle = "#111";
  g.lineWidth = 2;
  g.beginPath();
  if (cue === "vbar") {
    g.moveTo(0, 0);
    g.lineTo(-78, 32);
    g.lineTo(0, 17);
    g.lineTo(78, 32);
    g.closePath();
  } else {
    g.rect(-120, -4, 65, 8);
    g.rect(55, -4, 65, 8);
    g.rect(-5, -5, 10, 10);
  }
  g.fill();
  g.stroke();
  g.restore();
}

function drawTape(g: Ctx, x: number, value: number, target: number | null, stepSize: number, pxPerUnit: number, title: string) {
  const w = 82;
  const top = 45;
  const h = 360;
  g.save();
  g.beginPath();
  g.rect(x, top, w, h);
  g.clip();
  g.fillStyle = "#0b1220d9";
  g.fillRect(x, top, w, h);
  const span = h / 2 / pxPerUnit;
  for (let v = Math.ceil((value - span) / stepSize) * stepSize; v <= value + span; v += stepSize) {
    if (v >= 0) label(g, String(v), x + w / 2, CY - (v - value) * pxPerUnit, "#c9d3e3");
  }
  if (target !== null) {
    const y = clamp(CY - (target - value) * pxPerUnit, top + 4, top + h - 4);
    g.strokeStyle = TARGET;
    g.lineWidth = 5;
    line(g, x, y, x + w, y);
  }
  g.fillStyle = "#000";
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  g.fillRect(x + 2, CY - 16, w - 4, 32);
  g.strokeRect(x + 2, CY - 16, w - 4, 32);
  label(g, String(Math.round(value)), x + w / 2, CY, "#fff", "center", 20);
  g.restore();
  label(g, title, x + w / 2, 27, "#fff", "center", 13);
}

function drawHeading(g: Ctx, f: Frame) {
  const { headingDeg, trackDeg } = f.sensors;
  const top = 420;
  const px = 6;
  g.save();
  g.beginPath();
  g.rect(110, top, 420, 60);
  g.clip();
  g.fillStyle = "#0b1220";
  g.fillRect(110, top, 420, 60);
  g.strokeStyle = "#c9d3e3";
  g.lineWidth = 2;
  for (let d = Math.ceil((headingDeg - 36) / 10) * 10; d <= headingDeg + 36; d += 10) {
    const x = CX + (d - headingDeg) * px;
    line(g, x, top, x, top + 8);
    label(g, String(wrap360(d) || 360).padStart(3, "0"), x, top + 20, "#c9d3e3", "center", 13);
  }
  const bug = CX + clamp(wrap180(f.targets.directionDeg - headingDeg) * px, -205, 205);
  g.strokeStyle = TARGET;
  g.lineWidth = 5;
  line(g, bug, top, bug, top + 12);
  const track = CX + clamp(wrap180(trackDeg - headingDeg) * px, -205, 205);
  g.fillStyle = "#7dff9a";
  g.beginPath();
  g.moveTo(track, top + 1);
  g.lineTo(track - 7, top + 12);
  g.lineTo(track + 7, top + 12);
  g.fill();
  g.fillStyle = "#000";
  g.fillRect(CX - 32, top + 32, 64, 26);
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  g.strokeRect(CX - 32, top + 32, 64, 26);
  label(g, String(Math.round(headingDeg) % 360 || 360).padStart(3, "0"), CX, top + 46, "#fff", "center", 18);
  g.restore();
}

export function draw(g: Ctx, f: Frame) {
  g.clearRect(0, 0, SIZE.width, SIZE.height);
  g.save();
  g.beginPath();
  g.rect(0, 0, SIZE.width, 420);
  g.clip();
  drawHorizon(g, f.sensors);
  g.restore();
  g.fillStyle = "#0b1220";
  g.fillRect(0, 420, SIZE.width, 60);
  drawBankScale(g, f.sensors);
  drawAircraftSymbol(g, f.cue);
  drawCue(g, f);
  drawTape(g, 12, f.sensors.airspeedKt, null, 10, 3, "KIAS");
  drawTape(g, SIZE.width - 94, f.sensors.altitudeFt, f.targets.altitudeFt, 100, 0.4, "ALT FT");
  drawHeading(g, f);
  label(g, `VS ${Math.round(f.verticalSpeedFpm / 10) * 10 + 0}`, SIZE.width - 53, 450, "#fff", "center", 15);
  label(g, f.targets.lateralMode, 53, 450, "#7dff9a", "center", 15);
}
