export const DEG = Math.PI / 180;
/** Feet per minute in one knot. */
export const FPM_PER_KNOT = 6076.12 / 60;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Shortest signed angle, so 350 to 010 is a 20 degree right turn. */
export const wrap180 = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
export const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;

/** Standard atmosphere temperature at an altitude. */
export const standardTemperature = (altitudeFt: number) => 15 - 0.0019812 * altitudeFt;

/** Air gets thinner with height and heat, so true airspeed rises above indicated. */
export function trueAirspeed(indicatedKt: number, altitudeFt: number, temperatureC: number) {
  const pressureRatio = (1 - 6.8756e-6 * altitudeFt) ** 5.2559;
  const densityRatio = pressureRatio * (288.15 / (temperatureC + 273.15));
  return indicatedKt / Math.sqrt(densityRatio);
}

/** Nose-up angle needed for level flight: more when slow, more when banked. */
export function trimAngleOfAttack(airspeedKt: number, bankDeg: number) {
  return (4 * (120 / airspeedKt) ** 2) / Math.cos(clamp(bankDeg, -60, 60) * DEG);
}

/** Heading offset that cancels drift on a course, using the wind implied by GPS and air data. */
export function windCorrection(
  s: { headingDeg: number; trackDeg: number; groundSpeedKt: number },
  tasKt: number,
  courseDeg: number,
) {
  const windEast = s.groundSpeedKt * Math.sin(s.trackDeg * DEG) - tasKt * Math.sin(s.headingDeg * DEG);
  const windNorth = s.groundSpeedKt * Math.cos(s.trackDeg * DEG) - tasKt * Math.cos(s.headingDeg * DEG);
  const pushRight = windEast * Math.cos(courseDeg * DEG) - windNorth * Math.sin(courseDeg * DEG);
  return -Math.asin(clamp(pushRight / tasKt, -1, 1)) / DEG;
}
