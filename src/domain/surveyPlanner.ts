import type { SimulationSettings, SurveyPlanSettings } from "./design";
import { fenceRouteIssues } from "../../server/geofence.js";
import { MAX_MISSION_ITEMS } from "../../server/missionFiles.js";

export interface SurveyCameraPreset {
  id: string;
  label: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  focalLengthMm: number;
  imageWidthPx: number;
  imageHeightPx: number;
}

/** Generic sensor formats; replace with the installed camera's datasheet values. */
export const surveyCameraPresets: readonly SurveyCameraPreset[] = [
  { id: "one-inch-20mp", label: "1-inch 20 MP, 8.8 mm lens", sensorWidthMm: 13.2, sensorHeightMm: 8.8, focalLengthMm: 8.8, imageWidthPx: 5472, imageHeightPx: 3648 },
  { id: "aps-c-24mp", label: "APS-C 24 MP, 16 mm lens", sensorWidthMm: 23.5, sensorHeightMm: 15.6, focalLengthMm: 16, imageWidthPx: 6000, imageHeightPx: 4000 },
  { id: "small-12mp", label: "1/2.3-inch 12 MP, 4.5 mm lens", sensorWidthMm: 6.17, sensorHeightMm: 4.55, focalLengthMm: 4.5, imageWidthPx: 4000, imageHeightPx: 3000 }
];

/** CMAC, the default ArduPilot SITL location used by the SITL panel. */
export const defaultSurveyPlan: SurveyPlanSettings = {
  originLat: -35.363262,
  originLon: 149.165237,
  offsetNorthM: 0,
  offsetEastM: 0,
  areaWidthM: 200,
  areaLengthM: 300,
  headingDeg: 0,
  altitudeM: 60,
  speedMps: 8,
  frontOverlapPercent: 75,
  sideOverlapPercent: 65,
  cameraPreset: "one-inch-20mp",
  sensorWidthMm: 13.2,
  sensorHeightMm: 8.8,
  focalLengthMm: 8.8,
  imageWidthPx: 5472,
  imageHeightPx: 3648,
  minTriggerIntervalS: 1
};

export interface SurveyPoint {
  lat: number;
  lon: number;
  northM: number;
  eastM: number;
}

export interface SurveyLine {
  start: SurveyPoint;
  end: SurveyPoint;
}

export interface SurveyPlanResult {
  plan: SurveyPlanSettings;
  valid: boolean;
  gsdCmPerPx: number;
  footprintAcrossM: number;
  footprintAlongM: number;
  lineSpacingM: number;
  triggerDistanceM: number;
  triggerIntervalS: number;
  lineCount: number;
  photoCount: number;
  surveyLengthM: number;
  transitLengthM: number;
  routeLengthM: number;
  flightTimeMin: number;
  maxDistanceFromHomeM: number;
  missionItemCount: number;
  enduranceUsePercent?: number;
  lines: SurveyLine[];
  errors: string[];
  warnings: string[];
  assumptions: string[];
}

export interface SurveyContext {
  vehicle?: SimulationSettings["vehicle"];
  settings?: Partial<SimulationSettings>;
  /** Estimated cruise endurance to the low-battery reserve, in minutes. */
  enduranceMin?: number;
}

const EARTH_RADIUS_M = 6371000;
const REGULATORY_CEILING_M = 120;

type NumericKey = Exclude<keyof SurveyPlanSettings, "cameraPreset">;

const limits: Record<NumericKey, { min: number; max: number; label: string; integer?: boolean }> = {
  originLat: { min: -85, max: 85, label: "Home latitude" },
  originLon: { min: -180, max: 180, label: "Home longitude" },
  offsetNorthM: { min: -20000, max: 20000, label: "Area offset north" },
  offsetEastM: { min: -20000, max: 20000, label: "Area offset east" },
  areaWidthM: { min: 10, max: 20000, label: "Area width" },
  areaLengthM: { min: 10, max: 20000, label: "Area length" },
  headingDeg: { min: 0, max: 360, label: "Line heading" },
  altitudeM: { min: 5, max: 1000, label: "Survey altitude" },
  speedMps: { min: 1, max: 40, label: "Survey speed" },
  frontOverlapPercent: { min: 0, max: 95, label: "Front overlap" },
  sideOverlapPercent: { min: 0, max: 95, label: "Side overlap" },
  sensorWidthMm: { min: 1, max: 100, label: "Sensor width" },
  sensorHeightMm: { min: 1, max: 100, label: "Sensor height" },
  focalLengthMm: { min: 1, max: 500, label: "Focal length" },
  imageWidthPx: { min: 100, max: 20000, label: "Image width", integer: true },
  imageHeightPx: { min: 100, max: 20000, label: "Image height", integer: true },
  minTriggerIntervalS: { min: 0, max: 30, label: "Minimum trigger interval" }
};

