import test from "node:test";
import assert from "node:assert/strict";
import { defaultFence, fenceActionOptions, fenceParameterEntries, fenceRouteIssues, fenceSettings, fenceTypeValue } from "./geofence.js";

const values = (settings) => Object.fromEntries(fenceParameterEntries(settings).map((entry) => [entry.parameter, Number(entry.value)]));

test("a disabled fence exports nothing so vehicle fence settings stay untouched", () => {
  assert.equal(defaultFence.enabled, false);
  assert.deepEqual(fenceParameterEntries({ vehicle: "ArduCopter" }), []);
  assert.deepEqual(fenceParameterEntries({ vehicle: "ArduCopter", fenceEnabled: false, fenceRadiusM: 5 }), []);
});

test("Copter exports a home circle with altitude ceiling and AC_Fence action values", () => {
  assert.deepEqual(values({ vehicle: "ArduCopter", fenceEnabled: true }), {
    FENCE_ENABLE: 1, FENCE_TYPE: 3, FENCE_ACTION: 1, FENCE_RADIUS: 300, FENCE_ALT_MAX: 100, FENCE_MARGIN: 2
  });
  const expected = { Report: 0, RTL: 1, Land: 2, SmartRTL: 3, Brake: 4 };
  for (const [action, value] of Object.entries(expected)) {
    assert.equal(values({ vehicle: "ArduCopter", fenceEnabled: true, fenceAction: action }).FENCE_ACTION, value, action);
  }
});

test("Plane and Rover use their own action enums; Rover has no altitude fence", () => {
  assert.deepEqual(fenceActionOptions("ArduPlane").map((option) => [option.action, option.value]), [["Report", 0], ["RTL", 1], ["Guided", 6]]);
  assert.equal(values({ vehicle: "ArduPlane", fenceEnabled: true, fenceAction: "Guided" }).FENCE_ACTION, 6);
  const rover = values({ vehicle: "Rover", fenceEnabled: true, fenceAction: "Hold", fenceRadiusM: 80 });
  assert.equal(fenceTypeValue("Rover"), 2);
  assert.deepEqual(rover, { FENCE_ENABLE: 1, FENCE_TYPE: 2, FENCE_ACTION: 2, FENCE_RADIUS: 80, FENCE_MARGIN: 2 });
});

test("unsupported actions and out-of-range values are reported and block export", () => {
  const plane = fenceSettings({ vehicle: "ArduPlane", fenceEnabled: true, fenceAction: "Land" });
  assert.match(plane.issues[0].message, /ArduPlane does not support the Land fence action/);
  assert.throws(() => fenceParameterEntries({ vehicle: "ArduPlane", fenceEnabled: true, fenceAction: "Land" }),
    (error) => error.statusCode === 400 && /Geofence/.test(error.message));
  const ranges = fenceSettings({ fenceEnabled: true, fenceRadiusM: 20, fenceAltMaxM: 5000, fenceMarginM: "wide" });
  assert.deepEqual(ranges.issues.map((issue) => issue.key), ["fenceRadiusM", "fenceAltMaxM", "fenceMarginM"]);
  assert.deepEqual(fenceSettings({ fenceEnabled: true, fenceRadiusM: 30, fenceMarginM: 10 }).issues, []);
});

test("route checks compare distance and altitude with the fence less its margin", () => {
  const settings = { vehicle: "ArduCopter", fenceEnabled: true, fenceRadiusM: 200, fenceAltMaxM: 80, fenceMarginM: 5 };
  assert.deepEqual(fenceRouteIssues(settings, { maxDistanceM: 195, maxAltitudeM: 75 }), []);
  const issues = fenceRouteIssues(settings, { maxDistanceM: 196, maxAltitudeM: 76 });
  assert.equal(issues.length, 2);
  assert.match(issues[0], /196 m from home/);
  assert.match(issues[1], /80 m fence ceiling/);
  assert.deepEqual(fenceRouteIssues({ ...settings, vehicle: "Rover" }, { maxDistanceM: 10, maxAltitudeM: 500 }), []);
  assert.deepEqual(fenceRouteIssues({ ...settings, fenceEnabled: false }, { maxDistanceM: 5000 }), []);
});
