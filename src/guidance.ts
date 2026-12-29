import {
  clamp, DEG, FPM_PER_KNOT, trimAngleOfAttack, trueAirspeed, windCorrection, wrap180,
} from "./flight-math";

/** What the flight director reads: air data, heading source and navigation. */
export interface Sensors {
  altitudeFt: number;
  airspeedKt: number;
  temperatureC: number;
  headingDeg: number;
  /** Ground track and speed, as GPS would report them. */
  trackDeg: number;
  groundSpeedKt: number;
  pitchDeg: number;
  bankDeg: number;
}

/** HDG points the nose at the target. TRK corrects for wind so the ground track matches it. */
export type LateralMode = "HDG" | "TRK";

export interface Targets {
  altitudeFt: number;
  directionDeg: number;
  /** Climb or descent rate to use on the way to the target altitude. Always positive. */
  verticalSpeedFpm: number;
  lateralMode: LateralMode;
}

export interface Command {
  pitchDeg: number;
  bankDeg: number;
  /** Heading being flown to; differs from the target only in TRK with wind. */
  headingDeg: number;
  verticalSpeedFpm: number;
}

export const LIMITS = { pitchDeg: 15, bankDeg: 25 };

/** Start levelling off at 10% of the vertical speed: 500 fpm starts 50 ft early. */
const FPM_PER_FOOT = 10;
const BANK_PER_HEADING_DEGREE = 1;

/** Turns the current state and the pilot's targets into a pitch and bank to fly. */
export function computeCommand(s: Sensors, t: Targets): Command {
  const tas = trueAirspeed(s.airspeedKt, s.altitudeFt, s.temperatureC);

  const maxRate = Math.abs(t.verticalSpeedFpm);
  const verticalSpeedFpm = clamp(
    (t.altitudeFt - s.altitudeFt) * FPM_PER_FOOT, -maxRate, maxRate,
  );
  const climbAngle = Math.asin(clamp(verticalSpeedFpm / (tas * FPM_PER_KNOT), -1, 1)) / DEG;
  const pitchDeg = clamp(
    climbAngle + trimAngleOfAttack(s.airspeedKt, s.bankDeg), -LIMITS.pitchDeg, LIMITS.pitchDeg,
  );

  const headingDeg = t.lateralMode === "TRK"
    ? t.directionDeg + windCorrection(s, tas, t.directionDeg)
    : t.directionDeg;
  const bankDeg = clamp(
    wrap180(headingDeg - s.headingDeg) * BANK_PER_HEADING_DEGREE,
    -LIMITS.bankDeg, LIMITS.bankDeg,
  );

  return { pitchDeg, bankDeg, headingDeg: (headingDeg + 360) % 360, verticalSpeedFpm };
}