function numberOr(value: unknown, fallback: number) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/** Fills missing fields from defaults while keeping invalid values visible to validation. */
export function surveyPlanWithDefaults(value?: Partial<SurveyPlanSettings> | null): SurveyPlanSettings {
  const source = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof SurveyPlanSettings, unknown>>;
  const plan = { ...defaultSurveyPlan };
  for (const key of Object.keys(limits) as NumericKey[]) {
    plan[key] = numberOr(source[key], defaultSurveyPlan[key]);
  }
  plan.cameraPreset = typeof source.cameraPreset === "string" ? source.cameraPreset : defaultSurveyPlan.cameraPreset;
  return plan;
}

/** Applies a preset's optics; "custom" keeps the entered values. */
export function applySurveyCameraPreset(plan: SurveyPlanSettings, presetId: string): SurveyPlanSettings {
  const preset = surveyCameraPresets.find((candidate) => candidate.id === presetId);
  if (!preset) return { ...plan, cameraPreset: "custom" };
  return {
    ...plan,
    cameraPreset: preset.id,
    sensorWidthMm: preset.sensorWidthMm,
    sensorHeightMm: preset.sensorHeightMm,
    focalLengthMm: preset.focalLengthMm,
    imageWidthPx: preset.imageWidthPx,
    imageHeightPx: preset.imageHeightPx
  };
}

function toGeographic(plan: SurveyPlanSettings, northM: number, eastM: number): SurveyPoint {
  const latRad = (plan.originLat * Math.PI) / 180;
  return {
    northM,
    eastM,
    lat: plan.originLat + (northM / EARTH_RADIUS_M) * (180 / Math.PI),
    lon: plan.originLon + (eastM / (EARTH_RADIUS_M * Math.cos(latRad))) * (180 / Math.PI)
  };
}

function emptyResult(plan: SurveyPlanSettings, errors: string[], assumptions: string[]): SurveyPlanResult {
  return {
    plan, valid: false, gsdCmPerPx: 0, footprintAcrossM: 0, footprintAlongM: 0, lineSpacingM: 0, triggerDistanceM: 0,
    triggerIntervalS: 0, lineCount: 0, photoCount: 0, surveyLengthM: 0, transitLengthM: 0, routeLengthM: 0, flightTimeMin: 0,
    maxDistanceFromHomeM: 0, missionItemCount: 0, lines: [], errors, warnings: [], assumptions
  };
}

/**
 * Plans a boustrophedon ("lawnmower") photo survey over a rectangle. The image
 * width spans the flight lines, so side overlap sets line spacing and front
 * overlap sets the camera trigger distance along each line.
 */
