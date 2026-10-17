export type FenceAction = "Report" | "RTL" | "Land" | "SmartRTL" | "Brake" | "Hold" | "Guided";
export type FenceVehicle = "ArduCopter" | "ArduPlane" | "Rover";
export interface FenceRange { min: number; max: number; }
export interface FenceActionOption { action: FenceAction; value: number; label: string; }
export interface FenceIssue { key: string; message: string; }
export interface FenceSettings {
  vehicle: FenceVehicle;
  enabled: boolean;
  radiusM: number;
  altMaxM: number;
  marginM: number;
  action: string;
  actionValue?: number;
  actionLabel?: string;
  issues: FenceIssue[];
}
export interface FenceParameterEntry { parameter: string; value: string; source: string; reason: string; }
export interface FenceSettingsInput {
  vehicle?: FenceVehicle;
  fenceEnabled?: boolean;
  fenceRadiusM?: number;
  fenceAltMaxM?: number;
  fenceMarginM?: number;
  fenceAction?: string;
}
export const FENCE_RADIUS_RANGE_M: Readonly<FenceRange>;
export const FENCE_ALT_MAX_RANGE_M: Readonly<FenceRange>;
export const FENCE_MARGIN_RANGE_M: Readonly<FenceRange>;
export const defaultFence: Readonly<{ enabled: boolean; radiusM: number; altMaxM: number; marginM: number; action: FenceAction }>;
export function fenceActionOptions(vehicle?: FenceVehicle): FenceActionOption[];
export function fenceHasAltitude(vehicle?: FenceVehicle): boolean;
export function fenceTypeValue(vehicle?: FenceVehicle): number;
export function fenceSettings(settings?: FenceSettingsInput): FenceSettings;
export function fenceParameterEntries(settings?: FenceSettingsInput): FenceParameterEntry[];
export function fenceRouteIssues(settings: FenceSettingsInput | undefined, route: { maxDistanceM?: number; maxAltitudeM?: number }): string[];
