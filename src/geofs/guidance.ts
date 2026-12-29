import { clamp, DEG, FPM_PER_KNOT, wrap180 } from "../flight-math";

/** One reading of the aircraft, in normal aviation signs: nose up and right bank are positive. */
export interface Reading {
  timeS: number;
  altitudeFt: number;
  headingDeg: number;
  pitchDeg: number;
  bankDeg: number;
  trueAirspeedKt: number;
  verticalSpeedFpm: number;
}

export interface Targets {
  headingDeg: number;
  /** Fly this signed rate. Wins over the altitude. */
  verticalSpeedFpm?: number;
  /** Climb or descend to this altitude and level off. With neither, only turns are commanded. */
  altitudeFt?: number;
}

export interface Command {
  /** Null when nothing says how high to fly. */
  pitchDeg: number | null;
  bankDeg: number;
}

export const LIMITS = { pitchUpDeg: 18, pitchDownDeg: 10, bankDeg: 25 };

/** 1500 ft/min starts levelling off 250 ft early, which suits a heavy jet. */
const FPM_PER_FOOT = 6;
const MAX_FPM = 1800;
const AOA_SMOOTHING_S = 2;

/**
 * Works out the pitch and bank to fly. The nose-up angle needed for level flight depends on
 * weight, speed, flaps and bank, so it is measured from the aircraft instead of assumed.
 */
export function createGuidance() {
  let aoaDeg: number | null = null;
  let lastS = 0;

  return (r: Reading, t: Targets): Command => {
    const feetPerMinute = Math.max(r.trueAirspeedKt, 60) * FPM_PER_KNOT;
    const climbAngle = (fpm: number) => Math.asin(clamp(fpm / feetPerMinute, -1, 1)) / DEG;

    const measured = r.pitchDeg - climbAngle(r.verticalSpeedFpm);
    const dt = r.timeS - lastS;
    // Start afresh after a pause, a reset or a flight to somewhere else.
    aoaDeg = aoaDeg === null || dt < 0 || dt > 5
      ? measured
      : aoaDeg + (measured - aoaDeg) * (1 - Math.exp(-dt / AOA_SMOOTHING_S));
    lastS = r.timeS;

    const rate = t.verticalSpeedFpm ?? (t.altitudeFt === undefined
      ? null
      : clamp((t.altitudeFt - r.altitudeFt) * FPM_PER_FOOT, -MAX_FPM, MAX_FPM));

    return {
      pitchDeg: rate === null
        ? null
        : clamp(climbAngle(rate) + aoaDeg, -LIMITS.pitchDownDeg, LIMITS.pitchUpDeg),
      bankDeg: clamp(wrap180(t.headingDeg - r.headingDeg), -LIMITS.bankDeg, LIMITS.bankDeg),
    };
  };
}
