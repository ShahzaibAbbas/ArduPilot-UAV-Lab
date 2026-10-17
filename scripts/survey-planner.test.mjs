import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { missionDistanceKm, parseMissionText } from "../server/missionFiles.js";

const sourceRoot = fileURLToPath(new URL("../src/", import.meta.url));
const loaded = new Map();
const requirePackage = createRequire(import.meta.url);
function loadTypeScript(relativeFile) {
  const file = path.resolve(sourceRoot, relativeFile);
  if (loaded.has(file)) return loaded.get(file).exports;
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const module = { exports: {} };
  loaded.set(file, module);
  const requireLocal = (specifier) => specifier.startsWith(".")
    ? specifier.endsWith(".js") ? requirePackage(path.resolve(path.dirname(file), specifier))
      : loadTypeScript(path.relative(sourceRoot, path.resolve(path.dirname(file), `${specifier}.ts`)))
    : requirePackage(specifier);
  new Function("require", "module", "exports", outputText)(requireLocal, module, module.exports);
  return module.exports;
}

const { applySurveyCameraPreset, defaultSurveyPlan, planSurvey, surveyMissionText, surveyPlanWithDefaults } = loadTypeScript("domain/surveyPlanner.ts");
const { validateDesign } = loadTypeScript("domain/validators.ts");
const { createStarterDesign } = loadTypeScript("domain/starterDesign.ts");

