import { clamp, DEG } from "../flight-math";
import type { GeofsPage, Waypoint } from "./geofs";
import type { Targets } from "./guidance";

export interface RouteTargets extends Targets {
  /** Steering by a radio beam rather than straight at the waypoint. */
  onBeam: boolean;
  /** How far below the glideslope, in degrees. Negative is above it. Null when not following one. */
  belowGlideslopeDeg: number | null;
}

const M_PER_NM = 1852;
const FT_PER_M = 3.28084;

/** Great circle distance and bearing, for legs whose radio beacon is out of range. */
export function legTo([lat, lon]: number[], to: { lat: number; lon: number }) {
  const a = lat * DEG;
  const b = Number(to.lat) * DEG;
  const dLon = (Number(to.lon) - lon) * DEG;
  const h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(dLon / 2) ** 2;
  const bearing = Math.atan2(
    Math.sin(dLon) * Math.cos(b),
    Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dLon),
  ) / DEG;
  return { bearingDeg: (bearing + 360) % 360, distanceNm: (2 * 6371000 * Math.asin(Math.sqrt(h))) / M_PER_NM };
}

/** "FL120" or "12000" in feet. GeoFS stores 0 for both runways, which is not a height to fly. */
function altitudeOf(w: Waypoint): number | undefined {
  if (w.type === "DPT" || w.type === "DST") return undefined;
  const text = String(w.alt ?? "").trim().toUpperCase();
  const feet = text.startsWith("FL") ? parseInt(text.slice(2), 10) * 100 : parseInt(text, 10);
  return Number.isFinite(feet) ? feet : undefined;
}

/** This waypoint's altitude, else the last one passed, else the next one ahead. */
export function routeAltitude(route: Waypoint[], index: number): number | undefined {
  const known = route.map(altitudeOf);
  return known.slice(0, index + 1).reverse().find((a) => a !== undefined)
    ?? known.slice(index + 1).find((a) => a !== undefined);
}

/**
 * Follows the GeoFS flight plan with the autopilot off, steering the way the GeoFS autopilot
 * does in NAV mode. Gives null with no route, and after the last waypoint is reached.
 */
export function createRoute(page: GeofsPage) {
  let finished: Waypoint | null = null;

  return (): RouteTargets | null => {
    const plan = page.geofs?.flightPlan;
    const aircraft = page.geofs?.aircraft?.instance;
    const route = plan?.waypointArray ?? [];
    const next = plan?.trackedWaypoint;
    const index = next ? route.indexOf(next) : -1;
    if (!next || index < 0 || !aircraft?.llaLocation) {
      finished = null;
      return null;
    }

    const leg = legTo(aircraft.llaLocation, next);
    const unit = page.geofs?.nav?.currentNAVUnit;
    const beam = unit?.inRange && unit.LNAV ? unit : null;

    if (finished !== next) finished = null;
    if (index === route.length - 1 && (beam?.VNAV ? beam.direction === "from" : leg.distanceNm < 1)) finished = next;
    if (finished) return null;

    const headingDeg = beam ? beam.course + clamp(10 * beam.courseDeviation, -45, 45) : leg.bearingDeg;
    const speed = aircraft.groundSpeed ?? 0;
    if (beam?.VNAV && beam.distance > 0) {
      // Descend straight at the touchdown point, plus a correction back to the glideslope.
      // Close to the runway a few feet are a large angle, so the correction fades out below 300 ft.
      const steady = clamp((beam.height * FT_PER_M) / 300, 0, 1);
      const direct = -(beam.height / beam.distance) * speed * 60 * FT_PER_M;
      return { onBeam: true, belowGlideslopeDeg: beam.glideAngleDeviation, headingDeg, verticalSpeedFpm: direct + beam.glideAngleDeviation * speed * 10 * steady };
    }
    return { onBeam: beam !== null, belowGlideslopeDeg: null, headingDeg, altitudeFt: routeAltitude(route, index) };
  };
}
