import type { Reading, Targets } from "./guidance";
import type { TogaInput } from "./toga";

/** The parts of GeoFS this add-on touches. GeoFS has no published API, so all may be missing. */
export interface GeofsPage {
  geofs?: {
    aircraftList?: Record<string, { name?: string }>;
    aircraft?: {
      instance?: { id?: string | number; groundContact?: boolean; groundSpeed?: number; llaLocation?: number[] };
    };
    animation?: { values?: Record<string, number> };
    autopilot?: { on?: boolean; targetVerticalSpeed?: number; values?: { course: number } };
    nav?: { currentNAVUnit?: NavUnit | null };
    flightPlan?: { waypointArray?: Waypoint[]; trackedWaypoint?: Waypoint | null };
  };
  controls?: { pitch?: number; roll?: number; throttle?: number; gear?: { position?: number } };
  instruments?: { renderers?: Record<string, (renderer: Renderer) => void> };
}

/** Distances and heights are in metres. */
export interface NavUnit {
  inRange?: boolean;
  LNAV?: boolean;
  VNAV?: boolean;
  course: number;
  courseDeviation: number;
  glideAngleDeviation: number;
  direction?: string;
  distance: number;
  height: number;
}

export interface Waypoint {
  type?: string;
  lat: number;
  lon: number;
  alt?: string | number;
}

export interface Renderer {
  canvasAPI: { context: CanvasRenderingContext2D };
}

/** GeoFS's own A380, A350 (its 67 m model is the -900) and A320neo. All three draw the same cockpit display. */
export const AIRBUS_IDS = ["10", "24", "33"];

export const isAirbus = (page: GeofsPage) =>
  AIRBUS_IDS.includes(String(page.geofs?.aircraft?.instance?.id));

/** Any aircraft GeoFS lists as a Boeing. Only those with a cockpit display ever draw it. */
export const isBoeing = (page: GeofsPage) =>
  /boeing/i.test(page.geofs?.aircraftList?.[String(page.geofs?.aircraft?.instance?.id)]?.name ?? "");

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

export const isOnGround = (page: GeofsPage) => page.geofs?.aircraft?.instance?.groundContact === true;

/** What the autopilot is flying to right now, or null while it is off. */
export function autopilotTargets(page: GeofsPage): Targets | null {
  const ap = page.geofs?.autopilot;
  if (!ap?.on || !ap.values) return null;
  return { headingDeg: Number(ap.values.course), verticalSpeedFpm: ap.targetVerticalSpeed ?? 0 };
}

/** What decides takeoff and go-around guidance. GeoFS's gear position is 0 when it is down. */
export function readToga(page: GeofsPage, now: Reading): TogaInput | null {
  const v = page.geofs?.animation?.values;
  if (!v || !Number.isFinite(v.kias) || !Number.isFinite(v.haglFeet)) return null;
  return {
    onGround: isOnGround(page),
    heightFt: v.haglFeet,
    altitudeFt: now.altitudeFt,
    indicatedKt: v.kias,
    headingDeg: now.headingDeg,
    verticalSpeedFpm: now.verticalSpeedFpm,
    throttle: page.controls?.throttle ?? 0,
    gearDown: page.controls?.gear?.position === 0,
    autopilotOn: page.geofs?.autopilot?.on === true,
  };
}
