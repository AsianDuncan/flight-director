import { describe, expect, it } from "vitest";
import { followBars, newAircraft, readSensors, step, type Aircraft, type Wind } from "../src/aircraft";
import { cuePosition } from "../src/display";
import { trueAirspeed, wrap180 } from "../src/flight-math";
import { computeCommand, LIMITS, type Targets } from "../src/guidance";

const calm: Wind = { fromDeg: 0, speedKt: 0 };
const level: Targets = { altitudeFt: 3000, directionDeg: 0, verticalSpeedFpm: 700, lateralMode: "HDG" };

const bars = (targets: Partial<Targets>, a: Aircraft = newAircraft()) => {
  const s = readSensors(a, calm);
  return cuePosition(s, computeCommand(s, { ...level, ...targets }));
};

/** Flies by following the bars and returns every state along the way. */
function fly(targets: Partial<Targets>, wind = calm, seconds = 240, a = newAircraft()) {
  const t = { ...level, ...targets };
  const path = [a];
  for (let i = 0; i < seconds * 60; i++) {
    a = step(a, followBars(a, computeCommand(readSensors(a, wind), t)), 1 / 60);
    path.push(a);
  }
  return { path, end: a, sensors: readSensors(a, wind) };
}

describe("bar direction", () => {
  it("raises the pitch bar for a climb and lowers it for a descent", () => {
    expect(bars({ altitudeFt: 5000 }).y).toBeLessThan(0);
    expect(bars({ altitudeFt: 1000 }).y).toBeGreaterThan(0);
  });

  it("moves the roll bar and tilts the V towards the turn", () => {
    expect(bars({ directionDeg: 270 }).x).toBeLessThan(0);
    expect(bars({ directionDeg: 270 }).tiltDeg).toBeLessThan(0);
    expect(bars({ directionDeg: 90 }).x).toBeGreaterThan(0);
    expect(bars({ directionDeg: 90 }).tiltDeg).toBeGreaterThan(0);
  });

  it("turns the short way through north", () => {
    const a = { ...newAircraft(), headingDeg: 350 };
    expect(bars({ directionDeg: 10 }, a).x).toBeGreaterThan(0);
  });

  it("centres on target", () => {
    const { x, y, tiltDeg } = bars({});
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(tiltDeg).toBeCloseTo(0);
  });

  it("centres during a turn once the commanded attitude is flown", () => {
    const a = { ...newAircraft(), bankDeg: LIMITS.bankDeg };
    expect(bars({ directionDeg: 90 }, a).x).toBeCloseTo(0);
  });
});

describe("following the bars", () => {
  it.each([[5000, 700], [1000, 700], [5000, 1500], [1500, 1500]])(
    "levels off at %i ft at %i ft/min without overshooting by more than 20 ft",
    (altitudeFt, verticalSpeedFpm) => {
      const { path, end } = fly({ altitudeFt, verticalSpeedFpm });
      const way = Math.sign(altitudeFt - 3000);
      const overshoot = Math.max(...path.map((p) => (p.altitudeFt - altitudeFt) * way));
      expect(overshoot).toBeLessThan(20);
      expect(Math.abs(end.altitudeFt - altitudeFt)).toBeLessThan(5);
    },
  );

  it.each([60, 170, 200, 350])("rolls out on heading %i without overshooting by more than 2 degrees", (directionDeg) => {
    const { path, end } = fly({ directionDeg });
    const way = Math.sign(wrap180(directionDeg));
    const overshoot = Math.max(...path.map((p) => {
      const past = wrap180(p.headingDeg - directionDeg) * way;
      return past < 90 ? past : 0;
    }));
    expect(overshoot).toBeLessThan(2);
    expect(Math.abs(wrap180(end.headingDeg - directionDeg))).toBeLessThan(0.5);
    expect(Math.max(...path.map((p) => Math.abs(p.bankDeg)))).toBeLessThanOrEqual(LIMITS.bankDeg + 0.5);
  });

  it.each([90, 200])("captures altitude and track together at %i kt in a 50 kt crosswind", (airspeedKt) => {
    const { end, sensors } = fly(
      { altitudeFt: 6000, directionDeg: 135, verticalSpeedFpm: 1500, lateralMode: "TRK" },
      { fromDeg: 45, speedKt: 50 }, 400, { ...newAircraft(), airspeedKt },
    );
    expect(Math.abs(end.altitudeFt - 6000)).toBeLessThan(5);
    expect(Math.abs(wrap180(sensors.trackDeg - 135))).toBeLessThan(0.5);
  });

  it("holds altitude in a turn", () => {
    const { path } = fly({ directionDeg: 170 });
    expect(Math.max(...path.map((p) => Math.abs(p.altitudeFt - 3000)))).toBeLessThan(50);
  });
});

describe("crosswind", () => {
  const fromEast: Wind = { fromDeg: 90, speedKt: 30 };

  it("drifts off in heading mode", () => {
    const { sensors } = fly({}, fromEast);
    expect(wrap180(sensors.headingDeg)).toBeCloseTo(0, 0);
    expect(wrap180(sensors.trackDeg)).toBeLessThan(-10);
  });

  it("points into the wind to hold the ground track in track mode", () => {
    const { sensors } = fly({ lateralMode: "TRK" }, fromEast);
    expect(Math.abs(wrap180(sensors.trackDeg))).toBeLessThan(0.5);
    expect(wrap180(sensors.headingDeg)).toBeGreaterThan(10);
  });
});

describe("air data", () => {
  it("matches the standard atmosphere: 120 kt indicated is about 140 kt true at 10,000 ft", () => {
    expect(trueAirspeed(120, 0, 15)).toBeCloseTo(120, 1);
    expect(trueAirspeed(120, 10000, -4.8)).toBeCloseTo(139.6, 0);
  });
});
