// Home-centred circular geofence shared by the SITL panel, validation, the survey
// planner and parameter exports. Values follow ArduPilot's AC_Fence metadata:
// FENCE_TYPE bit 0 = max altitude, bit 1 = circle; Rover has no altitude fence.
// https://github.com/ArduPilot/ardupilot/blob/master/libraries/AC_Fence/AC_Fence.cpp
export const FENCE_RADIUS_RANGE_M = Object.freeze({ min: 30, max: 10000 });
export const FENCE_ALT_MAX_RANGE_M = Object.freeze({ min: 10, max: 1000 });
export const FENCE_MARGIN_RANGE_M = Object.freeze({ min: 1, max: 10 });

export const defaultFence = Object.freeze({ enabled: false, radiusM: 300, altMaxM: 100, marginM: 2, action: "RTL" });

// FENCE_ACTION enums differ for each vehicle firmware.
const fenceActions = {
  ArduCopter: [
    { action: "Report", value: 0, label: "Report only" },
    { action: "RTL", value: 1, label: "RTL or Land" },
    { action: "Land", value: 2, label: "Always Land" },
    { action: "SmartRTL", value: 3, label: "SmartRTL or RTL or Land" },
    { action: "Brake", value: 4, label: "Brake or Land" }
  ],
  ArduPlane: [
    { action: "Report", value: 0, label: "Report only" },
    { action: "RTL", value: 1, label: "RTL" },
    { action: "Guided", value: 6, label: "Guided (loiter at return point)" }
  ],
  Rover: [
    { action: "Report", value: 0, label: "Report only" },
    { action: "RTL", value: 1, label: "RTL or Hold" },
    { action: "Hold", value: 2, label: "Hold" },
    { action: "SmartRTL", value: 3, label: "SmartRTL or RTL or Hold" }
  ]
};

export function fenceActionOptions(vehicle = "ArduCopter") {
  return (fenceActions[vehicle] ?? fenceActions.ArduCopter).map((option) => ({ ...option }));
}

export function fenceHasAltitude(vehicle = "ArduCopter") {
  return vehicle !== "Rover";
}

export function fenceTypeValue(vehicle = "ArduCopter") {
  return fenceHasAltitude(vehicle) ? 3 : 2;
}

function numberSetting(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/** Reads fence settings with defaults and reports every invalid value instead of clamping it. */
export function fenceSettings(settings = {}) {
  const vehicle = settings.vehicle ?? "ArduCopter";
  const issues = [];
  const read = (key, fallback, range, label) => {
    const value = numberSetting(settings[key], fallback);
    if (!Number.isFinite(value) || value < range.min || value > range.max) {
      issues.push({ key, message: `${label} must be between ${range.min} and ${range.max} m.` });
    }
    return value;
  };
  const enabled = settings.fenceEnabled === true;
  const radiusM = read("fenceRadiusM", defaultFence.radiusM, FENCE_RADIUS_RANGE_M, "Fence radius");
  const altMaxM = read("fenceAltMaxM", defaultFence.altMaxM, FENCE_ALT_MAX_RANGE_M, "Fence ceiling");
  const marginM = read("fenceMarginM", defaultFence.marginM, FENCE_MARGIN_RANGE_M, "Fence margin");
  const action = String(settings.fenceAction ?? defaultFence.action);
  const selected = fenceActionOptions(vehicle).find((option) => option.action === action);
  if (!selected) {
    issues.push({ key: "fenceAction", message: `${vehicle} does not support the ${action} fence action.` });
  }
  return { vehicle, enabled, radiusM, altMaxM, marginM, action, actionValue: selected?.value, actionLabel: selected?.label, issues };
}

/**
 * Starter FENCE_* parameters. A disabled fence emits nothing so the vehicle's
 * existing fence configuration is left untouched.
 */
export function fenceParameterEntries(settings = {}) {
  const fence = fenceSettings(settings);
  if (!fence.enabled) return [];
  if (fence.issues.length) {
    throw Object.assign(new Error(`Geofence: ${fence.issues.map((issue) => issue.message).join(" ")}`), { statusCode: 400 });
  }
  const altitude = fenceHasAltitude(fence.vehicle);
  return [
    { parameter: "FENCE_ENABLE", value: "1", source: "Geofence setting", reason: "Enables the geofence at boot so pre-arm checks can verify it." },
    {
      parameter: "FENCE_TYPE",
      value: String(fenceTypeValue(fence.vehicle)),
      source: "Geofence setting",
      reason: altitude
        ? "Bitmask 3 enables the maximum-altitude ceiling and the home-centred circle."
        : "Bitmask 2 enables the home-centred circle; Rover has no altitude fence."
    },
    {
      parameter: "FENCE_ACTION",
      value: String(fence.actionValue),
      source: "Geofence breach action",
      reason: `Maps ${fence.actionLabel} to the ${fence.vehicle} fence action value.`
    },
    { parameter: "FENCE_RADIUS", value: String(fence.radiusM), source: "Geofence setting", reason: "Circle radius in metres, centred on the home position." },
    ...(altitude ? [{
      parameter: "FENCE_ALT_MAX",
      value: String(fence.altMaxM),
      source: "Geofence setting",
      reason: "Altitude ceiling in metres above home."
    }] : []),
    { parameter: "FENCE_MARGIN", value: String(fence.marginM), source: "Geofence setting", reason: "Distance inside the fence that recovery actions aim to keep." }
  ];
}

/**
 * Compares a planned route envelope with the fence. Distances are horizontal
 * metres from home; altitudes are metres above home.
 */
export function fenceRouteIssues(settings = {}, { maxDistanceM = 0, maxAltitudeM = 0 } = {}) {
  const fence = fenceSettings(settings);
  if (!fence.enabled || fence.issues.length) return [];
  const issues = [];
  if (maxDistanceM > fence.radiusM - fence.marginM) {
    issues.push(`Route reaches ${Math.round(maxDistanceM)} m from home, beyond the ${fence.radiusM} m fence less its ${fence.marginM} m margin.`);
  }
  if (fenceHasAltitude(fence.vehicle) && maxAltitudeM > fence.altMaxM - fence.marginM) {
    issues.push(`Route altitude ${Math.round(maxAltitudeM)} m reaches the ${fence.altMaxM} m fence ceiling less its ${fence.marginM} m margin.`);
  }
  return issues;
}
