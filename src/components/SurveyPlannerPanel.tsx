import { Crosshair, Download, MapPin, Route } from "lucide-react";
import { useMemo } from "react";
import type { SimulationSettings, SurveyPlanSettings } from "../domain/design";
import { applySurveyCameraPreset, planSurvey, surveyCameraPresets, surveyMissionText, type SurveyPlanResult } from "../domain/surveyPlanner";
import { fenceSettings } from "../../server/geofence.js";

interface SurveyPlannerPanelProps {
  plan: SurveyPlanSettings;
  settings: SimulationSettings;
  /** Estimated cruise endurance to the low-battery reserve; 0 when unknown. */
  enduranceMin: number;
  livePosition: { lat: number; lon: number; label: string } | null;
  /** Mission text currently selected for upload from this planner, if any. */
  selectedSurveyText: string | null;
  onChange: (plan: SurveyPlanSettings) => void;
  onUseAsMission: (text: string, result: SurveyPlanResult) => void;
  onDownload: (text: string) => void;
}

type NumericField = Exclude<keyof SurveyPlanSettings, "cameraPreset">;

function format(value: number, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : "--";
}

function SurveyPreview({ result, settings }: { result: SurveyPlanResult; settings: SimulationSettings }) {
  const fence = fenceSettings(settings);
  const fenceRadius = fence.enabled && !fence.issues.length ? fence.radiusM : 0;
  const points = result.lines.flatMap((line) => [line.start, line.end]);
  const xs = [0, ...points.map((point) => point.eastM)];
  const ys = [0, ...points.map((point) => -point.northM)];
  const pad = Math.max(10, (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) * 0.06);
  const minX = Math.min(...xs, -fenceRadius) - pad;
  const maxX = Math.max(...xs, fenceRadius) + pad;
  const minY = Math.min(...ys, -fenceRadius) - pad;
  const maxY = Math.max(...ys, fenceRadius) + pad;
  const size = Math.max(maxX - minX, maxY - minY);
  const stroke = size / 220;
  const path = [{ eastM: 0, northM: 0 }, ...points, { eastM: 0, northM: 0 }]
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.eastM.toFixed(1)} ${(-point.northM).toFixed(1)}`)
    .join(" ");

  return (
    <svg className="survey-preview" viewBox={`${minX} ${minY} ${size} ${size}`} role="img" aria-label={`Survey route preview: ${result.lineCount} lines${fenceRadius ? ` and a ${fenceRadius} m fence circle` : ""}`}>
      {fenceRadius ? <circle className="survey-fence" cx={0} cy={0} r={fenceRadius} /> : null}
      <path className="survey-route" d={path} />
      {result.lines.map((line, index) => (
        <circle key={index} className="survey-line-start" cx={line.start.eastM} cy={-line.start.northM} r={stroke * 2.4} />
      ))}
      <circle className="survey-home" cx={0} cy={0} r={stroke * 4} />
    </svg>
  );
}

export function SurveyPlannerPanel({ plan, settings, enduranceMin, livePosition, selectedSurveyText, onChange, onUseAsMission, onDownload }: SurveyPlannerPanelProps) {
  const result = useMemo(() => planSurvey(plan, { settings, vehicle: settings.vehicle, enduranceMin }), [plan, settings, enduranceMin]);
  const missionText = useMemo(() => (result.valid ? surveyMissionText(result, settings.vehicle) : ""), [result, settings.vehicle]);
  const missionSelected = selectedSurveyText !== null;
  const selectionCurrent = missionSelected && selectedSurveyText === missionText;
  const update = (key: NumericField, value: string) => {
    const next = { ...plan, [key]: Number(value) };
    const optics: NumericField[] = ["sensorWidthMm", "sensorHeightMm", "focalLengthMm", "imageWidthPx", "imageHeightPx"];
    onChange(optics.includes(key) ? { ...next, cameraPreset: "custom" } : next);
  };
  const field = (key: NumericField, label: string, unit: string, attributes: { min: number; max: number; step?: number }) => (
    <label className="field" key={key}>
      <span>
        {label}
        {unit ? <small>{unit}</small> : null}
      </span>
      <input type="number" aria-label={label} value={Number.isFinite(plan[key]) ? plan[key] : ""} min={attributes.min} max={attributes.max} step={attributes.step ?? 1} onChange={(event) => update(key, event.target.value)} />
    </label>
  );
  const metrics = result.valid ? [
    { label: "Ground resolution", value: format(result.gsdCmPerPx, 2), unit: "cm/px" },
    { label: "Image footprint", value: `${format(result.footprintAcrossM, 0)} x ${format(result.footprintAlongM, 0)}`, unit: "m" },
    { label: "Line spacing", value: format(result.lineSpacingM, 1), unit: "m" },
    { label: "Trigger distance", value: format(result.triggerDistanceM, 1), unit: "m" },
    { label: "Flight lines", value: String(result.lineCount), unit: "" },
    { label: "Photos", value: String(result.photoCount), unit: "" },
    { label: "Route length", value: format(result.routeLengthM / 1000, 2), unit: "km" },
    { label: "Flight time", value: format(result.flightTimeMin, 1), unit: "min" },
    { label: "Endurance used", value: result.enduranceUsePercent === undefined ? "--" : `${Math.round(result.enduranceUsePercent)}`, unit: "%" },
    { label: "Farthest point", value: format(result.maxDistanceFromHomeM, 0), unit: "m" }
  ] : [];
  const status = !result.valid ? { label: "Invalid", tone: "bad" } : result.warnings.length ? { label: "Review", tone: "neutral" } : { label: "Ready", tone: "good" };

  return (
    <div className="detail-content survey-planner">
      <div className="panel-title">
        <span>Survey planner</span>
        <span className={`status-pill ${status.tone}`}>{status.label}</span>
      </div>

      <section className="mission-brief-card">
        <small>Photo survey</small>
        <strong>Plan a lawnmower route with camera triggering for mapping.</strong>
        <span>Home is the takeoff position. The area centre can be offset from home, and lines follow the heading you set.</span>
      </section>

      <section className="mission-test">
        <h2>Home and area</h2>
        <div className="environment-grid">
          {field("originLat", "Home latitude", "deg", { min: -85, max: 85, step: 0.000001 })}
          {field("originLon", "Home longitude", "deg", { min: -180, max: 180, step: 0.000001 })}
        </div>
        <button className="guide-action" type="button" disabled={!livePosition} onClick={() => livePosition && onChange({ ...plan, originLat: Number(livePosition.lat.toFixed(7)), originLon: Number(livePosition.lon.toFixed(7)) })}>
          <Crosshair size={15} />
          <span>{livePosition ? `Use ${livePosition.label} position` : "Use vehicle position (no live position)"}</span>
        </button>
        <div className="environment-grid">
          {field("areaWidthM", "Area width", "m", { min: 10, max: 20000, step: 10 })}
          {field("areaLengthM", "Area length", "m", { min: 10, max: 20000, step: 10 })}
          {field("offsetNorthM", "Centre north of home", "m", { min: -20000, max: 20000, step: 10 })}
          {field("offsetEastM", "Centre east of home", "m", { min: -20000, max: 20000, step: 10 })}
          {field("headingDeg", "Line heading", "deg", { min: 0, max: 360, step: 5 })}
        </div>
      </section>

      <section className="mission-test">
        <h2>Flight and camera</h2>
        <div className="environment-grid">
          {field("altitudeM", "Altitude above home", "m", { min: 5, max: 1000, step: 5 })}
          {field("speedMps", "Survey speed", "m/s", { min: 1, max: 40, step: 0.5 })}
          {field("frontOverlapPercent", "Front overlap", "%", { min: 0, max: 95, step: 5 })}
          {field("sideOverlapPercent", "Side overlap", "%", { min: 0, max: 95, step: 5 })}
        </div>
        <label className="field">
          <span>Camera</span>
          <select aria-label="Camera" value={plan.cameraPreset} onChange={(event) => onChange(applySurveyCameraPreset(plan, event.target.value))}>
            {surveyCameraPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
            <option value="custom">Custom optics</option>
          </select>
        </label>
        <div className="environment-grid">
          {field("sensorWidthMm", "Sensor width", "mm", { min: 1, max: 100, step: 0.01 })}
          {field("sensorHeightMm", "Sensor height", "mm", { min: 1, max: 100, step: 0.01 })}
          {field("focalLengthMm", "Focal length", "mm", { min: 1, max: 500, step: 0.1 })}
          {field("minTriggerIntervalS", "Min trigger interval", "s", { min: 0, max: 30, step: 0.1 })}
          {field("imageWidthPx", "Image width", "px", { min: 100, max: 20000 })}
          {field("imageHeightPx", "Image height", "px", { min: 100, max: 20000 })}
        </div>
        <p className="scenario-note">Camera presets are generic sensor formats. Enter the installed camera's datasheet values for real flights.</p>
      </section>

      {result.valid ? (
        <>
          <div className="ai-metric-grid">
            {metrics.map((metric) => (
              <div className="ai-metric-card" key={metric.label}>
                <span>{metric.label}</span>
                <strong>
                  {metric.value}
                  {metric.unit ? <small>{metric.unit}</small> : null}
                </strong>
              </div>
            ))}
          </div>
          <SurveyPreview result={result} settings={settings} />
        </>
      ) : null}

      <section className="ai-detail-list" aria-live="polite">
        <h2>{result.valid ? "Checks & assumptions" : "Fix before generating"}</h2>
        {result.errors.map((error) => <p className="ai-warning" key={error}>{error}</p>)}
        {result.warnings.map((warning) => <p className="ai-warning" key={warning}>{warning}</p>)}
        {result.valid && !result.warnings.length ? <p>No survey warnings for this design.</p> : null}
        {result.assumptions.map((assumption) => <p key={assumption}>{assumption}</p>)}
      </section>

      <div className="action-grid">
        <button type="button" disabled={!result.valid || selectionCurrent} onClick={() => onUseAsMission(missionText, result)}>
          <Route size={16} />
          <span>{selectionCurrent ? "Mission route selected" : missionSelected ? "Update mission route" : "Use as mission route"}</span>
        </button>
        <button type="button" disabled={!result.valid} onClick={() => onDownload(missionText)}>
          <Download size={16} />
          <span>Export .waypoints</span>
        </button>
      </div>
      {missionSelected ? (
        <p className="scenario-note" role="status">
          <MapPin size={13} aria-hidden="true" />{" "}
          {selectionCurrent
            ? `The Mission panel will upload this survey (${result.missionItemCount} items).`
            : "The survey changed after it was selected. Update the mission route before uploading."}
        </p>
      ) : null}
    </div>
  );
}