export function planSurvey(input: Partial<SurveyPlanSettings> | null | undefined, context: SurveyContext = {}): SurveyPlanResult {
  const plan = surveyPlanWithDefaults(input);
  const vehicle = context.vehicle ?? context.settings?.vehicle ?? "ArduCopter";
  const assumptions = [
    "Flat terrain: altitude is height above home, so ground resolution changes over sloped ground.",
    "Camera points straight down with the image width across the flight lines.",
    "Flight time uses constant survey speed over the route; climb, turns, and acceleration are excluded.",
    "Positions use a local flat-earth projection around home, suitable for areas up to tens of kilometres."
  ];
  const errors: string[] = [];
  for (const key of Object.keys(limits) as NumericKey[]) {
    const { min, max, label, integer } = limits[key];
    const value = plan[key];
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      errors.push(`${label} must be ${integer ? "a whole number" : "a number"} from ${min} to ${max}.`);
    }
  }
  if (vehicle === "Rover") {
    errors.push("Aerial survey planning needs an ArduCopter or ArduPlane design.");
  }
  if (errors.length) return emptyResult(plan, errors, assumptions);

  const footprintAcrossM = (plan.sensorWidthMm * plan.altitudeM) / plan.focalLengthMm;
  const footprintAlongM = (plan.sensorHeightMm * plan.altitudeM) / plan.focalLengthMm;
  // Report the coarser axis so non-square pixels never overstate resolution.
  const gsdCmPerPx = Math.max(footprintAcrossM / plan.imageWidthPx, footprintAlongM / plan.imageHeightPx) * 100;
  const lineSpacingM = footprintAcrossM * (1 - plan.sideOverlapPercent / 100);
  const triggerDistanceM = footprintAlongM * (1 - plan.frontOverlapPercent / 100);
  const triggerIntervalS = triggerDistanceM / plan.speedMps;
  // Enough lines that the outer image edges reach both sides of the area.
  const lineCount = Math.max(1, Math.ceil(Math.max(0, plan.areaWidthM - footprintAcrossM) / lineSpacingM - 1e-9) + 1);
  // Home, takeoff, speed, four items per line (two waypoints, trigger on/off), RTL.
  const missionItemCount = 3 + lineCount * 4 + 1;
  if (missionItemCount > MAX_MISSION_ITEMS) {
    return emptyResult(plan, [`The survey needs ${missionItemCount} mission items; the limit is ${MAX_MISSION_ITEMS}. Reduce the area or overlap, or fly higher.`], assumptions);
  }

  const heading = (plan.headingDeg * Math.PI) / 180;
  const along = { north: Math.cos(heading), east: Math.sin(heading) };
  const across = { north: -Math.sin(heading), east: Math.cos(heading) };
  const halfLength = plan.areaLengthM / 2;
  const lines: SurveyLine[] = [];
  for (let index = 0; index < lineCount; index += 1) {
    const offset = (index - (lineCount - 1) / 2) * lineSpacingM;
    const direction = index % 2 === 0 ? 1 : -1;
    const centreNorth = plan.offsetNorthM + offset * across.north;
    const centreEast = plan.offsetEastM + offset * across.east;
    const point = (sign: number) => toGeographic(plan, centreNorth + sign * halfLength * along.north, centreEast + sign * halfLength * along.east);
    lines.push({ start: point(-direction), end: point(direction) });
  }

  const distance = (left: { northM: number; eastM: number }, right: { northM: number; eastM: number }) =>
    Math.hypot(right.northM - left.northM, right.eastM - left.eastM);
  const home = { northM: 0, eastM: 0 };
  const surveyLengthM = lines.reduce((sum, line, index) =>
    sum + distance(line.start, line.end) + (index > 0 ? distance(lines[index - 1].end, line.start) : 0), 0);
  const transitLengthM = distance(home, lines[0].start) + distance(lines[lines.length - 1].end, home);
  const routeLengthM = surveyLengthM + transitLengthM;
  const flightTimeMin = routeLengthM / plan.speedMps / 60;
  const photosPerLine = Math.floor(plan.areaLengthM / triggerDistanceM + 1e-9) + 1;
  const maxDistanceFromHomeM = Math.max(...lines.flatMap((line) => [distance(home, line.start), distance(home, line.end)]));

  const warnings: string[] = [];
  if (plan.altitudeM > REGULATORY_CEILING_M) {
    warnings.push(`Survey altitude is above ${REGULATORY_CEILING_M} m, a common regulatory ceiling. Confirm local airspace rules.`);
  }
  if (plan.frontOverlapPercent < 60 || plan.sideOverlapPercent < 50) {
    warnings.push("Overlap is low for photogrammetry; mapping commonly uses 70-80% front and 60-70% side overlap.");
  }
  if (plan.minTriggerIntervalS > 0 && triggerIntervalS < plan.minTriggerIntervalS) {
    warnings.push(`Photos are due every ${triggerIntervalS.toFixed(2)} s, faster than the camera's ${plan.minTriggerIntervalS} s minimum. Fly at ${(triggerDistanceM / plan.minTriggerIntervalS).toFixed(1)} m/s or less.`);
  }
  if (vehicle === "ArduPlane" && plan.speedMps < 12) {
    warnings.push("Survey speed is low for a fixed-wing aircraft; confirm it stays above the stall speed with margin.");
  }
  if (vehicle === "ArduPlane" && lineSpacingM < 40) {
    warnings.push("Line spacing is tight for fixed-wing turns; the aircraft may overshoot the next line.");
  }
  warnings.push(...fenceRouteIssues(context.settings, { maxDistanceM: maxDistanceFromHomeM, maxAltitudeM: plan.altitudeM }));

  let enduranceUsePercent: number | undefined;
  if (context.enduranceMin !== undefined && Number.isFinite(context.enduranceMin) && context.enduranceMin > 0) {
    enduranceUsePercent = (flightTimeMin / context.enduranceMin) * 100;
    if (enduranceUsePercent > 100) {
      warnings.push(`Estimated flight time exceeds the ${context.enduranceMin.toFixed(1)} min endurance estimate. Split the survey into several flights.`);
    } else if (enduranceUsePercent > 75) {
      warnings.push("Survey leaves less than 25% of estimated endurance in reserve.");
    }
  } else if (context.enduranceMin !== undefined) {
    warnings.push("Endurance is unavailable for this design, so flight time cannot be checked against the battery.");
  }

  return {
    plan, valid: true, gsdCmPerPx, footprintAcrossM, footprintAlongM, lineSpacingM, triggerDistanceM, triggerIntervalS,
    lineCount, photoCount: photosPerLine * lineCount, surveyLengthM, transitLengthM, routeLengthM, flightTimeMin,
    maxDistanceFromHomeM, missionItemCount, enduranceUsePercent, lines, errors: [], warnings, assumptions
  };
}