const close = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? "value"}: expected ${expected} +/- ${tolerance}, got ${actual}`);

test("photogrammetry geometry follows sensor, lens, altitude, and overlap", () => {
  // 1-inch 20 MP preset at 60 m: 90 x 60 m footprint.
  const result = planSurvey(defaultSurveyPlan);
  assert.equal(result.valid, true);
  close(result.footprintAcrossM, 90, 1e-9, "footprint across");
  close(result.footprintAlongM, 60, 1e-9, "footprint along");
  close(result.gsdCmPerPx, (90 / 5472) * 100, 1e-9, "GSD");
  close(result.lineSpacingM, 31.5, 1e-9, "line spacing");
  close(result.triggerDistanceM, 15, 1e-9, "trigger distance");
  // Five lines put the outer image edges 216 m apart, covering the 200 m width.
  assert.equal(result.lineCount, 5);
  assert.ok((result.lineCount - 1) * result.lineSpacingM + result.footprintAcrossM >= defaultSurveyPlan.areaWidthM);
  assert.equal(result.photoCount, 5 * 21);
  close(result.flightTimeMin, result.routeLengthM / defaultSurveyPlan.speedMps / 60, 1e-9, "flight time");
});

test("lines alternate direction along the heading and stay centred on the offset area", () => {
  const north = planSurvey({ ...defaultSurveyPlan, offsetNorthM: 100, offsetEastM: -50 });
  north.lines.forEach((line, index) => {
    const direction = index % 2 === 0 ? 1 : -1;
    close(line.end.northM - line.start.northM, direction * 300, 1e-6, `line ${index} length`);
    close(line.start.eastM, line.end.eastM, 1e-6, `line ${index} is north-south`);
  });
  const easts = north.lines.map((line) => line.start.eastM);
  close((Math.min(...easts) + Math.max(...easts)) / 2, -50, 1e-6, "area centre east");
  close((north.lines[0].start.northM + north.lines[0].end.northM) / 2, 100, 1e-6, "area centre north");

  const east = planSurvey({ ...defaultSurveyPlan, headingDeg: 90 });
  close(east.lines[0].end.eastM - east.lines[0].start.eastM, 300, 1e-6, "heading 90 runs east");
  close(east.lines[0].end.northM, east.lines[0].start.northM, 1e-6, "heading 90 keeps latitude");
});

test("generated mission is accepted by the shared importer and matches the planned route", () => {
  const result = planSurvey(defaultSurveyPlan);
  const text = surveyMissionText(result, "ArduCopter");
  const items = parseMissionText(text);
  assert.equal(items.length, result.missionItemCount);
  assert.deepEqual(items.slice(0, 3).map((item) => item.command), [16, 22, 178]);
  assert.equal(items.at(-1).command, 20);
  assert.equal(items[2].params[1], defaultSurveyPlan.speedMps);
  const triggers = items.filter((item) => item.command === 206);
  assert.equal(triggers.length, result.lineCount * 2);
  assert.ok(triggers.every((item, index) => item.params[0] === (index % 2 === 0 ? 15 : 0)));
  // The importer stores relative-altitude waypoints (frame 3) as their integer form (frame 6).
  assert.ok(items.filter((item) => item.command === 16).slice(1).every((item) => item.frame === 6 && item.z === 60));
  // The importer's distance excludes the RTL leg back to home.
  const lastEnd = result.lines.at(-1).end;
  close(missionDistanceKm(items) * 1000 + Math.hypot(lastEnd.northM, lastEnd.eastM), result.routeLengthM, 1, "route length");
  const plane = parseMissionText(surveyMissionText(result, "ArduPlane"));
  assert.equal(plane[1].params[0], 15, "plane takeoff pitch");
  assert.equal(plane[2].params[0], 0, "plane airspeed change");
});

test("invalid inputs, Rover designs, and oversized surveys refuse to generate a mission", () => {
  const invalid = planSurvey({ ...defaultSurveyPlan, altitudeM: 0, imageWidthPx: 1000.5 });
  assert.equal(invalid.valid, false);
  assert.deepEqual(invalid.errors, ["Survey altitude must be a number from 5 to 1000.", "Image width must be a whole number from 100 to 20000."]);
  assert.throws(() => surveyMissionText(invalid), /Survey altitude/);
  assert.equal(planSurvey(surveyPlanWithDefaults({ speedMps: "fast" })).valid, false);
  assert.match(planSurvey(defaultSurveyPlan, { vehicle: "Rover" }).errors[0], /ArduCopter or ArduPlane/);
  const huge = planSurvey({ ...defaultSurveyPlan, areaWidthM: 20000, altitudeM: 5, sideOverlapPercent: 95 });
  assert.equal(huge.valid, false);
  assert.match(huge.errors[0], /limit is 5000/);
});

test("warnings cover camera rate, overlap, altitude, fence, and endurance", () => {
  const fast = planSurvey({ ...defaultSurveyPlan, speedMps: 20 });
  assert.ok(fast.warnings.some((warning) => /every 0\.75 s.*Fly at 15\.0 m\/s/.test(warning)));
  assert.ok(planSurvey({ ...defaultSurveyPlan, frontOverlapPercent: 50 }).warnings.some((warning) => /Overlap is low/.test(warning)));
  assert.ok(planSurvey({ ...defaultSurveyPlan, altitudeM: 150 }).warnings.some((warning) => /120 m/.test(warning)));
  const fenced = planSurvey(defaultSurveyPlan, { settings: { vehicle: "ArduCopter", fenceEnabled: true, fenceRadiusM: 100, fenceAltMaxM: 50 } });
  assert.equal(fenced.warnings.filter((warning) => /fence/.test(warning)).length, 2);
  assert.deepEqual(planSurvey(defaultSurveyPlan, { settings: { fenceEnabled: true, fenceRadiusM: 500, fenceAltMaxM: 120 } }).warnings, []);

  const base = planSurvey(defaultSurveyPlan);
  const short = planSurvey(defaultSurveyPlan, { enduranceMin: base.flightTimeMin / 0.8 });
  close(short.enduranceUsePercent, 80, 1e-9, "endurance use");
  assert.ok(short.warnings.some((warning) => /less than 25%/.test(warning)));
  assert.deepEqual(planSurvey(defaultSurveyPlan, { enduranceMin: base.flightTimeMin * 2 }).warnings, []);
  assert.ok(planSurvey(defaultSurveyPlan, { enduranceMin: base.flightTimeMin * 0.9 }).warnings.some((warning) => /exceeds/.test(warning)));
  assert.ok(planSurvey(defaultSurveyPlan, { enduranceMin: 0 }).warnings.some((warning) => /Endurance is unavailable/.test(warning)));
});

test("camera presets fill optics and unknown presets switch to custom", () => {
  const apsc = applySurveyCameraPreset(defaultSurveyPlan, "aps-c-24mp");
  assert.deepEqual([apsc.sensorWidthMm, apsc.focalLengthMm, apsc.imageWidthPx, apsc.cameraPreset], [23.5, 16, 6000, "aps-c-24mp"]);
  const custom = applySurveyCameraPreset(apsc, "unknown");
  assert.equal(custom.cameraPreset, "custom");
  assert.equal(custom.sensorWidthMm, 23.5);
  assert.deepEqual(surveyPlanWithDefaults(undefined), defaultSurveyPlan);
  assert.equal(surveyPlanWithDefaults({ altitudeM: "80" }).altitudeM, 80);
});

test("design validation reports fence settings that conflict with the mission", () => {
  const design = createStarterDesign();
  const issues = (settings) => validateDesign(design.nodes, design.edges, { ...design.settings, ...settings }).issues;
  assert.equal(issues({ fenceEnabled: false, fenceRadiusM: 1 }).some((issue) => issue.id.startsWith("fence-")), false);
  assert.deepEqual(issues({ fenceEnabled: true, fenceRadiusM: 1 }).filter((issue) => issue.id.startsWith("fence-")).map((issue) => [issue.id, issue.severity]),
    [["fence-fenceRadiusM-invalid", "error"]]);
  assert.ok(issues({ fenceEnabled: true, missionAltitudeM: 99 }).some((issue) => issue.id === "fence-ceiling-below-mission"));
  assert.equal(issues({ fenceEnabled: true, missionAltitudeM: 98 }).some((issue) => issue.id === "fence-ceiling-below-mission"), false);
  assert.ok(issues({ fenceEnabled: true, testScenario: "gps-denied" }).some((issue) => issue.id === "fence-gps-denied"));
});
