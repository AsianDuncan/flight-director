import { clamp } from "../flight-math";
import type { RouteTargets } from "./route";

export interface TogaInput {
  onGround: boolean;
  /** Height above the ground. */
  heightFt: number;
  altitudeFt: number;
  indicatedKt: number;
  headingDeg: number;
  verticalSpeedFpm: number;
  /** 0 is idle, 1 is full. */
  throttle: number;
  gearDown: boolean;
  autopilotOn: boolean;
}

export interface TogaCommand {
  phase: "takeoff" | "go-around";
  pitchDeg: number;
  headingDeg: number;
  /** The takeoff has reached 400 ft, where a route may take over the turns. */
  mayTurn: boolean;
}

const TAKEOFF_THROTTLE = 0.6;
const GO_AROUND_THROTTLE = 0.95;
const APPROACH_THROTTLE = 0.8;
const APPROACH_CEILING_FT = 2000;
const TAKEOFF_ENDS_FT = 1500;
const GO_AROUND_CLIMB_FT = 1000;
const TURN_HEIGHT_FT = 400;

const ROLL_PITCH_DEG = -10;
const CLIMB_PITCH_DEG = 15;
const PITCH_BAR_UP_KT = 60;
const LIFTOFF_SPEED_MARGIN_KT = 10;
const PITCH_PER_KNOT = 0.4;

/**
 * Boeing takeoff and go-around (TO/GA) guidance. On the runway the pitch bar sits 10 degrees low, then
 * goes to 15 degrees up at 60 knots. Once flying, 15 degrees is raised or lowered to hold the speed.
 */
export function createToga() {
  let active: { phase: TogaCommand["phase"]; headingDeg: number; speedKt: number | null; startFt: number } | null = null;
  // Set by descending with the gear down and the power back. Full power from there is a go-around.
  let approaching = false;

  return (a: TogaInput): TogaCommand | null => {
    if (a.onGround) {
      approaching = false;
      if (a.throttle < TAKEOFF_THROTTLE) return (active = null);
      const rolling = active?.phase === "takeoff" && a.indicatedKt >= PITCH_BAR_UP_KT;
      active = {
        phase: "takeoff",
        headingDeg: rolling ? active!.headingDeg : a.headingDeg,
        speedKt: null,
        startFt: a.altitudeFt,
      };
      const pitchDeg = a.indicatedKt < PITCH_BAR_UP_KT ? ROLL_PITCH_DEG : CLIMB_PITCH_DEG;
      return { phase: "takeoff", pitchDeg, headingDeg: active.headingDeg, mayTurn: false };
    }

    if (a.autopilotOn) {
      approaching = false;
      return (active = null);
    }

    if (a.heightFt > APPROACH_CEILING_FT) approaching = false;
    else if (a.gearDown && a.verticalSpeedFpm < -200 && a.throttle < APPROACH_THROTTLE) approaching = true;

    if (approaching && a.throttle >= GO_AROUND_THROTTLE) {
      approaching = false;
      active = { phase: "go-around", headingDeg: a.headingDeg, speedKt: a.indicatedKt, startFt: a.altitudeFt };
    } else if (approaching) {
      active = null;
    }
    if (!active) return null;

    active.speedKt ??= a.indicatedKt + LIFTOFF_SPEED_MARGIN_KT;
    const done = active.phase === "takeoff"
      ? a.heightFt > TAKEOFF_ENDS_FT
      : a.altitudeFt > active.startFt + GO_AROUND_CLIMB_FT;
    if (done) return (active = null);

    return {
      phase: active.phase,
      pitchDeg: clamp(CLIMB_PITCH_DEG + (a.indicatedKt - active.speedKt) * PITCH_PER_KNOT, 5, 18),
      headingDeg: active.headingDeg,
      mayTurn: active.phase === "takeoff" && a.heightFt > TURN_HEIGHT_FT,
    };
  };
}

const BACK_ON_GLIDESLOPE_DEG = 0.5;

/** After a go-around, ignores the glideslope below until the aircraft is back on it for another approach. */
export function createPathFilter() {
  let missed = false;

  return (goingAround: boolean, path: RouteTargets | null): RouteTargets | null => {
    if (goingAround) missed = true;
    else if (path && (path.belowGlideslopeDeg ?? 0) > -BACK_ON_GLIDESLOPE_DEG) missed = false;
    return missed ? null : path;
  };
}