function row(seq: number, frame: number, command: number, params: number[], lat: number, lon: number, alt: number, current = 0) {
  const values = params.map((value) => String(Number(value.toFixed(3))));
  return [seq, current, frame, command, ...values, lat.toFixed(7), lon.toFixed(7), Number(alt.toFixed(2)), 1].join("\t");
}

/** QGC WPL 110 mission for a valid survey. Altitudes are relative to home. */
export function surveyMissionText(result: SurveyPlanResult, vehicle: SimulationSettings["vehicle"] = "ArduCopter"): string {
  if (!result.valid) throw new Error(result.errors[0] ?? "Survey plan is invalid.");
  const { plan } = result;
  const relative = 3;
  const rows: string[] = [];
  let seq = 0;
  // Item 0 is replaced by the vehicle's home position on upload.
  rows.push(row(seq++, 0, 16, [0, 0, 0, 0], plan.originLat, plan.originLon, 0, 1));
  // Plane takeoff param 1 is the minimum climb pitch; Copter ignores it.
  rows.push(row(seq++, relative, 22, [vehicle === "ArduPlane" ? 15 : 0, 0, 0, 0], plan.originLat, plan.originLon, plan.altitudeM));
  // DO_CHANGE_SPEED: Plane uses airspeed (0), Copter ground speed (1); -1 leaves throttle unchanged.
  rows.push(row(seq++, relative, 178, [vehicle === "ArduPlane" ? 0 : 1, plan.speedMps, -1, 0], 0, 0, 0));
  for (const line of result.lines) {
    rows.push(row(seq++, relative, 16, [0, 0, 0, 0], line.start.lat, line.start.lon, plan.altitudeM));
    // DO_SET_CAM_TRIGG_DIST: distance, default shutter, trigger once immediately.
    rows.push(row(seq++, relative, 206, [result.triggerDistanceM, 0, 1, 0], 0, 0, 0));
    rows.push(row(seq++, relative, 16, [0, 0, 0, 0], line.end.lat, line.end.lon, plan.altitudeM));
    rows.push(row(seq++, relative, 206, [0, 0, 0, 0], 0, 0, 0));
  }
  rows.push(row(seq++, relative, 20, [0, 0, 0, 0], 0, 0, 0));
  return `QGC WPL 110\n${rows.join("\n")}\n`;
}
