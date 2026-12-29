import { describe, expect, it } from "vitest";
import { DEG, FPM_PER_KNOT, wrap180 } from "../src/flight-math";
import { AIRBUS_BARS, barOffsets, B777_BARS, drawBars } from "../src/geofs/bars";
import { autopilotTargets, groundTrack, is777300ER, isAirbus, isAirborne, isOnGround, readAircraft, type GeofsPage } from "../src/geofs/geofs";
import { createRoute, legTo, routeAltitude } from "../src/geofs/route";
import { createGuidance, LIMITS, type Reading, type Targets } from "../src/geofs/guidance";

const flying: Reading = {
  timeS: 0, altitudeFt: 10000, headingDeg: 0, pitchDeg: 3, bankDeg: 0, trueAirspeedKt: 290, verticalSpeedFpm: 0,
};
const hold: Targets = { altitudeFt: 10000, headingDeg: 0 };
const bars = (t: Partial<Targets>, r: Partial<Reading> = {}) => {
  const now = { ...flying, ...r };
  return barOffsets(now, createGuidance()(now, { ...hold, ...t }));
};

const page = (id: string | number, values: Record<string, number> = {}, extra = {}): GeofsPage =>
  ({ geofs: { aircraft: { instance: { id } }, animation: { values }, ...extra } });

describe("aircraft check", () => {
  it("accepts only the GeoFS A380, A350 and A320neo", () => {
    for (const id of ["10", "24", "33", 24]) expect(isAirbus(page(id))).toBe(true);
    for (const id of ["2", "239", "2865", "2973", "240"]) expect(isAirbus(page(id))).toBe(false);
    expect(isAirbus({})).toBe(false);
  });
});

describe("777-300ER check", () => {
  it("accepts only the 777-300ER with a cockpit display", () => {
    expect(is777300ER(page("25"))).toBe(true);
    for (const id of ["4", "24", "240", "4402"]) expect(is777300ER(page(id))).toBe(false);
    expect(is777300ER({})).toBe(false);
  });
});

describe("crosswind", () => {
  const moving = (velocity?: number[]) => ({ geofs: { aircraft: { instance: { id: "25", velocity } } } });

  it("reads the track over the ground", () => {
    expect(groundTrack(moving([70, 0, 0]))).toBeCloseTo(90);
    expect(groundTrack(moving([-70, 70, 3]))).toBeCloseTo(315);
    expect(groundTrack(moving([0, 0, 0]))).toBeNull();
    expect(groundTrack(moving())).toBeNull();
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

  it("tells the ground from the air", () => {
    const at = (groundContact: boolean) => isOnGround({ geofs: { aircraft: { instance: { id: "24", groundContact } } } });
    expect([at(true), at(false), isOnGround({})]).toEqual([true, false, false]);
  });

  it("copies the autopilot only while it is on", () => {
    const ap = (on: boolean) => page("24", values, { autopilot: { on, targetVerticalSpeed: -700, values: { course: 270 } } });
    expect(autopilotTargets(ap(false))).toBeNull();
    expect(autopilotTargets(ap(true))).toEqual({ headingDeg: 270, verticalSpeedFpm: -700 });
  });
});

describe("nav route", () => {
  const a = { type: "FIX", lat: 1, lon: 0, alt: "" };
  const b = { type: "FIX", lat: 1, lon: 2, alt: "FL120" };
  const end = { type: "DST", lat: 1, lon: 3, alt: 0 };
  const flight = (tracked: object | null, at = [0, 0, 3000], unit: object | null = null) => ({
    geofs: {
      aircraft: { instance: { id: "24", llaLocation: at, groundSpeed: 70 } },
      flightPlan: { waypointArray: [a, b, end], trackedWaypoint: tracked },
      nav: { currentNAVUnit: unit },
    },
  }) as unknown as GeofsPage;

  it("gives nothing without a route", () => {
    expect(createRoute(flight(null))()).toBeNull();
    expect(createRoute({})()).toBeNull();
    const cleared = flight(a);
    cleared.geofs!.flightPlan!.waypointArray = [];
    expect(createRoute(cleared)()).toBeNull();
  });

  it("steers to the next waypoint and takes the altitude from the route", () => {
    expect(createRoute(flight(a))()).toMatchObject({ headingDeg: 0, altitudeFt: 12000, onBeam: false });
    expect(createRoute(flight(b, [1, 0, 3000]))()?.headingDeg).toBeCloseTo(90, 1);
    expect(legTo([0, 0], { lat: 1, lon: 0 }).distanceNm).toBeCloseTo(60, 0);
  });

  it("keeps the last altitude passed and ignores the zero stored for runways", () => {
    expect(routeAltitude([a, b, end], 2)).toBe(12000);
    expect(routeAltitude([a, end], 0)).toBeUndefined();
  });

  it("stops after the last waypoint instead of turning back", () => {
    const p = flight(end, [1, 2.999, 3000]);
    const route = createRoute(p);
    expect(route()).toBeNull();
    p.geofs!.aircraft!.instance!.llaLocation = [1, 3.5, 3000];
    expect(route()).toBeNull();
    p.geofs!.flightPlan!.trackedWaypoint = b;
    expect(route()).not.toBeNull();
  });

  it("intercepts a landing beam and descends at the runway", () => {
    const beam = { inRange: true, LNAV: true, VNAV: true, course: 90, courseDeviation: 2, glideAngleDeviation: 0, direction: "to", distance: 10000, height: 524 };
    const t = createRoute(flight(end, [1, 2.9, 600], beam))()!;
    expect(t.headingDeg).toBe(110);
    expect(t.verticalSpeedFpm).toBeCloseTo(-722, 0);
    expect(createRoute(flight(end, [1, 3.1, 600], { ...beam, direction: "from" }))()).toBeNull();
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

  it("show turns only when the route has no altitude", () => {
    const c = createGuidance()(flying, { headingDeg: 20 });
    expect(barOffsets(flying, c)).toEqual({ x: expect.any(Number), y: null });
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
      r.pitchDeg += Math.max(-2, Math.min(2, c.pitchDeg! - r.pitchDeg)) * dt;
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

it.each([["green", AIRBUS_BARS], ["purple", B777_BARS]])("the bars are plain %s, with no outline", (_name, style) => {
  const strokes: string[] = [];
  const g = {
    strokeStyle: "", lineWidth: 0, lineCap: "butt",
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
    stroke() { strokes.push(this.strokeStyle); },
  };
  drawBars(g as unknown as CanvasRenderingContext2D, { pitchDeg: 0, bankDeg: 0 } as Parameters<typeof drawBars>[1], { pitchDeg: 5, bankDeg: 10 }, style);
  expect(strokes).toEqual([style.color]);
});
