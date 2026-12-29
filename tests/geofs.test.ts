import { describe, expect, it } from "vitest";
import { DEG, FPM_PER_KNOT, wrap180 } from "../src/flight-math";
import { barOffsets } from "../src/geofs/bars";
import { autopilotTargets, isA350, isAirborne, readAircraft, type GeofsPage } from "../src/geofs/geofs";
import { createGuidance, LIMITS, type Reading, type Targets } from "../src/geofs/guidance";

const flying: Reading = {
  timeS: 0, altitudeFt: 10000, headingDeg: 0, pitchDeg: 3, bankDeg: 0, trueAirspeedKt: 290, verticalSpeedFpm: 0,
};
const hold: Targets = { altitudeFt: 10000, headingDeg: 0, verticalSpeedFpm: 1800 };
const bars = (t: Partial<Targets>, r: Partial<Reading> = {}) => {
  const now = { ...flying, ...r };
  return barOffsets(now, createGuidance()(now, { ...hold, ...t }));
};

const page = (id: string | number, values: Record<string, number> = {}, extra = {}): GeofsPage =>
  ({ geofs: { aircraft: { instance: { id } }, animation: { values }, ...extra } });

describe("aircraft check", () => {
  it("accepts only the GeoFS A350", () => {
    expect(isA350(page("24"))).toBe(true);
    expect(isA350(page(24))).toBe(true);
    for (const id of ["2", "239", "2973", "240"]) expect(isA350(page(id))).toBe(false);
    expect(isA350({})).toBe(false);
  });
});

describe("reading GeoFS", () => {
  const values = { altitude: 9000, heading360: 90, atilt: -5, aroll: -20, ktas: 280, verticalSpeed: 100, haglFeet: 8000 };

  it("flips pitch and bank to nose up and right positive", () => {
    expect(readAircraft(page("24", values), 0)).toMatchObject({ pitchDeg: 5, bankDeg: 20 });
  });

  it("gives nothing until every reading exists", () => {
    expect(readAircraft(page("24", { altitude: 1 }), 0)).toBeNull();
  });

  it("is airborne only above 50 ft", () => {
    expect(isAirborne(page("24", values))).toBe(true);
    expect(isAirborne(page("24", { ...values, haglFeet: 20 }))).toBe(false);
  });

  it("uses autopilot targets only while it is on", () => {
    const ap = (on: boolean, VNAV = false) => page("24", values, {
      autopilot: { on, VNAV, values: { course: 270, altitude: 4000, verticalSpeed: -700 } },
    });
    expect(autopilotTargets(ap(false), hold)).toBeNull();
    expect(autopilotTargets(ap(true), hold)).toEqual({ altitudeFt: 4000, headingDeg: 270, verticalSpeedFpm: 700 });
    expect(autopilotTargets(ap(true, true), hold)?.fixedVerticalSpeedFpm).toBe(-700);
  });
});

describe("cockpit bars", () => {
  it("move towards the climb, descent or turn, and centre on target", () => {
    expect(bars({ altitudeFt: 15000 }).y).toBeLessThan(0);
    expect(bars({ altitudeFt: 5000 }).y).toBeGreaterThan(0);
    expect(bars({ headingDeg: 270 }).x).toBeLessThan(0);
    expect(bars({ headingDeg: 20 }, { headingDeg: 350 }).x).toBeGreaterThan(0);
    expect(bars({}).x).toBeCloseTo(0);
    expect(bars({}).y).toBeCloseTo(0);
  });

  it.each([[13000, 90], [7000, 190], [10000, 300]])("lead a heavy jet to %i ft and heading %i", (altitudeFt, headingDeg) => {
    const guide = createGuidance();
    const r = { ...flying };
    let climbAngle = 0;
    let overshoot = 0;
    const dt = 0.05;
    for (let i = 0; i < 400 / dt; i++) {
      r.timeS += dt;
      const c = guide(r, { ...hold, altitudeFt, headingDeg });
      r.pitchDeg += Math.max(-2, Math.min(2, c.pitchDeg - r.pitchDeg)) * dt;
      r.bankDeg += Math.max(-5, Math.min(5, c.bankDeg - r.bankDeg)) * dt;
      climbAngle += (r.pitchDeg - 3 / Math.cos(r.bankDeg * DEG) - climbAngle) * (dt / 2);
      r.verticalSpeedFpm = r.trueAirspeedKt * FPM_PER_KNOT * Math.sin(climbAngle * DEG);
      r.altitudeFt += (r.verticalSpeedFpm / 60) * dt;
      r.headingDeg = (r.headingDeg + (19.0626 * Math.tan(r.bankDeg * DEG)) / r.trueAirspeedKt / DEG * dt + 360) % 360;
      overshoot = Math.max(overshoot, (r.altitudeFt - altitudeFt) * Math.sign(altitudeFt - 10000));
      expect(Math.abs(r.bankDeg)).toBeLessThanOrEqual(LIMITS.bankDeg + 0.5);
    }
    expect(overshoot).toBeLessThan(60);
    expect(Math.abs(r.altitudeFt - altitudeFt)).toBeLessThan(10);
    expect(Math.abs(wrap180(r.headingDeg - headingDeg))).toBeLessThan(0.5);
  });
});
