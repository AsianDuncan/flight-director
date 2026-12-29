import { describe, expect, it } from "vitest";
import { isBoeing } from "../src/geofs/geofs";
import { createPathFilter, createToga, type TogaInput } from "../src/geofs/toga";

const runway: TogaInput = {
  onGround: true, heightFt: 0, altitudeFt: 300, indicatedKt: 0, headingDeg: 90, verticalSpeedFpm: 0,
  throttle: 1, gearDown: true, autopilotOn: false,
};
const flying = { ...runway, onGround: false, heightFt: 100, altitudeFt: 400, indicatedKt: 150, verticalSpeedFpm: 1500 };
const approach = { ...flying, heightFt: 800, altitudeFt: 1100, indicatedKt: 140, verticalSpeedFpm: -700, throttle: 0.4 };

describe("takeoff", () => {
  it("shows nothing on the ground until takeoff power", () => {
    expect(createToga()({ ...runway, throttle: 0.2 })).toBeNull();
  });

  it("holds the bar low, then calls for 15 degrees at 60 knots", () => {
    const toga = createToga();
    expect(toga({ ...runway, indicatedKt: 40 })?.pitchDeg).toBe(-10);
    expect(toga({ ...runway, indicatedKt: 60 })?.pitchDeg).toBe(15);
  });

  it("keeps the runway heading and lowers the nose when slow", () => {
    const toga = createToga();
    toga({ ...runway, indicatedKt: 80 });
    toga({ ...runway, indicatedKt: 140, headingDeg: 97 });
    toga({ ...flying, indicatedKt: 145, headingDeg: 97 });
    const slow = toga({ ...flying, indicatedKt: 140, headingDeg: 97 })!;
    expect(slow.headingDeg).toBe(90);
    expect(slow.pitchDeg).toBeLessThan(15);
    expect(toga({ ...flying, indicatedKt: 160 })!.pitchDeg).toBeGreaterThan(15);
  });

  it("allows turns from 400 ft and ends at 1500 ft", () => {
    const toga = createToga();
    toga({ ...runway, indicatedKt: 140 });
    expect(toga({ ...flying, heightFt: 300 })?.mayTurn).toBe(false);
    expect(toga({ ...flying, heightFt: 500 })?.mayTurn).toBe(true);
    expect(toga({ ...flying, heightFt: 1501 })).toBeNull();
    expect(toga({ ...flying, heightFt: 1400 })).toBeNull();
  });

  it("stops for a rejected takeoff and for the autopilot", () => {
    const toga = createToga();
    toga({ ...runway, indicatedKt: 80 });
    expect(toga({ ...runway, indicatedKt: 80, throttle: 0 })).toBeNull();
    toga({ ...runway, indicatedKt: 140 });
    expect(toga({ ...flying, autopilotOn: true })).toBeNull();
    expect(toga(flying)).toBeNull();
  });
});

describe("go-around", () => {
  it("starts with full power on the approach, and ends after climbing 1000 ft", () => {
    const toga = createToga();
    expect(toga(approach)).toBeNull();
    expect(toga({ ...approach, throttle: 0.9 })).toBeNull();
    expect(toga({ ...approach, throttle: 1 })).toMatchObject({ phase: "go-around", pitchDeg: 15, headingDeg: 90, mayTurn: false });
    expect(toga({ ...approach, throttle: 1, altitudeFt: 1900, heightFt: 1600, verticalSpeedFpm: 2000 })).not.toBeNull();
    expect(toga({ ...approach, throttle: 1, altitudeFt: 2101, heightFt: 1800, verticalSpeedFpm: 2000 })).toBeNull();
  });

  it("goes back to the approach when the power comes off and the descent resumes", () => {
    const toga = createToga();
    toga(approach);
    toga({ ...approach, throttle: 1 });
    expect(toga(approach)).toBeNull();
  });

  it("ignores full power in the climb, high up, or with the gear up", () => {
    for (const before of [flying, { ...approach, heightFt: 5000 }, { ...approach, gearDown: false }]) {
      const toga = createToga();
      toga(before);
      expect(toga({ ...before, throttle: 1 })).toBeNull();
    }
  });
});

it("does not dive back at the runway after a go-around", () => {
  const filter = createPathFilter();
  const at = (belowGlideslopeDeg: number | null) => ({ headingDeg: 9, onBeam: true, belowGlideslopeDeg });
  expect(filter(false, at(-2))).not.toBeNull();
  expect(filter(true, at(0))).toBeNull();
  expect(filter(false, at(-6))).toBeNull();
  expect(filter(false, at(-0.2))).not.toBeNull();
});

it("accepts every aircraft GeoFS lists as a Boeing", () => {
  const aircraftList = { 4: { name: "Boeing 737-700" }, 24: { name: "Airbus A350" }, 7: {} };
  const flown = (id: string | number) => isBoeing({ geofs: { aircraftList, aircraft: { instance: { id } } } });
  expect(flown(4)).toBe(true);
  for (const id of ["24", "7", "999"]) expect(flown(id)).toBe(false);
  expect(isBoeing({})).toBe(false);
});
