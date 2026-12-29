import {
  clamp, DEG, FPM_PER_KNOT, standardTemperature, trimAngleOfAttack, trueAirspeed, wrap360,
} from "./flight-math";
import type { Command, Sensors } from "./guidance";

export interface Aircraft {
  altitudeFt: number;
  airspeedKt: number;
  headingDeg: number;
  pitchDeg: number;
  bankDeg: number;
  /** Angle the aircraft is really climbing at; follows pitch with a short lag. */
  climbAngleDeg: number;
}

export interface Wind {
  /** Direction the wind blows from. */
  fromDeg: number;
  speedKt: number;
}

/** Stick position, -1 to 1. Positive is nose up and bank right. */
export interface Stick {
  pitch: number;
  roll: number;
}

const PITCH_RATE = 4;
const ROLL_RATE = 15;
const CLIMB_LAG_S = 1;
const G_KNOTS_PER_S = 19.0626;

export const newAircraft = (): Aircraft => ({
  altitudeFt: 3000, airspeedKt: 120, headingDeg: 0, pitchDeg: 4, bankDeg: 0, climbAngleDeg: 0,
});

const tasOf = (a: Aircraft) =>
  trueAirspeed(a.airspeedKt, a.altitudeFt, standardTemperature(a.altitudeFt));

export const verticalSpeed = (a: Aircraft) =>
  tasOf(a) * FPM_PER_KNOT * Math.sin(a.climbAngleDeg * DEG);

/** Moves the aircraft forward by dt seconds. Airspeed is held, as if by an autothrottle. */
export function step(a: Aircraft, stick: Stick, dt: number): Aircraft {
  const pitchDeg = clamp(a.pitchDeg + clamp(stick.pitch, -1, 1) * PITCH_RATE * dt, -20, 20);
  const bankDeg = clamp(a.bankDeg + clamp(stick.roll, -1, 1) * ROLL_RATE * dt, -60, 60);
  const settled = pitchDeg - trimAngleOfAttack(a.airspeedKt, bankDeg);
  const climbAngleDeg = a.climbAngleDeg + (settled - a.climbAngleDeg) * (1 - Math.exp(-dt / CLIMB_LAG_S));
  const turnRate = (G_KNOTS_PER_S * Math.tan(bankDeg * DEG)) / tasOf(a) / DEG;
  return {
    ...a,
    pitchDeg,
    bankDeg,
    climbAngleDeg,
    headingDeg: wrap360(a.headingDeg + turnRate * dt),
    altitudeFt: clamp(a.altitudeFt + (verticalSpeed({ ...a, climbAngleDeg }) / 60) * dt, 0, 20000),
  };
}

/** The readings a real aircraft would feed its flight director. */
export function readSensors(a: Aircraft, wind: Wind): Sensors {
  const tas = tasOf(a);
  const east = tas * Math.sin(a.headingDeg * DEG) - wind.speedKt * Math.sin(wind.fromDeg * DEG);
  const north = tas * Math.cos(a.headingDeg * DEG) - wind.speedKt * Math.cos(wind.fromDeg * DEG);
  return {
    altitudeFt: a.altitudeFt,
    airspeedKt: a.airspeedKt,
    temperatureC: standardTemperature(a.altitudeFt),
    headingDeg: a.headingDeg,
    trackDeg: wrap360(Math.atan2(east, north) / DEG),
    groundSpeedKt: Math.hypot(east, north),
    pitchDeg: a.pitchDeg,
    bankDeg: a.bankDeg,
  };
}

/** A pilot who does nothing but chase the bars. Used by the demo and the tests. */
export const followBars = (a: Aircraft, c: Command): Stick => ({
  pitch: clamp((c.pitchDeg - a.pitchDeg) / 2, -1, 1),
  roll: clamp((c.bankDeg - a.bankDeg) / 8, -1, 1),
});
