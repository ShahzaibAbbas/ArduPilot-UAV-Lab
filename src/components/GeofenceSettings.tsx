import type { FenceAction, SimulationSettings } from "../domain/design";
import { FENCE_ALT_MAX_RANGE_M, FENCE_MARGIN_RANGE_M, FENCE_RADIUS_RANGE_M, defaultFence, fenceActionOptions, fenceHasAltitude, fenceSettings } from "../../server/geofence.js";

interface Props {
  settings: SimulationSettings;
  onChange: (patch: Partial<SimulationSettings>) => void;
}

export function GeofenceSettings({ settings, onChange }: Props) {
  const fence = fenceSettings(settings);
  const actions = fenceActionOptions(settings.vehicle);
  const altitude = fenceHasAltitude(settings.vehicle);
  const action = settings.fenceAction ?? defaultFence.action;
  return (
    <div className="geofence-settings">
      <label className="toggle-row">
        <input type="checkbox" checked={fence.enabled} onChange={(event) => onChange({ fenceEnabled: event.target.checked })} />
        <span>Geofence: home-centred circle{altitude ? " and altitude ceiling" : ""}</span>
      </label>
      {fence.enabled ? (
        <>
          <div className="failsafe-grid">
            <label className="field">
              <span>Radius<small>m</small></span>
              <input type="number" aria-label="Fence radius" min={FENCE_RADIUS_RANGE_M.min} max={FENCE_RADIUS_RANGE_M.max} step={10}
                value={settings.fenceRadiusM ?? defaultFence.radiusM} onChange={(event) => onChange({ fenceRadiusM: Number(event.target.value) })} />
            </label>
            {altitude ? (
              <label className="field">
                <span>Ceiling<small>m</small></span>
                <input type="number" aria-label="Fence ceiling" min={FENCE_ALT_MAX_RANGE_M.min} max={FENCE_ALT_MAX_RANGE_M.max} step={5}
                  value={settings.fenceAltMaxM ?? defaultFence.altMaxM} onChange={(event) => onChange({ fenceAltMaxM: Number(event.target.value) })} />
              </label>
            ) : null}
            <label className="field">
              <span>Margin<small>m</small></span>
              <input type="number" aria-label="Fence margin" min={FENCE_MARGIN_RANGE_M.min} max={FENCE_MARGIN_RANGE_M.max} step={0.5}
                value={settings.fenceMarginM ?? defaultFence.marginM} onChange={(event) => onChange({ fenceMarginM: Number(event.target.value) })} />
            </label>
            <label className="field">
              <span>Breach action</span>
              <select aria-label="Fence breach action" value={action} onChange={(event) => onChange({ fenceAction: event.target.value as FenceAction })}>
                {actions.map((option) => <option key={option.action} value={option.action}>{option.label}</option>)}
                {!actions.some((option) => option.action === action) ? <option value={action}>{action} (unsupported)</option> : null}
              </select>
            </label>
          </div>
          {fence.issues.map((issue) => <p className="ai-warning" role="alert" key={issue.key}>{issue.message}</p>)}
          <p className="scenario-note">Exports FENCE_* starter parameters. Radius and ceiling are measured from home; ArduPilot needs a position estimate before it will arm with this fence.</p>
        </>
      ) : null}
    </div>
  );
}
