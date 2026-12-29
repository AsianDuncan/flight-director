import type { Reading, Targets } from "./guidance";

/** The parts of GeoFS this add-on touches. GeoFS has no published API, so all may be missing. */
export interface GeofsPage {
  geofs?: {
    aircraft?: { instance?: { id?: string | number; groundContact?: boolean } };
    animation?: { values?: Record<string, number> };
    autopilot?: {
      on?: boolean;
      VNAV?: boolean;
      values?: { course: number; altitude: number; verticalSpeed: number | null };
    };
  };
  instruments?: { renderers?: Record<string, (renderer: Renderer) => void> };
}

export interface Renderer {
  canvasAPI: { context: CanvasRenderingContext2D };
}

/** GeoFS's own "Airbus A350". Its 3D model is 67 m long, which is the -900 (the -1000 is 74 m). */
export const A350_900_ID = "24";

export const isA350 = (page: GeofsPage) =>
  String(page.geofs?.aircraft?.instance?.id) === A350_900_ID;

/** GeoFS reports nose up and right bank as negative, so both are flipped here. */
export function readAircraft(page: GeofsPage, timeS: number): Reading | null {
  const v = page.geofs?.animation?.values;
  if (!v) return null;
  const reading: Reading = {
    timeS,
    altitudeFt: v.altitude,
    headingDeg: v.heading360,
    pitchDeg: -v.atilt,
    bankDeg: -v.aroll,
    trueAirspeedKt: v.ktas,
    verticalSpeedFpm: v.verticalSpeed,
  };
  return Object.values(reading).every(Number.isFinite) ? reading : null;
}

export const isAirborne = (page: GeofsPage) => {
  const height = page.geofs?.animation?.values?.haglFeet;
  return !page.geofs?.aircraft?.instance?.groundContact && height !== undefined && height > 50;
};

/** While the autopilot is on, the bars show what it is flying to. */
export function autopilotTargets(page: GeofsPage, panel: Targets): Targets | null {
  const ap = page.geofs?.autopilot;
  if (!ap?.on || !ap.values) return null;
  const { course, altitude, verticalSpeed } = ap.values;
  return {
    altitudeFt: Number(altitude),
    headingDeg: Number(course),
    verticalSpeedFpm: Math.abs(Number(verticalSpeed)) || panel.verticalSpeedFpm,
    ...(ap.VNAV && verticalSpeed !== null ? { fixedVerticalSpeedFpm: Number(verticalSpeed) } : {}),
  };
}
