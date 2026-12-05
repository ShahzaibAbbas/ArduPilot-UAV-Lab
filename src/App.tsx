import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionLineType,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  reconnectEdge,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type NodeProps
} from "@xyflow/react";
import { SitlLaunchSettings } from "./components/SitlLaunchSettings";
import { SitlProcessControls } from "./components/SitlProcessControls";
import { SitlConsolePanel } from "./components/SitlConsolePanel";
import { AirframeSilhouette } from "./components/AirframeSilhouette";
import { IssueReviewDialog, ValidationIssueList, type ReviewIssue, type IssueAutoFixAction, type IssueLocation } from "./components/IssueReview";
import { autoWireSuggestions } from "./domain/autoWire";
import { MAX_MISSION_FILE_BYTES, missionDistanceKm, parseMissionText } from "../server/missionFiles.js";
import { batteryMetrics } from "../server/batteryModel.js";
import { GeofenceSettings } from "./components/GeofenceSettings";
import { SurveyPlannerPanel } from "./components/SurveyPlannerPanel";
import { surveyPlanWithDefaults, type SurveyPlanResult } from "./domain/surveyPlanner";
import {
  Anchor,
  AlertTriangle,
  Battery,
  Boxes,
  Cable,
  Camera,
  Check,
  CheckCircle2,
  CircleDot,
  CircuitBoard,
  Compass,
  Copy,
  Cpu,
  Download,
  FilePlus,
  FileJson,
  FolderOpen,
  Gauge,
  GitBranch,
  Link2,
  MapPin,
  Menu,
  Pencil,
  Play,
  Plus,
  Radio,
  Radar,
  RefreshCw,
  RotateCcw,
  Rotate3D,
  Save,
  ScanLine,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Siren,
  Sparkles,
  Terminal,
  Trash2,
  Redo2,
  Undo2,
  Wind,
  Wrench,
  X,
  Zap,
  type LucideIcon
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { defaultLabSettings, defaultSettings, type ComponentDefinition, type ComponentPropertyDefinition } from "./domain/design";
import type {
  DesignEdge,
  DesignNode,
  GcsTargetSettings,
  LabWorkspaceSettings,
  SignalKind,
  SimulationSettings,
  ThreeTransform,
  UavDesign
} from "./domain/design";
import {
  componentCatalog,
  createComponentNode,
  defaultPropertiesForComponent,
  getComponentDefinition,
  getPort,
  productSpecProperties
} from "./domain/componentCatalog";
import { createStarterDesign } from "./domain/starterDesign";
import { productTemplates } from "./domain/productTemplates";
import { componentConnectionMessage, componentHasControllerDataPath, expectedMotorCount, validDesignConnections, validateDesign, type ValidationResult } from "./domain/validators";
import { airframeLabel, airframeOption, airframeOptions, airframesForVehicle, normalizeAirframeValue, rotorCountForFrame, vehicleForAirframe } from "./domain/airframes";
import { createMissionDesign, type NewMissionDraft } from "./domain/missionTemplates";
import { assessEngineeringDomains, summarizeEngineeringAssessments } from "./domain/engineeringDomains";
import {
  DomainReviewPanel,
  DomainStrip,
  LabEvidence,
  LabHeader,
  LabWorkflow,
  type EngineeringDomainId,
  type EngineeringDomainView,
  type WorkflowStage
} from "./components/LabWorkspaceChrome";
import { NewMissionWizard } from "./components/NewMissionWizard";
import { WorkbenchNavigation, workbenchToolLabels, type WorkbenchTab } from "./components/WorkbenchNavigation";
import { WorkspaceFilesPanel } from "./components/WorkspaceFilesPanel";
import { ConnectionsPanel } from "./components/ConnectionsPanel";
import { WorkspaceActions } from "./components/WorkspaceActions";
import { FirmwareLab } from "./components/firmware/FirmwareLab";
import { CompanionComputerPanel } from "./components/CompanionComputerPanel";
import { BatteryDetails } from "./components/BatteryDetails";
import { TelemetryAlertDialog } from "./components/TelemetryAlertDialog";
import { GcsConnectionGuide } from "./components/GcsConnectionGuide";
import { PacketTracePanel } from "./components/trace/PacketTracePanel";
import { normalizeThreeTransform } from "./domain/threePresentation";
import { labSettingsWithDefaults } from "./domain/workspaceMigration";
import { normalizeFlightDynamics, type FlightDynamicsState } from "./lib/three/flightDynamics";
import {
  buildBomCsvFile,
  buildBomHtmlFile,
  buildGazeboWorldFile,
  buildJsonBridgeFile,
  buildMissionFile,
  buildParamFile,
  buildPrearmFile,
  buildSimulatorBundle,
  buildSitlPlan,
  clearLogs,
  compileGazeboPlugins,
  deleteCustomComponent,
  downloadMission,
  explainParamFile,
  getGazeboStatus,
  getLogs,
  getMissionStatus,
  getSetupDiagnostics,
  getTelemetryStatus,
  getSystemStatus,
  launchSitl,
  listCustomComponents,
  locateSimVehicle,
  saveDesign,
  saveCustomComponent,
  sendMavlinkCommand,
  runTerminalCommand,
  startTelemetryListener,
  stopTelemetryListener,
  uploadMission,
  updateSoftware,
  type AppLogEntry,
  type ArtifactResult,
  type CustomComponentTemplate,
  type FirmwareRecord,
  type GazeboCompileResult,
  type GazeboStatus,
  type MissionSyncStatus,
  type MavlinkCommandRequest,
  type ParamExplanation,
  type SetupDiagnostics,
  type SitlPlan,
  type SystemStatus,
  type TerminalResult,
  type TelemetryStatus,
  type TelemetryTraceEvent
} from "./lib/api";

const ThreeLabWorkspace = lazy(() =>
  import("./components/three/ThreeLabWorkspace").then((module) => ({ default: module.ThreeLabWorkspace }))
);

const iconMap = {
  Anchor,
  AlertTriangle,
  Battery,
  Boxes,
  Cable,
  Camera,
  CheckCircle2,
  CircleDot,
  Compass,
  CircuitBoard,
  Cpu,
  Gauge,
  MapPin,
  Radio,
  Radar,
  Rotate3D,
  ScanLine,
  ShieldCheck,
  Siren,
  Wind,
  Wrench,
  Zap,
  Shield: ShieldCheck,
  Frame: Boxes
};

type AppTab = WorkbenchTab;
type ObjectContextMenu =
  | { kind: "node"; nodeId: string; x: number; y: number }
  | { kind: "edge"; edgeId: string; x: number; y: number };
type HoveredConnection = { edgeId: string; x: number; y: number };

const NODE_CARD_WIDTH = 196;
const NODE_CARD_MIN_HEIGHT = 142;
const NODE_PLACEMENT_GAP = 34;
const NODE_PORT_TOP = 96;
const SIGNAL_KINDS: SignalKind[] = ["power", "pwm", "uart", "i2c", "can", "analog", "gpio", "video", "mount", "telemetry"];
const signalColors: Record<SignalKind, string> = {
  power: "#e11d48",
  pwm: "#d97706",
  uart: "#0891b2",
  i2c: "#059669",
  can: "#4f46e5",
  analog: "#7c3aed",
  gpio: "#65a30d",
  video: "#db2777",
  mount: "#64748b",
  telemetry: "#0f766e"
};

const SAQ_FORMAT = "ardupilot-uav-lab.workspace";
const SAQ_VERSION = 1;
const HISTORY_LIMIT = 100;

interface SaqWorkspaceFile {
  format: typeof SAQ_FORMAT;
  version: typeof SAQ_VERSION;
  savedAt: string;
  design: UavDesign;
}

interface WorkspaceSnapshot {
  id: string;
  name: string;
  nodes: DesignNode[];
  edges: DesignEdge[];
  settings: SimulationSettings;
  lab: LabWorkspaceSettings;
}

interface WorkspaceHistoryEntry {
  snapshot: WorkspaceSnapshot;
  serialized: string;
}

type SaveTextResult = "saved" | "downloaded" | "cancelled";
type SitlPlanResult = { plan: SitlPlan } & ({ kind: "preview"; inputKey: string } | { kind: "launch" });
type ImportedMission = { text: string; name: string; itemCount: number; distanceKm: number | null; source?: "file" | "survey" };

type NativeFileWritable = {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
};

type NativeFileHandle = {
  createWritable: () => Promise<NativeFileWritable>;
};

type NativeSaveFilePicker = (options: {
  suggestedName: string;
  types: Array<{
    description: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<NativeFileHandle>;

function signalLabel(signal: SignalKind) {
  return signal.toUpperCase();
}

function safeFileName(value: string) {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "uav-space";
}

function downloadText(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(fileName, blob);
}

function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function downloadArtifact(artifact: ArtifactResult) {
  downloadText(artifact.fileName, artifact.content, artifact.mimeType);
}

function extensionForFileName(fileName: string) {
  const match = fileName.match(/\.[^.]+$/);
  return match?.[0] ?? ".txt";
}

function isSaveCancelled(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function filePickerOptions(fileName: string, mimeType: string, description: string) {
  return {
    suggestedName: fileName,
    types: [
      {
        description,
        accept: {
          [mimeType]: [extensionForFileName(fileName)]
        }
      }
    ]
  };
}

async function saveTextToUserFile(fileName: string, content: string, mimeType: string, description: string): Promise<SaveTextResult> {
  const savePicker = (window as Window & { showSaveFilePicker?: NativeSaveFilePicker }).showSaveFilePicker;

  if (typeof savePicker === "function") {
    try {
      const handle = await savePicker(filePickerOptions(fileName, mimeType, description));
      const writable = await handle.createWritable();
      await writable.write(new Blob([content], { type: mimeType }));
      await writable.close();
      return "saved";
    } catch (error) {
      if (isSaveCancelled(error)) {
        return "cancelled";
      }
      throw error;
    }
  }

  downloadText(fileName, content, mimeType);
  return "downloaded";
}

async function saveGeneratedTextToUserFile(
  fileName: string,
  mimeType: string,
  description: string,
  createContent: () => Promise<string>
): Promise<SaveTextResult> {
  const savePicker = (window as Window & { showSaveFilePicker?: NativeSaveFilePicker }).showSaveFilePicker;

  if (typeof savePicker === "function") {
    try {
      const handle = await savePicker(filePickerOptions(fileName, mimeType, description));
      const content = await createContent();
      const writable = await handle.createWritable();
      await writable.write(new Blob([content], { type: mimeType }));
      await writable.close();
      return "saved";
    } catch (error) {
      if (isSaveCancelled(error)) {
        return "cancelled";
      }
      throw error;
    }
  }

  const content = await createContent();
  downloadText(fileName, content, mimeType);
  return "downloaded";
}

function designFromState(
  name: string,
  nodes: DesignNode[],
  edges: DesignEdge[],
  settings: SimulationSettings,
  lab: LabWorkspaceSettings,
  id?: string
): UavDesign {
  return {
    id,
    name,
    nodes,
    edges,
    settings,
    lab
  };
}

function cleanHistoryNode(node: DesignNode): DesignNode {
  return {
    id: node.id,
    type: "componentNode",
    position: { ...node.position },
    data: {
      componentType: node.data.componentType,
      label: node.data.label,
      properties: { ...node.data.properties },
      firmware: node.data.firmware ? { ...node.data.firmware } : undefined
    },
    presentation3d: node.presentation3d
      ? {
          position: { ...node.presentation3d.position },
          rotation: { ...node.presentation3d.rotation },
          scale: { ...node.presentation3d.scale }
        }
      : undefined,
    selected: false
  };
}

function cleanHistoryEdge(edge: DesignEdge): DesignEdge {
  return {
    ...edge,
    data: edge.data ? { ...edge.data } : undefined,
    selected: false
  };
}

function cloneWorkspaceSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    id: snapshot.id,
    name: snapshot.name,
    nodes: snapshot.nodes.map(cleanHistoryNode),
    edges: snapshot.edges.map(cleanHistoryEdge),
    settings: settingsWithDefaults(snapshot.settings),
    lab: labSettingsWithDefaults(snapshot.lab)
  };
}

function createHistoryEntry(snapshot: WorkspaceSnapshot): WorkspaceHistoryEntry {
  const cleanSnapshot = cloneWorkspaceSnapshot(snapshot);
  return {
    snapshot: cleanSnapshot,
    serialized: JSON.stringify(cleanSnapshot)
  };
}

function FrameLayoutIcon({ frame, size = 24 }: { frame?: string; size?: number }) {
  const normalizedFrame = normalizeAirframeValue(frame);

  if (normalizedFrame === "fixed-wing") {
    return (
      <svg className="frame-layout-icon frame-layout-icon-plane" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <path d="M16 4 L19 14 L29 17 L20 20 L18 28 L16 24 L14 28 L12 20 L3 17 L13 14 Z" />
      </svg>
    );
  }

  if (normalizedFrame === "rover") {
    return (
      <svg className="frame-layout-icon frame-layout-icon-rover" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <rect x="7" y="12" width="18" height="9" rx="3" />
        <circle cx="10" cy="24" r="3" />
        <circle cx="22" cy="24" r="3" />
        <path d="M12 12 L16 8 L21 12" />
      </svg>
    );
  }

  const rotorCount = rotorCountForFrame(normalizedFrame);
  const rotorRadius = rotorCount > 16 ? 1.2 : rotorCount > 8 ? 1.55 : 2.25;
  const showArms = rotorCount <= 12;
  const points = Array.from({ length: Math.max(1, rotorCount) }, (_, index) => {
    const angle = -Math.PI / 2 + (index / Math.max(1, rotorCount)) * Math.PI * 2;
    const radius = rotorCount === 1 ? 0 : 11.5;
    return {
      x: 16 + Math.cos(angle) * radius,
      y: 16 + Math.sin(angle) * radius
    };
  });

  return (
    <svg className="frame-layout-icon frame-layout-icon-rotor" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {showArms
        ? points.map((point, index) => <line className="frame-arm" key={`arm-${index}`} x1="16" y1="16" x2={point.x} y2={point.y} />)
        : null}
      {points.map((point, index) => (
        <circle className="frame-rotor" key={`rotor-${index}`} cx={point.x} cy={point.y} r={rotorRadius} />
      ))}
      <circle className="frame-body" cx="16" cy="16" r="5" />
      <text className="frame-count" x="16" y="18.8">
        {rotorCount}
      </text>
    </svg>
  );
}

function ObjectShape({ componentType, icon: Icon, frameLayout }: { componentType: string; icon: LucideIcon; frameLayout?: string }) {
  if (componentType === "frame") {
    return (
      <div className="object-shape object-shape-frame" aria-hidden="true">
        <FrameLayoutIcon frame={frameLayout} size={38} />
      </div>
    );
  }

  return (
    <div className={`object-shape object-shape-${componentType}`} aria-hidden="true">
      <span className="shape-arm shape-arm-a" />
      <span className="shape-arm shape-arm-b" />
      <span className="shape-plate" />
      <span className="shape-lens" />
      <Icon size={24} />
    </div>
  );
}

function ComponentNode({ data, selected }: NodeProps<DesignNode>) {
  const definition = getComponentDefinition(data.componentType);
  const Icon = iconMap[definition.icon as keyof typeof iconMap] ?? Boxes;
  const frameLayout = data.componentType === "frame" ? String(data.properties.layout ?? "quad-x") : undefined;
  const inputPorts = definition.ports.filter((port) => port.direction === "input");
  const outputPorts = definition.ports.filter((port) => port.direction === "output");
  const editObject = typeof data.onEdit === "function" ? (data.onEdit as () => void) : undefined;
  const portRows = Math.max(inputPorts.length, outputPorts.length, 1);
  const minHeight = Math.max(NODE_CARD_MIN_HEIGHT, NODE_PORT_TOP + portRows * 20 + 18);

  return (
    <div className={`component-node node-shape-${data.componentType} ${selected ? "selected" : ""} ${data.health ?? "ok"}`} data-category={definition.category.toLowerCase()} style={{ minHeight }}>
      <div className="node-header">
        <span className="node-icon">
          {frameLayout ? <FrameLayoutIcon frame={frameLayout} size={17} /> : <Icon size={16} />}
        </span>
        <span className="node-title">{data.label}</span>
        {editObject ? (
          <button
            aria-label="Edit object"
            className="node-action nodrag"
            title="Edit object"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              editObject();
            }}
          >
            <Pencil size={13} />
          </button>
        ) : null}
      </div>
      <div className="node-meta">{definition.category}</div>
      <div className="node-object-shape">
        <ObjectShape componentType={data.componentType} icon={Icon} frameLayout={frameLayout} />
      </div>

      {inputPorts.map((port, index) => (
        <div
          className={`node-port input ${port.kind}`}
          key={port.id}
          style={{ top: NODE_PORT_TOP + index * 20 }}
          title={`${port.label} ${port.kind}`}
        >
          <span>{port.label}</span>
          <Handle className={`flow-handle ${port.kind}`} id={port.id} position={Position.Left} type="target" />
        </div>
      ))}

      {outputPorts.map((port, index) => (
        <div
          className={`node-port output ${port.kind}`}
          key={port.id}
          style={{ top: NODE_PORT_TOP + index * 20 }}
          title={`${port.label} ${port.kind}`}
        >
          <span>{port.label}</span>
          <Handle className={`flow-handle ${port.kind}`} id={port.id} position={Position.Right} type="source" />
        </div>
      ))}
    </div>
  );
}

const nodeTypes = { componentNode: ComponentNode };

function propertyInput(
  property: ComponentPropertyDefinition,
  value: string | number | boolean,
  onChange: (value: string | number | boolean) => void
) {
  if (property.type === "select") {
    return (
      <select value={String(value)} onChange={(event) => onChange(event.target.value)}>
        {property.key === "layout" ? (["ArduCopter", "ArduPlane", "Rover"] as const).map(vehicle => (
          <optgroup key={vehicle} label={vehicle === "ArduCopter" ? "Multirotors & helicopters" : vehicle === "ArduPlane" ? "Fixed wings & VTOL" : "Rovers"}>
            {airframesForVehicle(vehicle).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </optgroup>
        )) : property.options?.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (property.type === "boolean") {
    return (
      <label className="toggle-row">
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        <span>{Boolean(value) ? "Enabled" : "Disabled"}</span>
      </label>
    );
  }

  return (
    <input
      type={property.type === "number" ? "number" : "text"}
      min={property.min}
      max={property.max}
      step={property.type === "number" ? "any" : undefined}
      value={String(value)}
      onChange={(event) => onChange(property.type === "number" ? Number(event.target.value) : event.target.value)}
    />
  );
}

function nodesByType(nodes: DesignNode[], type: string) {
  return nodes.filter((node) => node.data.componentType === type);
}

function firstNodeByType(nodes: DesignNode[], type: string) {
  return nodes.find((node) => node.data.componentType === type);
}

function customComponentSummary(component: CustomComponentTemplate) {
  if (component.summary) {
    return component.summary;
  }

  try {
    return getComponentDefinition(component.baseType).name;
  } catch {
    return component.baseType;
  }
}

function estimatedNodeHeight(componentType: string) {
  const definition = getComponentDefinition(componentType);
  const inputCount = definition.ports.filter((port) => port.direction === "input").length;
  const outputCount = definition.ports.filter((port) => port.direction === "output").length;
  return Math.max(NODE_CARD_MIN_HEIGHT, NODE_PORT_TOP + Math.max(inputCount, outputCount, 1) * 20 + 18);
}

function nodeRect(node: Pick<DesignNode, "position" | "data">) {
  return {
    x: node.position.x,
    y: node.position.y,
    width: NODE_CARD_WIDTH,
    height: estimatedNodeHeight(node.data.componentType)
  };
}

function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  gap: number
) {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

function findOpenNodePosition(nodes: DesignNode[], componentType: string, preferred?: { x: number; y: number }) {
  const existingRects = nodes.map(nodeRect);
  const height = estimatedNodeHeight(componentType);
  const isOpen = (position: { x: number; y: number }) => {
    const candidate = { x: position.x, y: position.y, width: NODE_CARD_WIDTH, height };
    return existingRects.every((existing) => !rectsOverlap(candidate, existing, NODE_PLACEMENT_GAP));
  };

  if (preferred && isOpen(preferred)) {
    return preferred;
  }

  const startX = 80;
  const startY = 40;
  const stepX = NODE_CARD_WIDTH + NODE_PLACEMENT_GAP + 30;
  const stepY = Math.max(estimatedNodeHeight("flight-controller"), height) + NODE_PLACEMENT_GAP + 20;
  const rightMost = existingRects.reduce((max, rect) => Math.max(max, rect.x + rect.width), 900);
  const columns = Math.max(5, Math.ceil((rightMost - startX + stepX) / stepX) + 2);

  for (let row = 0; row < 16; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const position = { x: startX + column * stepX, y: startY + row * stepY };
      if (isOpen(position)) {
        return position;
      }
    }
  }

  const lowest = existingRects.reduce((max, rect) => Math.max(max, rect.y + rect.height), startY);
  return { x: startX, y: lowest + NODE_PLACEMENT_GAP + 20 };
}

function signalForEdge(edge: DesignEdge, nodes: DesignNode[]): SignalKind | undefined {
  if (edge.data?.signal) {
    return edge.data.signal;
  }

  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  if (!source || !target) {
    return undefined;
  }

  const sourcePort = getPort(source.data.componentType, edge.sourceHandle);
  const targetPort = getPort(target.data.componentType, edge.targetHandle);

  if (sourcePort?.kind && sourcePort.kind === targetPort?.kind) {
    return sourcePort.kind;
  }

  return sourcePort?.kind ?? targetPort?.kind;
}

function portText(label?: string | null, fallback = "port") {
  return label?.trim() || fallback;
}

function connectionDetails(edge: DesignEdge, nodes: DesignNode[]) {
  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  const sourcePort = source ? getPort(source.data.componentType, edge.sourceHandle) : undefined;
  const targetPort = target ? getPort(target.data.componentType, edge.targetHandle) : undefined;
  const signal = signalForEdge(edge, nodes);
  const sourceName = source?.data.label ?? edge.source;
  const targetName = target?.data.label ?? edge.target;
  const sourcePortName = portText(sourcePort?.label, edge.sourceHandle ?? "source");
  const targetPortName = portText(targetPort?.label, edge.targetHandle ?? "target");
  const sourceSignal = sourcePort?.kind ?? "unknown";
  const targetSignal = targetPort?.kind ?? "unknown";
  const issues = edge.data?.issues ?? [];

  return {
    signal,
    label: signal ? signalLabel(signal) : "LINK",
    title: `${sourceName} -> ${targetName}`,
    route: `${sourceName} ${sourcePortName} -> ${targetName} ${targetPortName}`,
    sourceName,
    targetName,
    sourcePortName,
    targetPortName,
    sourceDetail: `${sourcePort?.direction ?? "source"} / ${sourceSignal}`,
    targetDetail: `${targetPort?.direction ?? "target"} / ${targetSignal}`,
    summary: signal ? `${signalLabel(signal)} ${sourceSignal === targetSignal ? "signal" : "route"}` : "Connection",
    issues
  };
}

function connectionTooltip(edge: DesignEdge, nodes: DesignNode[]) {
  const details = connectionDetails(edge, nodes);
  return [details.title, details.route, `${details.sourceDetail} -> ${details.targetDetail}`, ...details.issues].join("\n");
}

function checkPortConnection(connection: Connection | DesignEdge, nodes: DesignNode[]) {
  if (!connection.source || !connection.target || !connection.sourceHandle || !connection.targetHandle) {
    return { valid: false, message: "Choose a source output and target input port." };
  }

  if (connection.source === connection.target) {
    return { valid: false, message: "A component cannot connect to itself." };
  }

  const source = nodes.find((node) => node.id === connection.source);
  const target = nodes.find((node) => node.id === connection.target);
  if (!source || !target) {
    return { valid: false, message: "Choose components that still exist in the workspace." };
  }

  const sourcePort = getPort(source.data.componentType, connection.sourceHandle);
  const targetPort = getPort(target.data.componentType, connection.targetHandle);
  if (!sourcePort || !targetPort) {
    return { valid: false, message: "Choose defined source and target ports." };
  }

  if (sourcePort.direction !== "output" || targetPort.direction !== "input") {
    return { valid: false, message: "Connections must run from an output port into an input port." };
  }

  if (sourcePort.kind !== targetPort.kind) {
    return { valid: false, message: `${sourcePort.kind.toUpperCase()} cannot connect to ${targetPort.kind.toUpperCase()}.` };
  }

  const componentMessage = componentConnectionMessage(
    source,
    target,
    connection.sourceHandle,
    connection.targetHandle
  );
  if (componentMessage) {
    return { valid: false, message: componentMessage };
  }

  return { valid: true, message: "Connection valid" };
}

function sameConnection(a: Connection | DesignEdge, b: Connection | DesignEdge) {
  return (
    a.source === b.source &&
    a.target === b.target &&
    (a.sourceHandle ?? null) === (b.sourceHandle ?? null) &&
    (a.targetHandle ?? null) === (b.targetHandle ?? null)
  );
}

function anchoredLayerPosition(point: { clientX?: number; clientY?: number; x?: number; y?: number }, width: number, height: number, offset = 8) {
  const x = point.clientX ?? point.x ?? offset;
  const y = point.clientY ?? point.y ?? offset;
  return {
    x: Math.max(offset, Math.min(x + offset, window.innerWidth - width - offset)),
    y: Math.max(offset, Math.min(y + offset, window.innerHeight - height - offset))
  };
}

function isTextEditingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest("input, textarea, select, [contenteditable='true'], .nokey"));
}

function isCanvasShortcutTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest(".react-flow")) &&
    !target.closest("button, a, input, textarea, select, [role='button'], [role='tab'], [contenteditable='true'], .nokey");
}

function canvasMotionDuration(duration: number) {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
}

function focusWorkbenchInspector() {
  requestAnimationFrame(() => {
    const panel = document.getElementById("workspace-inspector");
    if (!panel || document.querySelector("dialog[open]")) return;
    panel.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 1100px)").matches) panel.scrollIntoView({ block: "start" });
  });
}

function targetDefaults(settings: SimulationSettings): GcsTargetSettings[] {
  return Array.isArray(settings.gcsTargets)
    ? settings.gcsTargets
    : [
        { id: "qgc", name: "QGroundControl", enabled: true, host: settings.gcsHost || "127.0.0.1", port: settings.gcsPort || 14550 },
        { id: "mission-planner", name: "Mission Planner", enabled: true, host: "127.0.0.1", port: 14551 }
      ];
}

function settingsWithDefaults(settings?: Partial<SimulationSettings>): SimulationSettings {
  const merged = { ...defaultSettings, ...(settings ?? {}) } as SimulationSettings;
  const vehicle = vehicleForAirframe(merged.frame);
  const lowAction = vehicle === "Rover" && merged.batteryFailsafeAction === "Land" ? "Hold" : merged.batteryFailsafeAction;
  const criticalAction = vehicle === "Rover" && merged.batteryCriticalAction === "Land" ? "Hold" : merged.batteryCriticalAction;
  return {
    ...merged,
    frame: normalizeAirframeValue(merged.frame),
    vehicle,
    batteryFailsafeAction: lowAction,
    batteryCriticalAction: criticalAction,
    gcsTargets: targetDefaults(merged).map((target) => ({ ...target }))
  };
}

function batteryActionOptions(vehicle: SimulationSettings["vehicle"], critical: boolean) {
  if (vehicle === "Rover") return critical ? ["RTL", "Hold", "SmartRTL", "Terminate"] : ["Warn", "RTL", "Hold", "SmartRTL"];
  if (vehicle === "ArduPlane") return critical ? ["RTL", "Land", "Terminate"] : ["Warn", "RTL", "Land"];
  return critical ? ["Land", "RTL", "SmartRTL", "Terminate"] : ["Warn", "Land", "RTL", "SmartRTL"];
}

function normalizeFirmwareReference(value: unknown): DesignNode["data"]["firmware"] {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const candidate = value as Partial<NonNullable<DesignNode["data"]["firmware"]>>;
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.originalName !== "string" ||
    typeof candidate.sha256 !== "string" ||
    typeof candidate.byteSize !== "number" ||
    typeof candidate.uploadedAt !== "string"
  ) {
    return undefined;
  }
  const allowedStatuses = new Set(["compatible", "review", "incompatible", "unknown"]);
  return {
    id: candidate.id,
    originalName: candidate.originalName,
    sha256: candidate.sha256,
    byteSize: candidate.byteSize,
    uploadedAt: candidate.uploadedAt,
    compatibilityStatus: allowedStatuses.has(candidate.compatibilityStatus ?? "") ? candidate.compatibilityStatus! : "unknown"
  };
}

function normalizeNode(rawNode: unknown): DesignNode | null {
  if (!rawNode || typeof rawNode !== "object") {
    return null;
  }

  const node = rawNode as Partial<DesignNode>;
  const data = node.data as Partial<DesignNode["data"]> | undefined;
  const componentType = typeof data?.componentType === "string" ? data.componentType : "";
  const position = node.position ?? { x: 80, y: 40 };

  try {
    const definition = getComponentDefinition(componentType);
    const properties = {
      ...defaultPropertiesForComponent(componentType),
      ...(data?.properties && typeof data.properties === "object" ? data.properties : {})
    };
    if (componentType === "frame" && typeof properties.layout === "string") {
      properties.layout = normalizeAirframeValue(properties.layout);
    }
    return {
      ...node,
      id: typeof node.id === "string" && node.id ? node.id : `${componentType}-${crypto.randomUUID()}`,
      type: "componentNode",
      position: {
        x: Number(position.x) || 0,
        y: Number(position.y) || 0
      },
      presentation3d: normalizeThreeTransform(node.presentation3d),
      selected: false,
      data: {
        componentType,
        label: typeof data?.label === "string" && data.label ? data.label : definition.name,
        properties,
        firmware: normalizeFirmwareReference(data?.firmware)
      }
    } as DesignNode;
  } catch {
    return null;
  }
}

function normalizeDesignPayload(payload: unknown, fallbackName = "Loaded Space"): UavDesign {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("The selected file is not a valid SAQ workspace.");
  }

  const candidate = payload as { format?: unknown; version?: unknown; design?: unknown };
  let rawDesign: unknown = candidate;
  if ("format" in candidate) {
    if (candidate.format !== SAQ_FORMAT) {
      throw new Error("The selected file uses an unrecognized workspace format.");
    }
    if (candidate.version !== SAQ_VERSION) {
      throw new Error("The selected file uses an unsupported SAQ workspace version.");
    }
    rawDesign = candidate.design;
  }

  if (!rawDesign || typeof rawDesign !== "object" || Array.isArray(rawDesign)) {
    throw new Error("The selected file does not contain a workspace design.");
  }

  const design = rawDesign as Partial<UavDesign>;
  if (!Array.isArray(design.nodes) || !Array.isArray(design.edges)) {
    throw new Error("The workspace design must contain component and connection lists.");
  }
  if (design.settings !== undefined && (!design.settings || typeof design.settings !== "object" || Array.isArray(design.settings))) {
    throw new Error("The workspace design contains invalid settings.");
  }

  const nodes = design.nodes.map(normalizeNode).filter((node): node is DesignNode => Boolean(node));
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = design.edges
    .filter((edge): edge is DesignEdge => Boolean(edge?.source && edge?.target && nodeIds.has(edge.source) && nodeIds.has(edge.target)))
    .map((edge) => ({
      ...edge,
      type: edge.type ?? "smoothstep",
      markerEnd: edge.markerEnd ?? { type: MarkerType.ArrowClosed }
    }));

  return {
    id: typeof design.id === "string" ? design.id : undefined,
    name: typeof design.name === "string" && design.name.trim() ? design.name : fallbackName,
    nodes,
    edges,
    settings: settingsWithDefaults(design.settings as Partial<SimulationSettings> | undefined),
    lab: labSettingsWithDefaults(design.lab),
    updatedAt: typeof design.updatedAt === "string" ? design.updatedAt : undefined
  };
}

function saqWorkspaceFor(design: UavDesign): SaqWorkspaceFile {
  return {
    format: SAQ_FORMAT,
    version: SAQ_VERSION,
    savedAt: new Date().toISOString(),
    design: {
      ...design,
      updatedAt: new Date().toISOString()
    }
  };
}

interface BuildGuideStep {
  componentType: string;
  placement: string;
  optional?: boolean;
  target: (settings: SimulationSettings) => number;
}

interface BuildGuideItem extends BuildGuideStep {
  count: number;
  complete: boolean;
  definition: ComponentDefinition;
  targetCount: number;
}

const singleComponentTarget = () => 1;
const motorDrivenTarget = (settings: SimulationSettings) => Math.max(expectedMotorCount(settings), 0);

const buildGuideSteps: BuildGuideStep[] = [
  { componentType: "frame", placement: "Start at the canvas center, then choose layout and wheelbase.", target: singleComponentTarget },
  { componentType: "flight-controller", placement: "Place near the frame center for short power, sensor, and PWM routes.", target: singleComponentTarget },
  { componentType: "battery", placement: "Place on the left power side before the power module.", target: singleComponentTarget },
  { componentType: "power-module", placement: "Place between battery and flight controller.", target: singleComponentTarget },
  { componentType: "esc", placement: "Place one ESC near each motor arm.", target: motorDrivenTarget },
  { componentType: "motor", placement: "Place motors around the frame in the selected layout order.", target: motorDrivenTarget },
  { componentType: "gps", placement: "Place above or away from power wiring and connect by UART.", target: singleComponentTarget },
  { componentType: "compass", placement: "Place away from high current wiring and connect by I2C.", target: singleComponentTarget },
  { componentType: "airspeed-sensor", placement: "Place in clean airflow for fixed-wing or wind-heavy tests.", optional: true, target: singleComponentTarget },
  { componentType: "optical-flow", placement: "Mount downward with a rangefinder for GPS-denied hover tests.", optional: true, target: singleComponentTarget },
  { componentType: "telemetry-radio", placement: "Place at the right comms side and connect by UART.", target: singleComponentTarget },
  { componentType: "virtual-telemetry", placement: "Place near the communications path and connect MAVLink to the flight controller.", target: singleComponentTarget },
  { componentType: "companion-computer", placement: "Place near the FC for a short MAVLink UART and payload data path.", optional: true, target: singleComponentTarget },
  { componentType: "adsb-remote-id", placement: "Place with comms hardware when traffic awareness or broadcast ID is needed.", optional: true, target: singleComponentTarget },
  { componentType: "rangefinder", placement: "Place on the lower sensor side for altitude or obstacle data.", optional: true, target: singleComponentTarget },
  { componentType: "parachute", placement: "Mount on the frame and connect an AUX/PWM trigger for recovery tests.", optional: true, target: singleComponentTarget },
  { componentType: "buzzer", placement: "Place as a status output for arming and failsafe alerts.", optional: true, target: singleComponentTarget },
  { componentType: "camera", placement: "Place with the payload stack after core flight parts are complete.", optional: true, target: singleComponentTarget },
  { componentType: "gimbal", placement: "Place after camera when a stabilized payload mount is needed.", optional: true, target: singleComponentTarget }
];

function buildGuideFor(nodes: DesignNode[], settings: SimulationSettings) {
  const items: BuildGuideItem[] = buildGuideSteps.map((step) => {
    const targetCount = step.target(settings);
    const count = nodesByType(nodes, step.componentType).length;
    return {
      ...step,
      count,
      complete: targetCount === 0 || count >= targetCount,
      definition: getComponentDefinition(step.componentType),
      targetCount
    };
  });
  const next = items.find((item) => !item.complete && item.targetCount > 0);
  const requiredItems = items.filter((item) => !item.optional && item.targetCount > 0);
  const completedRequired = requiredItems.filter((item) => item.complete).length;

  return {
    completedRequired,
    items,
    next,
    requiredTotal: requiredItems.length,
    start: items[0]
  };
}

function componentLimitFor(componentType: string, settings: SimulationSettings) {
  if (componentType === "esc" || componentType === "motor") {
    return expectedMotorCount(settings);
  }
  if (componentType === "frame") {
    return 1;
  }
  return Number.POSITIVE_INFINITY;
}

interface ComponentLimitStatus {
  allowed: boolean;
  limit: number;
  message?: string;
}

function componentLimitStatus(componentType: string, nodes: DesignNode[], settings: SimulationSettings): ComponentLimitStatus {
  const limit = componentLimitFor(componentType, settings);
  if (!Number.isFinite(limit)) {
    return { allowed: true, limit };
  }

  const count = nodesByType(nodes, componentType).length;
  if (count < limit) {
    return { allowed: true, limit };
  }

  const definition = getComponentDefinition(componentType);
  const frameName = airframeLabel(settings.frame);
  const noun = componentType === "esc" ? "ESC" : definition.name.toLowerCase();
  const plural = componentType === "esc" ? (limit === 1 ? "ESC" : "ESCs") : limit === 1 ? noun : `${noun}s`;
  return {
    allowed: false,
    limit,
    message:
      componentType === "frame"
        ? "Only one airframe can define the vehicle layout."
        : `${frameName} allows no more than ${limit} ${plural}.`
  };
}

function trimPropulsionForAirframe(nodes: DesignNode[], settings: SimulationSettings) {
  const maxPropulsionObjects = Math.max(expectedMotorCount(settings), 0);
  const counts = { esc: 0, motor: 0 };
  const removedIds: string[] = [];
  const nextNodes = nodes.filter((node) => {
    if (node.data.componentType !== "esc" && node.data.componentType !== "motor") {
      return true;
    }

    const type = node.data.componentType;
    counts[type] += 1;
    if (counts[type] <= maxPropulsionObjects) {
      return true;
    }

    removedIds.push(node.id);
    return false;
  });

  return { nodes: nextNodes, removedIds };
}

function propulsionTrimMessage(removedNodes: DesignNode[], frame: string) {
  const motors = removedNodes.filter((node) => node.data.componentType === "motor").length;
  const escs = removedNodes.filter((node) => node.data.componentType === "esc").length;
  const parts = [
    motors > 0 ? `${motors} motor${motors === 1 ? "" : "s"}` : "",
    escs > 0 ? `${escs} ESC${escs === 1 ? "" : "s"}` : ""
  ].filter(Boolean);

  return parts.length > 0 ? `${airframeLabel(frame)} selected; removed extra ${parts.join(" and ")}.` : `${airframeLabel(frame)} selected`;
}

interface BomRow {
  id: string;
  componentType: string;
  label: string;
  manufacturer: string;
  model: string;
  partNumber: string;
  massG: number;
  unitCostUsd: number;
  notes: string;
}

function bomRowsFor(nodes: DesignNode[]): BomRow[] {
  return nodes.map((node) => {
    const mass = estimateMass(node);
    const properties = node.data.properties;
    return {
      id: node.id,
      componentType: node.data.componentType,
      label: node.data.label,
      manufacturer: String(properties.specManufacturer ?? ""),
      model: String(properties.specModel || properties.model || properties.board || ""),
      partNumber: String(properties.specPartNumber ?? ""),
      massG: Math.round(mass.massG * 10) / 10,
      unitCostUsd: Math.round(finiteNumber(properties.specUnitCostUsd, 0) * 100) / 100,
      notes: String(properties.specNotes ?? "")
    };
  });
}

interface ScenarioCheck {
  label: string;
  status: "pass" | "check" | "skip";
  detail: string;
}

interface ScenarioRunResult {
  scenario: SimulationSettings["testScenario"];
  passed: boolean;
  checks: ScenarioCheck[];
}

function scenarioRunFor(
  nodes: DesignNode[],
  edges: DesignEdge[],
  settings: SimulationSettings,
  estimate: PerformanceEstimate,
  validation: ValidationResult
): ScenarioRunResult {
  const scenario = settings.testScenario;
  const blockingIssues = validation.issues.filter((issue) => issue.severity === "error");
  const checks: ScenarioCheck[] = [{
    label: "Design validation",
    status: blockingIssues.length ? "check" : "pass",
    detail: blockingIssues.length
      ? `${blockingIssues.length} blocking issue${blockingIssues.length === 1 ? "" : "s"}. ${blockingIssues.slice(0, 2).map((issue) => issue.title).join(". ")}.`
      : "No blocking design errors."
  }];

  const hasMotor = nodes.some((node) => node.data.componentType === "motor");
  let propulsionIssue = "";
  if (!hasMotor) {
    propulsionIssue = "Add a propulsion motor to the design.";
  } else if (settings.vehicle !== "Rover") {
    if (!(estimate.thrustToWeight > 0 && Number.isFinite(estimate.thrustToWeight))) {
      propulsionIssue = "Check the vehicle mass and motor thrust inputs.";
    } else if (settings.vehicle === "ArduCopter" && estimate.thrustToWeight <= 1) {
      propulsionIssue = "Estimated thrust does not exceed vehicle weight.";
    }
  }

  const distance = finiteNumber(settings.missionDistanceKm, -1);
  const rangeAvailable = estimate.rangeKm > 0 && Number.isFinite(estimate.rangeKm) && Number.isFinite(estimate.missionReservePercent);
  const reserveTarget = 20;
  if (distance < 0 || distance > 1000) {
    checks.push({ label: "Mission reserve", status: "check", detail: "Enter a mission distance between 0 and 1,000 km." });
  } else if (distance === 0) {
    checks.push({
      label: "Mission reserve",
      status: scenario === "payload-endurance" ? "check" : "skip",
      detail: scenario === "payload-endurance" ? "Enter a positive mission distance for the endurance estimate." : "No mission distance configured."
    });
  } else if (propulsionIssue || !rangeAvailable) {
    checks.push({ label: "Mission reserve", status: "check", detail: `Range is unavailable. ${propulsionIssue || "Check battery, propulsion and reserve inputs."}` });
  } else {
    checks.push({
      label: "Mission reserve",
      status: estimate.missionReservePercent >= reserveTarget ? "pass" : "check",
      detail: `${distance} km planned of ${estimate.rangeKm.toFixed(2)} km estimated to the low-battery threshold. ${estimate.missionReservePercent.toFixed(1)}% remaining against a ${reserveTarget}% target.`
    });
  }

  const wind = finiteNumber(settings.windSpeedMps, -1);
  const gust = finiteNumber(settings.windGustMps, -1);
  if (wind < 0 || wind > 60 || gust < 0 || gust > 80) {
    checks.push({ label: "Wind envelope", status: "check", detail: "Enter steady wind between 0 and 60 m/s and gust between 0 and 80 m/s." });
  } else if (scenario === "wind-gust" && settings.vehicle === "Rover") {
    checks.push({ label: "Wind envelope", status: "check", detail: "The offline wind estimate applies to airborne vehicles." });
  } else if (scenario === "wind-gust" && gust === 0) {
    checks.push({ label: "Wind envelope", status: "check", detail: "Enter a positive gust speed to assess this scenario." });
  } else if (gust > 0 && gust < wind) {
    checks.push({ label: "Wind envelope", status: "check", detail: `Gust speed (${gust} m/s) must reach or exceed steady wind (${wind} m/s).` });
  } else if (settings.vehicle !== "Rover" && Math.max(wind, gust) > 0) {
    if (propulsionIssue || !(estimate.maxSpeedMps > 0 && Number.isFinite(estimate.maxSpeedMps))) {
      checks.push({ label: "Wind envelope", status: "check", detail: `Speed is unavailable. ${propulsionIssue || "Check the mass and propulsion inputs."}` });
    } else {
      const limit = estimate.maxSpeedMps * 0.75;
      checks.push({
        label: "Wind envelope",
        status: Math.max(wind, gust) <= limit ? "pass" : "check",
        detail: `${wind} m/s steady wind and ${gust} m/s gust. The screening limit is ${limit.toFixed(1)} m/s (75% of estimated vehicle speed).`
      });
    }
  }

  if (scenario === "low-battery") {
    const thresholdIssue = validation.issues.find((issue) => issue.id === "battery-failsafe-threshold-order");
    const actionIssue = validation.issues.find((issue) => ["battery-low-action-unsupported", "battery-critical-action-unsupported", "battery-failsafe-warn-only"].includes(issue.id));
    checks.push({
      label: "Battery thresholds",
      status: thresholdIssue || estimate.batteryEnergyWh <= 0 ? "check" : "pass",
      detail: thresholdIssue?.message ?? (estimate.batteryEnergyWh <= 0
        ? "Add a battery with usable energy data."
        : `${settings.batteryLowPercent}% low (${estimate.lowBatteryReserveWh.toFixed(1)} Wh) and ${settings.batteryCriticalPercent}% critical (${estimate.criticalBatteryReserveWh.toFixed(1)} Wh).`)
    }, {
      label: "Battery responses",
      status: actionIssue ? "check" : "pass",
      detail: actionIssue?.id === "battery-failsafe-warn-only"
        ? "Choose an automatic response for the low reserve threshold to exercise both configured responses."
        : actionIssue?.message ?? `Low: ${settings.batteryFailsafeAction}. Critical: ${settings.batteryCriticalAction}.`
    });
  }

  if (scenario === "gps-denied" || scenario === "sensor-failure") {
    const sensorTypes = scenario === "gps-denied"
      ? ["optical-flow", "rangefinder"]
      : ["gps", "compass", "rangefinder", "airspeed-sensor"];
    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    const connections = validDesignConnections(nodes, edges);
    const linkedSensors = nodes.filter((node) => sensorTypes.includes(node.data.componentType) && componentHasControllerDataPath(node, connections, nodesById));
    if (scenario === "gps-denied") {
      const hasFlow = linkedSensors.some((node) => node.data.componentType === "optical-flow");
      const hasRange = linkedSensors.some((node) => node.data.componentType === "rangefinder");
      checks.push({
        label: "Local-position sensors",
        status: hasFlow && hasRange ? "pass" : "check",
        detail: `Optical flow ${hasFlow ? "linked" : "needs a controller data link"}. Rangefinder ${hasRange ? "linked" : "needs a controller data link"}.`
      });
    } else {
      const hasFailureTarget = linkedSensors.some((node) => node.data.componentType !== "airspeed-sensor");
      checks.push({
        label: "Sensor failure coverage",
        status: linkedSensors.length >= 2 && hasFailureTarget ? "pass" : "check",
        detail: `${linkedSensors.length} navigation or environment sensors linked to a controller. This check requires at least two, including a GPS, compass or rangefinder.`
      });
    }
  }

  if (scenario === "payload-endurance") {
    const payloadTypes = new Set(["camera", "gimbal", "companion-computer"]);
    const payload = estimate.massItems.filter((item) => payloadTypes.has(item.componentType));
    const payloadMassG = payload.reduce((sum, item) => sum + item.massG, 0);
    checks.push({
      label: "Payload inputs",
      status: payloadMassG > 0 ? "pass" : "check",
      detail: payloadMassG > 0
        ? `${payloadMassG.toFixed(0)} g of installed payload mass. The energy estimate includes companion-computer draw.`
        : "Add a camera, gimbal or companion computer with positive mass to assess a loaded design."
    });
  }

  return {
    scenario,
    passed: checks.every((check) => check.status !== "check"),
    checks
  };
}

interface MassEstimate {
  nodeId: string;
  label: string;
  componentType: string;
  massG: number;
  source: "spec" | "property" | "estimated";
}

interface BatteryEstimate {
  label: string;
  cells: number;
  parallelCells: number;
  chemistry: string;
  capacityAh: number;
  nominalVoltage: number;
  fullVoltage: number;
  energyWh: number;
  usableWh: number;
  maxCurrentA: number;
  burstCurrentA: number;
  massG: number;
  massSource: "spec" | "estimated";
}

interface PerformanceEstimate {
  totalMassG: number;
  batteryEnergyWh: number;
  usableEnergyWh: number;
  totalThrustG: number;
  thrustToWeight: number;
  hoverThrottle: number;
  hoverPowerW: number;
  cruisePowerW: number;
  hoverEnduranceMin: number;
  missionEnduranceMin: number;
  rangeKm: number;
  maxSpeedMps: number;
  payloadMarginG: number;
  missionDistanceKm: number;
  missionReservePercent: number;
  windPenaltyPercent: number;
  lowBatteryReserveWh: number;
  criticalBatteryReserveWh: number;
  performanceScore: number;
  confidence: "High" | "Medium" | "Low";
  warnings: string[];
  assumptions: string[];
  massItems: MassEstimate[];
  batteries: BatteryEstimate[];
  selectedImpact?: {
    title: string;
    points: string[];
  };
}

const estimatedMassByType: Record<string, number> = {
  "adsb-remote-id": 35,
  "airspeed-sensor": 18,
  buzzer: 10,
  "companion-computer": 95,
  "flight-controller": 42,
  battery: 520,
  camera: 45,
  compass: 12,
  esc: 35,
  frame: 1350,
  gimbal: 180,
  gps: 28,
  motor: 68,
  "optical-flow": 24,
  parachute: 180,
  "power-module": 26,
  rangefinder: 18,
  "telemetry-radio": 22,
  "virtual-telemetry": 8
};

function finiteNumber(value: unknown, fallback = 0) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function propertyNumber(node: DesignNode, key: string, fallback = 0) {
  return finiteNumber(node.data.properties[key], fallback);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function estimateMass(node: DesignNode): MassEstimate {
  const specMass = propertyNumber(node, "specMassG", 0);
  if (specMass > 0) {
    return {
      nodeId: node.id,
      label: node.data.label,
      componentType: node.data.componentType,
      massG: specMass,
      source: "spec"
    };
  }

  if (node.data.componentType === "frame") {
    return {
      nodeId: node.id,
      label: node.data.label,
      componentType: node.data.componentType,
      massG: propertyNumber(node, "massKg", 1.35) * 1000,
      source: "property"
    };
  }

  if (node.data.componentType === "battery") {
    const metrics = batteryMetrics(node.data.properties);
    return {
      nodeId: node.id,
      label: node.data.label,
      componentType: node.data.componentType,
      massG: metrics.massG,
      source: metrics.massSource
    };
  }

  if (node.data.componentType === "camera") {
    return {
      nodeId: node.id,
      label: node.data.label,
      componentType: node.data.componentType,
      massG: propertyNumber(node, "massG", estimatedMassByType.camera),
      source: "property"
    };
  }

  return {
    nodeId: node.id,
    label: node.data.label,
    componentType: node.data.componentType,
    massG: estimatedMassByType[node.data.componentType] ?? 30,
    source: "estimated"
  };
}

function estimateBattery(node: DesignNode): BatteryEstimate {
  const metrics = batteryMetrics(node.data.properties);

  return {
    label: node.data.label,
    cells: metrics.seriesCells,
    parallelCells: metrics.parallelCells,
    chemistry: metrics.chemistry,
    capacityAh: metrics.capacityAh,
    nominalVoltage: metrics.nominalVoltageV,
    fullVoltage: metrics.fullVoltageV,
    energyWh: metrics.energyWh,
    usableWh: metrics.energyWh * 0.8,
    maxCurrentA: metrics.continuousCurrentA,
    burstCurrentA: metrics.burstCurrentA,
    massG: metrics.massG,
    massSource: metrics.massSource
  };
}

function estimateMotorMaxPower(node: DesignNode) {
  const thrustG = propertyNumber(node, "thrustGrams", 900);
  const kv = propertyNumber(node, "kv", 900);
  return Math.max(80, thrustG * (0.12 + clamp(kv, 400, 2400) / 20000));
}

function formatMetric(value: number, digits = 1, allowZero = false) {
  if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) {
    return "--";
  }
  return value.toFixed(digits);
}

function scenarioLabel(scenario: SimulationSettings["testScenario"]) {
  const labels: Record<SimulationSettings["testScenario"], string> = {
    "gps-denied": "GPS Denied",
    "low-battery": "Low Battery",
    nominal: "Nominal",
    "payload-endurance": "Payload Endurance",
    "sensor-failure": "Sensor Failure",
    "wind-gust": "Wind Gust"
  };
  return labels[scenario];
}

function scenarioHint(settings: SimulationSettings) {
  if (settings.testScenario === "wind-gust") {
    return "Compares steady wind and gust inputs with the estimated speed of an airborne vehicle.";
  }
  if (settings.testScenario === "low-battery") {
    return "Checks the configured battery reserve thresholds and responses.";
  }
  if (settings.testScenario === "gps-denied") {
    return "Checks for controller data links from optical flow and a rangefinder.";
  }
  if (settings.testScenario === "payload-endurance") {
    return "Checks estimated mission reserve for the design with its installed payload.";
  }
  if (settings.testScenario === "sensor-failure") {
    return "Checks connected sensor coverage before a simulator failure rehearsal.";
  }
  return "Checks the design and any configured mission reserve and wind inputs.";
}

function analyzePerformance(nodes: DesignNode[], settings: SimulationSettings, selectedNode?: DesignNode): PerformanceEstimate {
  const massItems = nodes.map(estimateMass);
  const totalMassG = massItems.reduce((sum, item) => sum + item.massG, 0);
  const batteries = nodesByType(nodes, "battery").map(estimateBattery);
  const batteryEnergyWh = batteries.reduce((sum, battery) => sum + battery.energyWh, 0);
  const lowBatteryPercent = clamp(finiteNumber(settings.batteryLowPercent, 20), 0, 100);
  const criticalBatteryPercent = clamp(finiteNumber(settings.batteryCriticalPercent, 10), 0, 100);
  const lowBatteryReserveWh = batteryEnergyWh * (lowBatteryPercent / 100);
  const criticalBatteryReserveWh = batteryEnergyWh * (criticalBatteryPercent / 100);
  const usableEnergyWh = batteryEnergyWh > 0 ? Math.max(0, batteryEnergyWh - lowBatteryReserveWh) : 0;
  const motors = nodesByType(nodes, "motor");
  const escs = nodesByType(nodes, "esc");
  const companionPowerW = nodesByType(nodes, "companion-computer").reduce((sum, node) => sum + propertyNumber(node, "powerWatts", 8), 0);
  const motorThrustG = (items: DesignNode[]) => items.reduce((sum, motor) => sum + propertyNumber(motor, "thrustGrams", 900), 0);
  const motorPowerW = (items: DesignNode[]) => items.reduce((sum, motor) => sum + estimateMotorMaxPower(motor), 0);
  // Only multirotors and QuadPlane lift motors hover. A fixed-wing cruise motor
  // normally has thrust below aircraft weight, so hover metrics do not apply to it.
  const quadPlane = settings.vehicle === "ArduPlane" && normalizeAirframeValue(settings.frame) === "quadplane";
  const liftMotors = settings.vehicle === "ArduCopter" ? motors
    : quadPlane ? motors.filter((motor) => motor.data.properties.propulsionRole !== "Cruise") : [];
  const cruiseMotors = settings.vehicle === "ArduPlane" ? motors.filter((motor) => !liftMotors.includes(motor)) : motors;
  const totalThrustG = motorThrustG(motors);
  const liftThrustG = motorThrustG(liftMotors);
  const cruiseThrustG = motorThrustG(cruiseMotors);
  const totalMaxMotorPowerW = motorPowerW(motors);
  const liftMaxMotorPowerW = motorPowerW(liftMotors);
  const cruiseMaxMotorPowerW = cruiseMotors.length > 0 ? motorPowerW(cruiseMotors) : totalMaxMotorPowerW;
  const totalMassKg = totalMassG / 1000;
  const thrustToWeight = totalMassG > 0 ? totalThrustG / totalMassG : 0;
  const liftThrustToWeight = totalMassG > 0 ? liftThrustG / totalMassG : 0;
  const cruiseThrustToWeight = totalMassG > 0 ? cruiseThrustG / totalMassG : 0;
  const hoverThrottle = liftThrustG > 0 ? clamp(totalMassG / liftThrustG, 0, 1.4) : 0;
  const windSpeedMps = clamp(finiteNumber(settings.windSpeedMps, 0), 0, 60);
  const windGustMps = clamp(finiteNumber(settings.windGustMps, 0), 0, 80);
  const windPowerMultiplier =
    settings.vehicle === "Rover" ? 1 : 1 + clamp(windSpeedMps / 24, 0, 0.34) + clamp(Math.max(windGustMps - windSpeedMps, 0) / 26, 0, 0.26);
  const baseHoverPowerW =
    liftMotors.length > 0 && liftMaxMotorPowerW > 0
      ? liftMaxMotorPowerW *
          Math.pow(clamp(hoverThrottle, 0.22, 1.15), 1.5) *
          1.12 *
          (1 + clamp((windSpeedMps + windGustMps) / 70, 0, 0.22))
      : 0;
  const hoverPowerW = baseHoverPowerW > 0 ? baseHoverPowerW + companionPowerW : 0;

  const cruisePowerW =
    settings.vehicle === "ArduPlane"
      ? Math.max(80, totalMassKg * 65, cruiseMaxMotorPowerW * 0.28) * windPowerMultiplier + companionPowerW
      : settings.vehicle === "Rover"
        ? Math.max(24, totalMassKg * 16) + companionPowerW
        : baseHoverPowerW * 0.88 + companionPowerW;
  const hoverEnduranceMin = usableEnergyWh > 0 && hoverPowerW > 0 ? (usableEnergyWh / hoverPowerW) * 60 : 0;
  const missionEnduranceMin = usableEnergyWh > 0 && cruisePowerW > 0 ? (usableEnergyWh / cruisePowerW) * 60 : 0;
  const maxSpeedMps =
    settings.vehicle === "ArduPlane"
      ? clamp(16 + Math.max(cruiseThrustToWeight - 0.35, 0) * 14, 12, 34)
      : settings.vehicle === "Rover"
        ? clamp(3.5 + Math.max(thrustToWeight, 0) * 0.6, 2, 8)
        : clamp(8 + Math.max(thrustToWeight - 1, 0) * 7, 5, 22);
  const rangeKm = missionEnduranceMin > 0 ? (missionEnduranceMin / 60) * maxSpeedMps * 3.6 : 0;
  const payloadMarginG =
    quadPlane
      ? Math.max(0, liftThrustG / 2 - totalMassG)
      : settings.vehicle === "ArduPlane"
        ? Math.max(0, cruiseThrustG * 0.75 - totalMassG)
        : settings.vehicle === "Rover"
          ? Math.max(0, totalMassG * 0.35)
          : Math.max(0, totalThrustG / 2 - totalMassG);
  const missionDistanceKm = Math.max(0, finiteNumber(settings.missionDistanceKm, 0));
  const missionReservePercent = rangeKm > 0 ? ((rangeKm - missionDistanceKm) / rangeKm) * 100 : 0;
  const batteryContinuousCurrentA = batteries.reduce((sum, battery) => sum + battery.maxCurrentA, 0);
  const escContinuousCurrentA = escs.reduce((sum, esc) => sum + propertyNumber(esc, "maxAmps", 30), 0);
  const totalCapacityAh = batteries.reduce((sum, battery) => sum + battery.capacityAh, 0);
  const averageVoltage = totalCapacityAh > 0 ? batteryEnergyWh / totalCapacityAh : 0;
  const estimatedPeakCurrentA = averageVoltage > 0 ? totalMaxMotorPowerW / averageVoltage : 0;

  const warnings: string[] = [];
  if (nodes.length === 0) {
    warnings.push("Add components before estimating vehicle performance.");
  }
  if (batteries.length === 0) {
    warnings.push("Battery energy is missing, so endurance and range cannot be estimated.");
  }
  if (settings.vehicle !== "Rover" && motors.length === 0) {
    warnings.push("Motor thrust is missing, so propulsion margin cannot be estimated.");
  }
  if (settings.vehicle === "ArduCopter" && thrustToWeight > 0 && thrustToWeight < 1.35) {
    warnings.push("Thrust-to-weight is low for reliable takeoff and control authority.");
  }
  if (quadPlane && liftThrustToWeight > 0 && liftThrustToWeight < 1.35) {
    warnings.push("VTOL lift thrust-to-weight is low for reliable hover, transition, and control authority.");
  }
  if (settings.vehicle === "ArduPlane" && cruiseThrustToWeight > 0 && cruiseThrustToWeight < 0.3) {
    warnings.push("Cruise thrust-to-weight is low for a reliable takeoff and climb.");
  }
  if (liftMotors.length > 0 && hoverThrottle > 0.75) {
    warnings.push("Estimated hover throttle is high; endurance and control margin will be limited.");
  }
  if (escs.length < motors.length) {
    warnings.push("There are fewer ESCs than motors, so propulsion hardware is incomplete.");
  }
  if (batteryContinuousCurrentA > 0 && estimatedPeakCurrentA > batteryContinuousCurrentA) {
    warnings.push("Estimated peak propulsion current exceeds the battery pack or connector current limit.");
  }
  if (escContinuousCurrentA > 0 && estimatedPeakCurrentA > escContinuousCurrentA) {
    warnings.push("Estimated peak propulsion current exceeds combined ESC current rating.");
  }
  if (windGustMps > 0 && maxSpeedMps > 0 && windGustMps > maxSpeedMps * 0.65 && settings.vehicle !== "Rover") {
    warnings.push("Configured gust speed is high relative to estimated vehicle speed.");
  }
  if (missionDistanceKm > 0 && rangeKm > 0 && missionReservePercent < 25) {
    warnings.push("Planned mission distance leaves less than 25% estimated range reserve.");
  }
  if (settings.batteryCriticalPercent >= settings.batteryLowPercent) {
    warnings.push("Critical battery reserve must be lower than low battery reserve.");
  }
  if (settings.testScenario === "gps-denied" && nodesByType(nodes, "optical-flow").length === 0) {
    warnings.push("GPS-denied scenario needs optical flow or another local-position source.");
  }

  const defaultMassCount = massItems.filter((item) => item.source === "estimated").length;
  const assumptions = [
    `Usable battery energy ends at the configured ${lowBatteryPercent}% low-battery reserve.`,
    "Battery capacity is the published total pack capacity; parallel-cell configuration is descriptive and is not multiplied again.",
    "C-ratings are advertised pack limits; connector, wiring, thermal, and propulsion limits may reduce usable current.",
    "Product spec Unit mass overrides catalog and property mass estimates.",
    settings.vehicle === "ArduPlane"
      ? "Plane cruise power is estimated from mass and installed motor power."
      : settings.vehicle === "Rover"
        ? "Rover range is estimated from mass, battery energy, and a low-speed drive model."
        : "Multirotor endurance uses hover power; range uses an efficient forward-flight power estimate.",
    windSpeedMps > 0 || windGustMps > 0
      ? `Wind model applies a ${Math.round((windPowerMultiplier - 1) * 100)}% cruise power penalty.`
      : "Wind model is neutral until wind speed or gust is configured.",
    `Scenario: ${scenarioLabel(settings.testScenario)}.`,
    defaultMassCount > 0
      ? `${defaultMassCount} component mass value${defaultMassCount === 1 ? "" : "s"} used catalog estimates.`
      : "All component masses came from specs or component properties."
  ];

  const confidence =
    warnings.length === 0 && defaultMassCount <= Math.max(1, Math.round(nodes.length * 0.25))
      ? "High"
      : warnings.length <= 2 && defaultMassCount <= Math.max(2, Math.round(nodes.length * 0.5))
        ? "Medium"
        : "Low";
  const performanceScore = clamp(
    Math.round(
        (settings.vehicle === "Rover"
          ? clamp(motors.filter(motor => propertyNumber(motor, "driveTorqueNm", 0) > 0).length / Math.max(expectedMotorCount(settings), 1), 0, 1) * 34
          : settings.vehicle === "ArduPlane"
            // A fixed-wing aircraft is well powered near 0.8:1; QuadPlane must also hover on its lift motors.
            ? Math.min(clamp(cruiseThrustToWeight / 0.8, 0, 1), quadPlane ? clamp(liftThrustToWeight / 2.4, 0, 1) : 1) * 34
            : thrustToWeight ? clamp(thrustToWeight / 2.4, 0, 1) * 34 : 0) +
        (missionEnduranceMin ? clamp(missionEnduranceMin / 28, 0, 1) * 28 : 0) +
        (rangeKm ? clamp(rangeKm / 10, 0, 1) * 16 : 0) +
        (missionDistanceKm > 0 ? clamp((missionReservePercent + 15) / 85, 0, 1) * 8 : 4) +
        (payloadMarginG ? clamp(payloadMarginG / Math.max(totalMassG * 0.25, 1), 0, 1) * 14 : 0)
    ),
    0,
    100
  );

  const selectedMass = selectedNode ? massItems.find((item) => item.nodeId === selectedNode.id) : undefined;
  const selectedImpact = selectedNode
    ? {
        title: `${selectedNode.data.label} impact`,
        points: [
          selectedMass
            ? `${formatMetric(selectedMass.massG, 0)} g from ${selectedMass.source === "estimated" ? "Component mass estimate" : selectedMass.source}`
            : "Mass contribution unavailable",
          selectedNode.data.componentType === "battery"
            ? `${formatMetric(estimateBattery(selectedNode).energyWh * (1 - lowBatteryPercent / 100), 1)} Wh before low-battery reserve`
            : selectedNode.data.componentType === "motor"
              ? settings.vehicle === "Rover"
                ? `${formatMetric(propertyNumber(selectedNode, "driveTorqueNm", 0), 2)} Nm rated drive torque`
                : `${formatMetric(propertyNumber(selectedNode, "thrustGrams", 900), 0)} g max thrust per motor`
              : selectedNode.data.componentType === "companion-computer"
                ? `${formatMetric(propertyNumber(selectedNode, "powerWatts", 8), 1)} W avionics load`
                : selectedNode.data.componentType === "airspeed-sensor"
                  ? "Improves fixed-wing and wind-test confidence"
                  : selectedNode.data.componentType === "optical-flow"
                    ? "Supports GPS-denied local-position scenarios"
                    : selectedNode.data.componentType === "parachute"
                      ? "Adds recovery hardware for failsafe test coverage"
              : `${formatMetric(((selectedMass?.massG ?? 0) / Math.max(totalMassG, 1)) * 100, 1)}% of estimated takeoff mass`,
          selectedNode.data.componentType === "frame"
            ? `Layout input: ${airframeLabel(String(selectedNode.data.properties.layout ?? settings.frame))}`
            : `Spec model: ${String(selectedNode.data.properties.specModel || selectedNode.data.properties.model || "not set")}`
        ]
      }
    : undefined;

  return {
    totalMassG,
    batteryEnergyWh,
    usableEnergyWh,
    totalThrustG,
    thrustToWeight,
    hoverThrottle,
    hoverPowerW,
    cruisePowerW,
    hoverEnduranceMin,
    missionEnduranceMin,
    rangeKm,
    maxSpeedMps,
    payloadMarginG,
    missionDistanceKm,
    missionReservePercent,
    windPenaltyPercent: (windPowerMultiplier - 1) * 100,
    lowBatteryReserveWh,
    criticalBatteryReserveWh,
    performanceScore,
    confidence,
    warnings,
    assumptions,
    massItems,
    batteries,
    selectedImpact
  };
}

function motorSlotStyle(index: number, total: number) {
  const angle = -Math.PI / 2 + (index / Math.max(total, 1)) * Math.PI * 2;
  const radiusX = 41;
  const radiusY = 34;
  return {
    left: `${50 + Math.cos(angle) * radiusX}%`,
    top: `${50 + Math.sin(angle) * radiusY}%`
  };
}

function SimulationPreview({
  nodes,
  settings,
  score
}: {
  nodes: DesignNode[];
  settings: SimulationSettings;
  score: number;
}) {
  const motors = nodesByType(nodes, "motor");
  const escs = nodesByType(nodes, "esc");
  const frame = firstNodeByType(nodes, "frame");
  const battery = firstNodeByType(nodes, "battery");
  const gps = firstNodeByType(nodes, "gps");
  const compass = firstNodeByType(nodes, "compass");
  const rangefinder = firstNodeByType(nodes, "rangefinder");
  const airspeed = firstNodeByType(nodes, "airspeed-sensor");
  const opticalFlow = firstNodeByType(nodes, "optical-flow");
  const telemetry = firstNodeByType(nodes, "telemetry-radio") ?? firstNodeByType(nodes, "virtual-telemetry");
  const companion = firstNodeByType(nodes, "companion-computer");
  const adsb = firstNodeByType(nodes, "adsb-remote-id");
  const parachute = firstNodeByType(nodes, "parachute");
  const buzzer = firstNodeByType(nodes, "buzzer");
  const camera = firstNodeByType(nodes, "camera");
  const gimbal = firstNodeByType(nodes, "gimbal");
  const expectedMotors = expectedMotorCount(settings);
  const slotCount = settings.vehicle === "Rover" ? Math.max(motors.length, 4) : Math.max(motors.length, expectedMotors, 1);
  const frameLayout = airframeLabel(String(frame?.data.properties.layout ?? settings.frame));
  const batteryCells = battery?.data.properties.cells;
  const payloads = [camera, gimbal].filter(Boolean);
  const windLabel =
    settings.windSpeedMps > 0 || settings.windGustMps > 0 ? `${settings.windSpeedMps}/${settings.windGustMps} m/s` : "Calm";

  return (
    <section className="sim-preview">
      <div className="sim-preview-title">
        <span>Vehicle Preview</span>
        <strong>{scenarioLabel(settings.testScenario)}</strong>
      </div>

      <div className={`vehicle-visual ${settings.vehicle.toLowerCase()}`}>
        <div className={`wind-visual ${settings.windSpeedMps > 0 || settings.windGustMps > 0 ? "active" : ""}`} title="Wind / gust">
          <Wind size={14} />
          <span>{windLabel}</span>
        </div>
        {settings.vehicle === "ArduCopter" ? <>
        <div className="vehicle-axis horizontal" />
        <div className="vehicle-axis vertical" />
        <div className="vehicle-axis diagonal-a" />
        <div className="vehicle-axis diagonal-b" />

        {Array.from({ length: slotCount }).map((_, index) => {
          const motor = motors[index];
          return (
            <span
              className={`motor-visual ${motor ? "active" : "missing"}`}
              key={`motor-slot-${index}`}
              style={motorSlotStyle(index, slotCount)}
              title={motor?.data.label ?? `Motor ${index + 1} missing`}
            >
              {index + 1}
            </span>
          );
        })}
        </> : <AirframeSilhouette frame={settings.frame} />}

        <div className="fc-visual" title="Flight controller">
          <Cpu size={15} />
          <span>FC</span>
        </div>

        {battery ? (
          <div className="battery-visual" title={battery.data.label}>
            <Battery size={16} />
            <span>{batteryCells ? `${batteryCells}S` : "BAT"}</span>
          </div>
        ) : null}

        {gps ? <span className="sensor-visual gps">GPS</span> : null}
        {compass ? <span className="sensor-visual compass">MAG</span> : null}
        {rangefinder ? <span className="sensor-visual rangefinder">RNG</span> : null}
        {airspeed ? <span className="sensor-visual airspeed">AS</span> : null}
        {opticalFlow ? <span className="sensor-visual optical-flow">FLOW</span> : null}
        {telemetry ? <span className="sensor-visual telemetry">TEL</span> : null}
        {companion ? <span className="sensor-visual companion">CPU</span> : null}
        {adsb ? <span className="sensor-visual adsb">ID</span> : null}
        {parachute ? <span className="safety-visual parachute">CHUTE</span> : null}
        {buzzer ? <span className="safety-visual buzzer">ALERT</span> : null}
        {payloads.length > 0 ? <span className="payload-visual">PAY</span> : null}
      </div>

      <div className="sim-metrics">
        <div>
          <strong>{frameLayout}</strong>
          <span>Frame</span>
        </div>
        <div>
          <strong>
            {motors.length}/{expectedMotors || motors.length}
          </strong>
          <span>Motors</span>
        </div>
        <div>
          <strong>{escs.length}</strong>
          <span>ESCs</span>
        </div>
        <div>
          <strong>{score}</strong>
          <span>Score</span>
        </div>
        <div>
          <strong>{settings.vehicle}</strong>
          <span>Vehicle</span>
        </div>
        <div>
          <strong>{windLabel}</strong>
          <span>Wind/Gust</span>
        </div>
        <div>
          <strong>{formatMetric(settings.missionDistanceKm, 1, true)}</strong>
          <span>Mission km</span>
        </div>
      </div>
    </section>
  );
}

function PerformancePanel({ estimate, vehicle }: { estimate: PerformanceEstimate; vehicle: SimulationSettings["vehicle"] }) {
  const ground = vehicle === "Rover";
  const hover = vehicle === "ArduCopter";
  const metrics = [
    { label: ground ? "Vehicle Mass" : "Takeoff Mass", value: formatMetric(estimate.totalMassG / 1000, 2), unit: "kg" },
    { label: hover ? "Hover Endurance" : "Mission Endurance", value: formatMetric(hover ? estimate.hoverEnduranceMin : estimate.missionEnduranceMin, 1), unit: "min" },
    { label: "Mission Range", value: formatMetric(estimate.rangeKm, 2), unit: "km" },
    { label: "Mission Reserve", value: Number.isFinite(estimate.missionReservePercent) ? `${Math.round(estimate.missionReservePercent)}` : "--", unit: "%" },
    { label: "Usable Energy", value: formatMetric(estimate.usableEnergyWh, 1), unit: "Wh" },
    { label: "Wind Penalty", value: formatMetric(estimate.windPenaltyPercent, 0, true), unit: "%" },
    { label: ground ? "Estimated Drive Power" : "Thrust / Weight", value: formatMetric(ground ? estimate.cruisePowerW : estimate.thrustToWeight, 2), unit: ground ? "W" : "x" },
    { label: hover ? "Hover Throttle" : ground ? "Estimated Drive Speed" : "Estimated Cruise Speed", value: hover ? estimate.hoverThrottle > 0 ? `${Math.round(estimate.hoverThrottle * 100)}` : "--" : formatMetric(estimate.maxSpeedMps, 1), unit: hover ? "%" : "m/s" },
    ...(hover ? [{ label: "Estimated Max Speed", value: formatMetric(estimate.maxSpeedMps, 1), unit: "m/s" }] : []),
    { label: "Payload Margin", value: formatMetric(estimate.payloadMarginG, 0, true), unit: "g" }
  ];

  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Performance estimate</span>
        <span className={`status-pill ${estimate.confidence === "High" ? "good" : estimate.confidence === "Low" ? "bad" : "neutral"}`}>
          {estimate.confidence}
        </span>
      </div>

      <section className="ai-score-panel">
        <div>
          <small>Performance Score</small>
          <strong>{estimate.performanceScore}</strong>
        </div>
        <p>Calculated from the selected components, object properties, and product specs in this workspace.</p>
      </section>

      <div className="ai-metric-grid">
        {metrics.map((metric) => (
          <div className="ai-metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>
              {metric.value}
              <small>{metric.unit}</small>
            </strong>
          </div>
        ))}
      </div>

      {estimate.selectedImpact ? (
        <section className="selected-impact">
          <h2>Selected Object</h2>
          <strong>{estimate.selectedImpact.title}</strong>
          {estimate.selectedImpact.points.map((point) => (
            <p key={point}>{point}</p>
          ))}
        </section>
      ) : (
        <div className="empty-state">Select a component to see its estimated impact.</div>
      )}

      <section className="ai-detail-list">
        <h2>Power Model</h2>
        <div className="ai-detail-row">
          <span>Battery packs</span>
          <strong>{estimate.batteries.length}</strong>
        </div>
        <div className="ai-detail-row">
          <span>Nominal energy</span>
          <strong>{formatMetric(estimate.batteryEnergyWh, 1)} Wh</strong>
        </div>
        <div className="ai-detail-row">
          <span>Low reserve</span>
          <strong>{formatMetric(estimate.lowBatteryReserveWh, 1, true)} Wh</strong>
        </div>
        <div className="ai-detail-row">
          <span>Critical reserve</span>
          <strong>{formatMetric(estimate.criticalBatteryReserveWh, 1, true)} Wh</strong>
        </div>
        {hover ? <div className="ai-detail-row">
          <span>Hover power</span>
          <strong>{formatMetric(estimate.hoverPowerW, 0)} W</strong>
        </div> : null}
        <div className="ai-detail-row">
          <span>{ground ? "Drive power" : "Cruise power"}</span>
          <strong>{formatMetric(estimate.cruisePowerW, 0)} W</strong>
        </div>
        <div className="ai-detail-row">
          <span>Mission distance</span>
          <strong>{formatMetric(estimate.missionDistanceKm, 2, true)} km</strong>
        </div>
      </section>

      <section className="ai-detail-list">
        <h2>Assumptions & limitations</h2>
        {estimate.warnings.length > 0
          ? estimate.warnings.map((warning) => (
              <p className="ai-warning" key={warning}>
                {warning}
              </p>
            ))
          : null}
        {estimate.assumptions.map((assumption) => (
          <p key={assumption}>{assumption}</p>
        ))}
      </section>
    </div>
  );
}

const MAVLINK_MODES = [
  { label: "Guided", value: "guided" },
  { label: "Loiter", value: "loiter" },
  { label: "Auto", value: "auto" },
  { label: "RTL", value: "rtl" },
  { label: "Land", value: "land" },
  { label: "Alt Hold", value: "alt-hold" },
  { label: "Stabilize", value: "stabilize" }
];

function TelemetryPanel({
  status,
  port,
  host,
  onPortChange,
  onHostChange,
  onStart,
  onAutoConnect,
  onStop,
  onCommand
}: {
  status: TelemetryStatus | null;
  port: number;
  host: string;
  onPortChange: (port: number) => void;
  onHostChange: (host: string) => void;
  onStart: () => void;
  onAutoConnect: () => void;
  onStop: () => void;
  onCommand: (command: MavlinkCommandRequest) => Promise<void>;
}) {
  const listener = status?.listener;
  const vehicles = status?.vehicles ?? [];
  const [mode, setMode] = useState("guided");
  const [takeoffAltitudeM, setTakeoffAltitudeM] = useState(20);
  const [customCommandId, setCustomCommandId] = useState(176);
  const [customParams, setCustomParams] = useState([1, 4, 0, 0, 0, 0, 0]);
  const [busyCommand, setBusyCommand] = useState<string | null>(null);
  const [panelMessage, setPanelMessage] = useState<string | null>(null);

  const updateCustomParam = (index: number, value: number) => {
    setCustomParams((current) => current.map((entry, entryIndex) => (entryIndex === index ? value : entry)));
  };

  const runVehicleCommand = async (
    vehicle: TelemetryStatus["vehicles"][number],
    request: Omit<MavlinkCommandRequest, "sysid" | "compid">,
    label: string
  ) => {
    const busyKey = `${vehicle.id}:${label}`;
    setBusyCommand(busyKey);
    setPanelMessage(null);
    try {
      await onCommand({ sysid: vehicle.sysid, compid: vehicle.compid, ...request });
      setPanelMessage(`${label} sent to SYS ${vehicle.sysid}`);
    } catch (error) {
      setPanelMessage(error instanceof Error ? error.message : "MAVLink command failed");
    } finally {
      setBusyCommand(null);
    }
  };

  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>MAVLink Telemetry</span>
        <span className={`status-pill ${listener?.active ? "good" : "neutral"}`}>{!status ? "Unavailable" : listener?.active ? "Listening" : "Stopped"}</span>
      </div>

      <section className="telemetry-listener">
        <h2>UDP Reader</h2>
        <div className="path-row">
          <select value={host} disabled={Boolean(listener?.active)} aria-label="MAVLink UDP bind address" onChange={(event) => onHostChange(event.target.value)}>
            <option value="127.0.0.1">Local computer only</option>
            <option value="0.0.0.0">All network interfaces</option>
          </select>
          <input
            type="number"
            min={1024}
            max={65535}
            value={port}
            disabled={Boolean(listener?.active)}
            onChange={(event) => onPortChange(Number(event.target.value))}
            aria-label="MAVLink UDP port"
          />
          <button type="button" title={listener?.active ? "Stop telemetry reader" : "Start telemetry reader"} onClick={listener?.active ? onStop : onStart}>
            {listener?.active ? <Trash2 size={16} /> : <Play size={16} />}
          </button>
        </div>
        {!listener?.active ? <button className="guide-action" type="button" onClick={onAutoConnect}><Radio size={15} /> Auto-connect UDP</button> : null}
        <div className="telemetry-stats">
          <div>
            <strong>{listener?.packetCount ?? 0}</strong>
            <span>Packets</span>
          </div>
          <div>
            <strong>{vehicles.length}</strong>
            <span>Vehicles</span>
          </div>
          <div>
            <strong>{listener?.lastPacketAt ? new Date(listener.lastPacketAt).toLocaleTimeString() : "--"}</strong>
            <span>Last packet</span>
          </div>
        </div>
        {listener?.error ? <p className="scenario-note">{listener.error}</p> : null}
        {panelMessage ? <p className="scenario-note">{panelMessage}</p> : null}
      </section>

      <TelemetryMap status={status} />

      <section className="telemetry-vehicles">
        <h2>Live Vehicles</h2>
        {vehicles.length === 0 ? (
          <div className="empty-state">No MAVLink packets yet</div>
        ) : (
          vehicles.map((vehicle) => {
            const gps = vehicle.position ?? vehicle.gps;
            const hasCommandLink = Boolean(listener?.active && vehicle.link);
            const commandDisabled = !hasCommandLink || Boolean(busyCommand);
            return (
              <div className="telemetry-card" key={vehicle.id}>
                <div className="telemetry-card-title">
                  <strong>SYS {vehicle.sysid}</strong>
                  <span className={`status-pill ${vehicle.heartbeat?.armed ? "bad" : "neutral"}`}>
                    {vehicle.heartbeat?.armed ? "Armed" : "Disarmed"}
                  </span>
                </div>
                <div className="ai-detail-row">
                  <span>Status</span>
                  <strong>{vehicle.heartbeat?.systemStatusName ?? "Receiving"}</strong>
                </div>
                <div className="ai-detail-row">
                  <span>Vehicle</span>
                  <strong>{vehicle.heartbeat?.typeName ?? `Component ${vehicle.compid}`}</strong>
                </div>
                <div className="telemetry-grid">
                  <div>
                    <span>Battery</span>
                    <strong>
                      {vehicle.battery?.voltageV ? formatMetric(vehicle.battery.voltageV, 1) : "--"}
                      <small>V</small>
                    </strong>
                  </div>
                  <div>
                    <span>Remain</span>
                    <strong>
                      {typeof vehicle.battery?.remainingPercent === "number" ? vehicle.battery.remainingPercent : "--"}
                      <small>%</small>
                    </strong>
                  </div>
                  <div>
                    <span>Alt</span>
                    <strong>
                      {typeof gps?.altM === "number" ? formatMetric(gps.altM, 1, true) : "--"}
                      <small>m</small>
                    </strong>
                  </div>
                  <div>
                    <span>Speed</span>
                    <strong>
                      {typeof vehicle.vfrHud?.groundspeedMps === "number"
                        ? formatMetric(vehicle.vfrHud.groundspeedMps, 1, true)
                        : typeof vehicle.gps?.groundSpeedMps === "number"
                          ? formatMetric(vehicle.gps.groundSpeedMps, 1, true)
                          : "--"}
                      <small>m/s</small>
                    </strong>
                  </div>
                </div>
                {gps?.lat && gps.lon ? (
                  <p>
                    {gps.lat.toFixed(6)}, {gps.lon.toFixed(6)}
                  </p>
                ) : null}
                {vehicle.statusText?.text ? <p className="telemetry-status-text">{vehicle.statusText.text}</p> : null}
                {vehicle.commandAck ? (
                  <p className={`telemetry-command-ack ${vehicle.commandAck.result === 0 ? "ok" : "bad"}`}>
                    MAV_CMD {vehicle.commandAck.command ?? "--"}: {vehicle.commandAck.resultName}
                  </p>
                ) : null}
                <div className="mavlink-command-panel">
                  <div className="mavlink-command-title">
                    <strong>Command Link</strong>
                    <span>{vehicle.link ? `${vehicle.link.host}:${vehicle.link.port}` : "Waiting"}</span>
                  </div>
                  <div className="command-action-grid">
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() => void runVehicleCommand(vehicle, { action: "arm" }, "Arm")}
                    >
                      <ShieldCheck size={15} />
                      <span>Arm</span>
                    </button>
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() => void runVehicleCommand(vehicle, { action: "disarm" }, "Disarm")}
                    >
                      <Trash2 size={15} />
                      <span>Disarm</span>
                    </button>
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() => void runVehicleCommand(vehicle, { action: "rtl" }, "RTL")}
                    >
                      <RotateCcw size={15} />
                      <span>RTL</span>
                    </button>
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() => void runVehicleCommand(vehicle, { action: "land" }, "Land")}
                    >
                      <MapPin size={15} />
                      <span>Land</span>
                    </button>
                  </div>

                  <div className="mavlink-inline-command">
                    <label className="field">
                      <span>Mode</span>
                      <select value={mode} onChange={(event) => setMode(event.target.value)}>
                        {MAVLINK_MODES.map((entry) => (
                          <option key={entry.value} value={entry.value}>
                            {entry.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() => void runVehicleCommand(vehicle, { action: "mode", mode }, `Mode ${mode}`)}
                    >
                      <Settings size={15} />
                      <span>Set</span>
                    </button>
                  </div>

                  <div className="mavlink-inline-command">
                    <label className="field">
                      <span>
                        Takeoff
                        <small>m</small>
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={takeoffAltitudeM}
                        onChange={(event) => setTakeoffAltitudeM(Number(event.target.value))}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() => void runVehicleCommand(vehicle, { action: "takeoff", altitudeM: takeoffAltitudeM }, "Takeoff")}
                    >
                      <Play size={15} />
                      <span>Go</span>
                    </button>
                  </div>

                  <details className="custom-command">
                    <summary>Custom COMMAND_LONG</summary>
                    <label className="field">
                      <span>Command ID</span>
                      <input
                        type="number"
                        min={0}
                        max={65535}
                        value={customCommandId}
                        onChange={(event) => setCustomCommandId(Number(event.target.value))}
                      />
                    </label>
                    <div className="command-param-grid">
                      {customParams.map((value, index) => (
                        <label className="field" key={`param-${index + 1}`}>
                          <span>P{index + 1}</span>
                          <input type="number" value={value} onChange={(event) => updateCustomParam(index, Number(event.target.value))} />
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={commandDisabled}
                      onClick={() =>
                        void runVehicleCommand(
                          vehicle,
                          { action: "custom", commandId: customCommandId, params: customParams },
                          `MAV_CMD ${customCommandId}`
                        )
                      }
                    >
                      <Radio size={15} />
                      <span>Send Command</span>
                    </button>
                  </details>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

function LogsPanel({
  logs,
  onRefresh,
  onClear
}: {
  logs: AppLogEntry[];
  onRefresh: () => void;
  onClear: () => void;
}) {
  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Logs</span>
        <span className="panel-actions">
          <button className="icon-button" type="button" title="Refresh logs" onClick={onRefresh}>
            <RefreshCw size={16} />
          </button>
          <button className="icon-button danger" type="button" title="Clear logs" onClick={onClear}>
            <Trash2 size={16} />
          </button>
        </span>
      </div>

      <section className="log-list">
        {logs.length === 0 ? (
          <div className="empty-state">No logs</div>
        ) : (
          logs.map((entry) => (
            <article className={`log-entry ${entry.level}`} key={entry.id}>
              <div>
                <strong>{entry.source}</strong>
                <span>{new Date(entry.ts).toLocaleTimeString()}</span>
              </div>
              <p>{entry.message}</p>
              {entry.meta ? <code>{JSON.stringify(entry.meta)}</code> : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function TerminalPanel({
  command,
  history,
  running,
  onCommandChange,
  onRun
}: {
  command: string;
  history: TerminalResult[];
  running: boolean;
  onCommandChange: (command: string) => void;
  onRun: () => void;
}) {
  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Terminal</span>
        <span className={`status-pill ${running ? "neutral" : "good"}`}>{running ? "Running" : "Ready"}</span>
      </div>

      <form
        className="terminal-runner"
        onSubmit={(event) => {
          event.preventDefault();
          onRun();
        }}
      >
        <label className="field">
          <span>Command</span>
          <input value={command} onChange={(event) => onCommandChange(event.target.value)} placeholder="npm run build" />
        </label>
        <button type="submit" disabled={running || !command.trim()}>
          <Terminal size={16} />
          <span>Run</span>
        </button>
      </form>

      <section className="terminal-history">
        {history.length === 0 ? (
          <div className="empty-state">No commands</div>
        ) : (
          history.map((result, index) => (
            <article className={`terminal-result ${result.exitCode === 0 ? "ok" : "bad"}`} key={`${result.command}-${index}`}>
              <div className="terminal-result-title">
                <strong>{result.command}</strong>
                <span>
                  exit {result.exitCode ?? "--"} / {Math.round(result.durationMs)} ms
                </span>
              </div>
              {result.stdout ? <pre>{result.stdout}</pre> : null}
              {result.stderr ? <pre className="stderr">{result.stderr}</pre> : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function TelemetryMap({ status }: { status: TelemetryStatus | null }) {
  const [tracks, setTracks] = useState<Record<string, Array<{ lat: number; lon: number }>>>({});
  const vehicles = status?.vehicles ?? [];

  useEffect(() => {
    setTracks((current) => {
      const next = { ...current };
      for (const vehicle of vehicles) {
        const position = vehicle.position ?? vehicle.gps;
        if (typeof position?.lat !== "number" || typeof position.lon !== "number") {
          continue;
        }
        const track = next[vehicle.id] ?? [];
        const last = track.at(-1);
        if (!last || Math.abs(last.lat - position.lat) > 0.000001 || Math.abs(last.lon - position.lon) > 0.000001) {
          next[vehicle.id] = [...track, { lat: position.lat, lon: position.lon }].slice(-80);
        }
      }
      return next;
    });
  }, [vehicles]);

  const points = Object.values(tracks).flat();
  const livePoints = vehicles
    .map((vehicle) => {
      const position = vehicle.position ?? vehicle.gps;
      return typeof position?.lat === "number" && typeof position.lon === "number"
        ? { id: vehicle.id, sysid: vehicle.sysid, lat: position.lat, lon: position.lon }
        : null;
    })
    .filter((point): point is { id: string; sysid: number; lat: number; lon: number } => Boolean(point));
  const allPoints = [...points, ...livePoints];
  const bounds = allPoints.length
    ? {
        minLat: Math.min(...allPoints.map((point) => point.lat)),
        maxLat: Math.max(...allPoints.map((point) => point.lat)),
        minLon: Math.min(...allPoints.map((point) => point.lon)),
        maxLon: Math.max(...allPoints.map((point) => point.lon))
      }
    : null;
  const project = (point: { lat: number; lon: number }) => {
    if (!bounds) {
      return { x: 50, y: 50 };
    }
    const lonSpan = Math.max(bounds.maxLon - bounds.minLon, 0.0008);
    const latSpan = Math.max(bounds.maxLat - bounds.minLat, 0.0008);
    return {
      x: 8 + ((point.lon - bounds.minLon) / lonSpan) * 84,
      y: 92 - ((point.lat - bounds.minLat) / latSpan) * 84
    };
  };

  return (
    <section className="telemetry-map">
      <div className="mavlink-command-title">
        <strong>Flight Trace</strong>
        <span>{livePoints.length ? `${livePoints.length} live` : "Waiting"}</span>
      </div>
      <svg viewBox="0 0 100 100" role="img" aria-label="Live vehicle map">
        <path d="M10 20H90M10 40H90M10 60H90M10 80H90M20 10V90M40 10V90M60 10V90M80 10V90" />
        {Object.entries(tracks).map(([id, track]) => {
          const path = track
            .map((point, index) => {
              const projected = project(point);
              return `${index === 0 ? "M" : "L"}${projected.x.toFixed(2)} ${projected.y.toFixed(2)}`;
            })
            .join(" ");
          return path ? <path className="trace" d={path} key={id} /> : null;
        })}
        {livePoints.map((point) => {
          const projected = project(point);
          return (
            <g className="vehicle-dot" key={point.id} transform={`translate(${projected.x} ${projected.y})`}>
              <circle r="3.4" />
              <text x="5" y="3">
                {point.sysid}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function MissionPanel({
  settings,
  telemetry,
  mission,
  importedMission,
  action,
  online,
  onImport,
  onClearImport,
  onUpload,
  onDownload,
  onSaveDownloaded
}: {
  settings: SimulationSettings;
  telemetry: TelemetryStatus | null;
  mission: MissionSyncStatus | null;
  importedMission: ImportedMission | null;
  action: "upload" | "download" | null;
  online: boolean;
  onImport: () => void;
  onClearImport: () => void;
  onUpload: (vehicle: TelemetryStatus["vehicles"][number]) => void;
  onDownload: (vehicle: TelemetryStatus["vehicles"][number]) => void;
  onSaveDownloaded: () => void;
}) {
  const vehicles = telemetry?.vehicles ?? [];
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? vehicles[0];
  const busy = Boolean(action || mission?.active);
  const canTransfer = online && telemetry?.listener.active && selectedVehicle?.link && !busy;

  useEffect(() => {
    if (!selectedVehicleId && vehicles[0]) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [selectedVehicleId, vehicles]);

  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Mission Sync</span>
        <span className={`status-pill ${busy || !canTransfer ? "neutral" : "good"}`}>{action ? "Starting" : mission?.active ? "Syncing" : canTransfer ? "Ready" : "Disconnected"}</span>
      </div>

      <section className="mission-brief-card">
        <small>{settings.missionProfile.replace("-", " ")} mission</small>
        <strong>{settings.missionObjective}</strong>
        <span>
          {settings.missionEnvironment} · {settings.missionDistanceKm} km · {settings.missionAltitudeM} m target · {settings.missionPayload}
        </span>
        {importedMission ? <em>{importedMission.name} · {importedMission.itemCount} items. {importedMission.itemCount === 0 ? "Uploading this empty mission clears the vehicle route." : importedMission.distanceKm === null ? "Local coordinates: global route distance is unavailable." : `${importedMission.distanceKm.toFixed(2)} km estimated horizontal route.`}</em> : null}
        <div className="action-grid">
          <button type="button" disabled={busy} onClick={onImport}><FolderOpen size={16} /><span>Import route</span></button>
          {importedMission ? <button type="button" disabled={busy} onClick={onClearImport}><RotateCcw size={16} /><span>Use generated route</span></button> : null}
        </div>
      </section>

      <section className="mission-sync-panel">
        <h2>Vehicle</h2>
        {vehicles.length === 0 ? (
          <div className="empty-state">Start telemetry and wait for a vehicle before mission sync.</div>
        ) : (
          <label className="field">
            <span>Target</span>
            <select value={selectedVehicle?.id ?? ""} onChange={(event) => setSelectedVehicleId(event.target.value)}>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  SYS {vehicle.sysid} / COMP {vehicle.compid}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="action-grid">
          <button type="button" disabled={!canTransfer} onClick={() => selectedVehicle && onUpload(selectedVehicle)}>
            <Play size={16} />
            <span>{action === "upload" ? "Starting upload…" : importedMission ? importedMission.itemCount === 0 ? "Upload empty mission" : "Upload imported" : "Upload generated"}</span>
          </button>
          <button type="button" disabled={!canTransfer} onClick={() => selectedVehicle && onDownload(selectedVehicle)}>
            <Download size={16} />
            <span>{action === "download" ? "Starting download…" : "Download"}</span>
          </button>
        </div>

        <div className="mission-status-card" role="status" aria-live="polite">
          <strong>{mission?.message ?? "Mission sync idle"}</strong>
          <span>
            {mission?.direction ?? "idle"} / {mission?.expectedCount ?? 0} item target
          </span>
          <small>
            Upload {mission?.uploadedCount ?? 0} / Download {mission?.downloadedCount ?? 0}
          </small>
        </div>

        {mission?.missionText ? (
          <button className="guide-action" type="button" onClick={onSaveDownloaded}>
            <Save size={15} />
            <span>Save Downloaded Mission</span>
          </button>
        ) : null}
      </section>
    </div>
  );
}

function BomPanel({
  rows,
  onExportCsv,
  onExportHtml
}: {
  rows: BomRow[];
  onExportCsv: () => void;
  onExportHtml: () => void;
}) {
  const totalMassG = rows.reduce((sum, row) => sum + row.massG, 0);
  const totalCost = rows.reduce((sum, row) => sum + row.unitCostUsd, 0);

  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Bill of Materials</span>
        <span className="status-pill neutral">{rows.length} items</span>
      </div>
      <div className="ai-metric-grid">
        <div className="ai-metric-card">
          <span>Total Mass</span>
          <strong>
            {formatMetric(totalMassG / 1000, 2, true)}
            <small>kg</small>
          </strong>
        </div>
        <div className="ai-metric-card">
          <span>Total Cost</span>
          <strong>
            {formatMetric(totalCost, 2, true)}
            <small>USD</small>
          </strong>
        </div>
      </div>
      <div className="artifact-grid">
        <button type="button" onClick={onExportCsv}>
          <Download size={16} />
          <span>CSV</span>
        </button>
        <button type="button" onClick={onExportHtml}>
          <FileJson size={16} />
          <span>Printable HTML</span>
        </button>
      </div>
      <section className="bom-table">
        {rows.length === 0 ? (
          <div className="empty-state">Add components to build a bill of materials.</div>
        ) : (
          rows.map((row) => (
            <article key={row.id}>
              <div>
                <strong>{row.label}</strong>
                <span>{row.componentType}</span>
              </div>
              <p>
                {row.manufacturer || "--"} {row.model || ""}
              </p>
              <small>
                {row.massG.toFixed(1)} g / ${row.unitCostUsd.toFixed(2)}
              </small>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function ParamExplanationPanel({
  explanations,
  onRefresh,
  onExport
}: {
  explanations: ParamExplanation[];
  onRefresh: () => void;
  onExport: () => void;
}) {
  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Param Explanation</span>
        <span className="panel-actions">
          <button className="icon-button" type="button" title="Refresh explanations" onClick={onRefresh}>
            <RefreshCw size={16} />
          </button>
          <button className="icon-button" type="button" title="Export params" onClick={onExport}>
            <Download size={16} />
          </button>
        </span>
      </div>
      <section className="param-explain-list">
        {explanations.length === 0 ? (
          <div className="empty-state">Refresh to explain the generated parameter file.</div>
        ) : (
          explanations.map((entry) => (
            <article key={entry.parameter}>
              <div>
                <strong>{entry.parameter}</strong>
                <code>{entry.value}</code>
              </div>
              <span>{entry.source}</span>
              <p>{entry.reason}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function ComparePanel({
  current,
  comparison,
  onLoadClick
}: {
  current: { validationScore: number; estimate: PerformanceEstimate; name: string };
  comparison: { validationScore: number; estimate: PerformanceEstimate; name: string } | null;
  onLoadClick: () => void;
}) {
  const rows = [
    {
      label: "Validation",
      current: current.validationScore,
      comparison: comparison?.validationScore,
      unit: "score"
    },
    {
      label: "Mass",
      current: current.estimate.totalMassG / 1000,
      comparison: comparison ? comparison.estimate.totalMassG / 1000 : undefined,
      unit: "kg"
    },
    {
      label: "Endurance",
      current: current.estimate.hoverEnduranceMin,
      comparison: comparison?.estimate.hoverEnduranceMin,
      unit: "min"
    },
    {
      label: "Range",
      current: current.estimate.rangeKm,
      comparison: comparison?.estimate.rangeKm,
      unit: "km"
    }
  ];

  return (
    <div className="detail-content">
      <div className="panel-title">
        <span>Design Compare</span>
        <button className="icon-button" type="button" title="Load comparison workspace" onClick={onLoadClick}>
          <FolderOpen size={16} />
        </button>
      </div>
      <section className="compare-panel">
        <div className="compare-header">
          <strong>{current.name}</strong>
          <span>{comparison?.name ?? "Load .saq"}</span>
        </div>
        {rows.map((row) => {
          const delta = typeof row.comparison === "number" ? row.current - row.comparison : undefined;
          return (
            <div className="compare-row" key={row.label}>
              <span>{row.label}</span>
              <strong>
                {formatMetric(row.current, row.label === "Validation" ? 0 : 2, true)} {row.unit}
              </strong>
              <strong>
                {typeof row.comparison === "number" ? `${formatMetric(row.comparison, row.label === "Validation" ? 0 : 2, true)} ${row.unit}` : "--"}
              </strong>
              <small>{typeof delta === "number" ? `${delta >= 0 ? "+" : ""}${formatMetric(delta, 2, true)}` : "--"}</small>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function App() {
  const { fitView } = useReactFlow<DesignNode, DesignEdge>();
  const [starterDesign] = useState(() => ({ ...createStarterDesign(), id: crypto.randomUUID() }));
  const starterLab = useMemo(() => labSettingsWithDefaults(starterDesign.lab ?? defaultLabSettings), [starterDesign.lab]);
  const initialHistoryEntry = useMemo(
    () => createHistoryEntry({ ...starterDesign, lab: starterLab }),
    [starterDesign, starterLab]
  );
  const [designId, setDesignId] = useState<string>(starterDesign.id);
  const [designName, setDesignName] = useState(starterDesign.name);
  const [nodes, setNodes] = useState<DesignNode[]>(starterDesign.nodes);
  const [edges, setEdges] = useState<DesignEdge[]>(starterDesign.edges);
  const [settings, setSettings] = useState<SimulationSettings>(starterDesign.settings);
  const [labSettings, setLabSettings] = useState<LabWorkspaceSettings>(starterLab);
  const [undoStack, setUndoStack] = useState<WorkspaceHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<WorkspaceHistoryEntry[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("fc-1");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredConnection, setHoveredConnection] = useState<HoveredConnection | null>(null);
  const [contextMenu, setContextMenu] = useState<ObjectContextMenu | null>(null);
  const [tab, setTab] = useState<AppTab>("inspector");
  const [activeDomain, setActiveDomain] = useState<EngineeringDomainId>("electrical-power");
  const [workflowStage, setWorkflowStage] = useState<WorkflowStage>("integrate");
  const [newMissionWizard, setNewMissionWizard] = useState<{ initialStep: 0 | 1 | 2 } | null>(null);
  const [sidebarView, setSidebarView] = useState<"runbook" | "catalog">("runbook");
  const [rightPanelMode, setRightPanelMode] = useState<"domain" | "tools">("domain");
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [compactPane, setCompactPane] = useState<"workspace" | "inspector">("workspace");
  const [savedWorkspaceKey, setSavedWorkspaceKey] = useState<string | null>(null);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [statusMessage, setStatusText] = useState("Ready");
  const [checkStatusScope, setCheckStatusScope] = useState<EngineeringDomainId | "all" | "scenario" | null>(null);
  const [reviewSelection, setReviewSelection] = useState<{ key: string; title: string } | null>(null);
  const setStatusMessage = useCallback((message: string) => {
    setStatusText(message);
    setCheckStatusScope(null);
  }, []);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [sitlPlanResult, setSitlPlanResult] = useState<SitlPlanResult | null>(null);
  const [sitlAction, setSitlAction] = useState<"locating" | "planning" | "launching" | "stopping" | "resetting" | null>(null);
  const [manualSimLocationOpen, setManualSimLocationOpen] = useState(false);
  const [telemetryStatus, setTelemetryStatus] = useState<TelemetryStatus | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [telemetryPort, setTelemetryPort] = useState(starterDesign.settings.labTelemetryPort ?? 14552);
  const [telemetryHost, setTelemetryHost] = useState("127.0.0.1");
  const [customComponents, setCustomComponents] = useState<CustomComponentTemplate[]>([]);
  const [logs, setLogs] = useState<AppLogEntry[]>([]);
  const [terminalCommand, setTerminalCommand] = useState("npm run build");
  const [terminalHistory, setTerminalHistory] = useState<TerminalResult[]>([]);
  const [terminalRunning, setTerminalRunning] = useState(false);
  const [softwareUpdating, setSoftwareUpdating] = useState(false);
  const [gazeboStatus, setGazeboStatus] = useState<GazeboStatus | null>(null);
  const [gazeboCompileResult, setGazeboCompileResult] = useState<GazeboCompileResult | null>(null);
  const [gazeboCompiling, setGazeboCompiling] = useState(false);
  const [setupDiagnostics, setSetupDiagnostics] = useState<SetupDiagnostics | null>(null);
  const [setupChecking, setSetupChecking] = useState(false);
  const [missionStatus, setMissionStatus] = useState<MissionSyncStatus | null>(null);
  const [importedMission, setImportedMission] = useState<ImportedMission | null>(null);
  const [missionAction, setMissionAction] = useState<"upload" | "download" | null>(null);
  const missionActionRef = useRef(false);
  const missionRevisionRef = useRef(0);
  const [paramExplanations, setParamExplanations] = useState<ParamExplanation[]>([]);
  const [scenarioRunResult, setScenarioRunResult] = useState<(ScenarioRunResult & { designKey: string }) | null>(null);
  const [comparisonDesign, setComparisonDesign] = useState<UavDesign | null>(null);
  const workspaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceGenerationRef = useRef(0);
  const workspaceSavePendingRef = useRef(false);
  const missionFileInputRef = useRef<HTMLInputElement | null>(null);
  const comparisonFileInputRef = useRef<HTMLInputElement | null>(null);
  const catalogSearchRef = useRef<HTMLInputElement | null>(null);
  const manualLocationDialogRef = useRef<HTMLDialogElement | null>(null);
  const historyCurrentRef = useRef<WorkspaceHistoryEntry>(initialHistoryEntry);
  const historyApplyingRef = useRef(false);
  const undoStackRef = useRef<WorkspaceHistoryEntry[]>([]);
  const redoStackRef = useRef<WorkspaceHistoryEntry[]>([]);

  useEffect(() => {
    if (sidebarView !== "catalog") return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFrame = requestAnimationFrame(() => catalogSearchRef.current?.focus());
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      event.stopPropagation();
      setSidebarView("runbook");
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => {
      cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", closeOnEscape, true);
      if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus();
    };
  }, [sidebarView]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1101px)");
    const closeCompactTools = () => { if (desktop.matches) setMobileToolsOpen(false); };
    desktop.addEventListener("change", closeCompactTools);
    return () => desktop.removeEventListener("change", closeCompactTools);
  }, []);

  const replaceUndoStack = useCallback((nextStack: WorkspaceHistoryEntry[]) => {
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
  }, []);

  const replaceRedoStack = useCallback((nextStack: WorkspaceHistoryEntry[]) => {
    redoStackRef.current = nextStack;
    setRedoStack(nextStack);
  }, []);

  const applyHistorySnapshot = useCallback(
    (snapshot: WorkspaceSnapshot, message: string) => {
      const cleanSnapshot = cloneWorkspaceSnapshot(snapshot);
      if (cleanSnapshot.id !== designId) {
        workspaceGenerationRef.current += 1;
        setSitlPlanResult(null);
      }
      setReviewSelection(null);
      historyApplyingRef.current = true;
      setDesignId(cleanSnapshot.id);
      setDesignName(cleanSnapshot.name);
      setNodes(cleanSnapshot.nodes);
      setEdges(cleanSnapshot.edges);
      setSettings(cleanSnapshot.settings);
      setLabSettings(cleanSnapshot.lab);
      setSelectedNodeId(cleanSnapshot.nodes[0]?.id ?? null);
      setSelectedEdgeId(null);
      setHoveredConnection(null);
      setContextMenu(null);
      setStatusMessage(message);

      if (cleanSnapshot.nodes.length > 0) {
        window.setTimeout(() => {
          void fitView({ duration: canvasMotionDuration(350), padding: 0.22, maxZoom: 1.05 });
        }, 50);
      }
    },
    [designId, fitView]
  );

  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  useEffect(() => {
    getSystemStatus()
      .then((status) => {
        setSystemStatus(status);
        if (!status.sitl.available) setStatusMessage("SITL not detected. Open Ports & setup to locate your installation.");
      })
      .catch((error: Error) => setStatusMessage(error.message));
  }, []);

  useEffect(() => {
    const dialog = manualLocationDialogRef.current;
    if (!dialog) return;
    if (manualSimLocationOpen && !dialog.open) dialog.showModal();
    if (!manualSimLocationOpen && dialog.open) dialog.close();
  }, [manualSimLocationOpen]);

  useEffect(() => {
    listCustomComponents()
      .then((result) => setCustomComponents(result.components))
      .catch((error: Error) => setStatusMessage(error.message));
  }, []);

  const refreshGazeboStatus = useCallback(() => {
    getGazeboStatus()
      .then(setGazeboStatus)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshGazeboStatus();
  }, [refreshGazeboStatus]);

  const refreshLogs = useCallback(() => {
    getLogs(250)
      .then((result) => setLogs(result.logs))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshLogs();
    const interval = window.setInterval(refreshLogs, 3000);
    return () => window.clearInterval(interval);
  }, [refreshLogs]);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      getTelemetryStatus()
        .then((status) => {
          if (!mounted) {
            return;
          }
          setTelemetryStatus(status);
          setApiOnline(true);
          if (status.listener.active) {
            setTelemetryPort(status.listener.port);
            setTelemetryHost(status.listener.host);
          }
        })
        .catch(() => {
          if (mounted) {
            setApiOnline(false);
            setTelemetryStatus(null);
          }
        });
    };
    refresh();
    const interval = window.setInterval(refresh, 2000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    let timer: number | undefined;
    const controller = new AbortController();
    const refresh = () => {
      const revision = missionRevisionRef.current;
      getMissionStatus(controller.signal)
        .then((result) => {
          if (mounted && revision === missionRevisionRef.current && !missionActionRef.current) {
            setMissionStatus(result.mission);
          }
        })
        .catch(() => undefined)
        .finally(() => { if (mounted) timer = window.setTimeout(refresh, 2000); });
    };
    refresh();
    return () => {
      mounted = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const historyEntry = useMemo(
    () => createHistoryEntry({ id: designId, name: designName, nodes, edges, settings, lab: labSettings }),
    [designId, designName, edges, labSettings, nodes, settings]
  );

  const workspaceSaved = savedWorkspaceKey === historyEntry.serialized;
  const sitlPlanInputKey = useMemo(() => JSON.stringify({
    designId,
    designName,
    components: nodes.map(({ data }) => ({ type: data.componentType, label: data.label, properties: data.properties })),
    settings: { ...settings, labTelemetryPort: telemetryPort }
  }), [designId, designName, nodes, settings, telemetryPort]);
  const sitlPlanStale = sitlPlanResult?.kind === "preview" && sitlPlanResult.inputKey !== sitlPlanInputKey;
  const sitlPlan = sitlPlanStale ? null : sitlPlanResult?.plan;

  useEffect(() => {
    if (historyApplyingRef.current) {
      historyCurrentRef.current = historyEntry;
      historyApplyingRef.current = false;
      return;
    }

    if (historyEntry.serialized === historyCurrentRef.current.serialized) {
      return;
    }

    replaceUndoStack([...undoStackRef.current, historyCurrentRef.current].slice(-HISTORY_LIMIT));
    replaceRedoStack([]);
    historyCurrentRef.current = historyEntry;
  }, [historyEntry, replaceRedoStack, replaceUndoStack]);

  const handleUndo = useCallback(() => {
    const previousEntry = undoStackRef.current.at(-1);
    if (!previousEntry) {
      setStatusMessage("Nothing to undo");
      return;
    }

    replaceUndoStack(undoStackRef.current.slice(0, -1));
    replaceRedoStack([historyCurrentRef.current, ...redoStackRef.current].slice(0, HISTORY_LIMIT));
    applyHistorySnapshot(previousEntry.snapshot, "Undo applied");
  }, [applyHistorySnapshot, replaceRedoStack, replaceUndoStack]);

  const handleRedo = useCallback(() => {
    const nextEntry = redoStackRef.current[0];
    if (!nextEntry) {
      setStatusMessage("Nothing to redo");
      return;
    }

    replaceUndoStack([...undoStackRef.current, historyCurrentRef.current].slice(-HISTORY_LIMIT));
    replaceRedoStack(redoStackRef.current.slice(1));
    applyHistorySnapshot(nextEntry.snapshot, "Redo applied");
  }, [applyHistorySnapshot, replaceRedoStack, replaceUndoStack]);

  const validation = useMemo(() => validateDesign(nodes, edges, settings), [nodes, edges, settings]);
  const scenarioDesignKey = useMemo(() => JSON.stringify({
    nodes: nodes.map((node) => ({ id: node.id, type: node.data.componentType, properties: node.data.properties })),
    edges: edges.map((edge) => ({ source: edge.source, sourceHandle: edge.sourceHandle, target: edge.target, targetHandle: edge.targetHandle })),
    settings
  }), [nodes, edges, settings]);
  const currentScenarioRunResult = scenarioRunResult?.designKey === scenarioDesignKey ? scenarioRunResult : null;
  const domainAssessments = useMemo(() => assessEngineeringDomains(nodes, edges, settings), [nodes, edges, settings]);
  const domainSummary = useMemo(() => summarizeEngineeringAssessments(domainAssessments), [domainAssessments]);
  const domainViews = useMemo<EngineeringDomainView[]>(
    () =>
      domainAssessments.map((domain) => ({
        ...domain,
        description:
          domain.id === "electrical-power"
            ? "Confirm voltage, current, protection, grounding, and wire sizing across the complete power path."
            : domain.description,
        shortLabel:
          domain.id === "wiring-buses"
            ? "Wiring & Buses"
            : domain.id === "mechanical-mounting"
              ? "Mechanical"
              : domain.id === "avionics-sensors"
                ? "Avionics"
                : domain.id === "communications"
                  ? "Comms"
                  : domain.label,
        checks: domain.checks.map((check) => ({
          ...check,
          recommendation: check.passed ? undefined : check.description
        }))
      })),
    [domainAssessments]
  );
  const activeDomainView = domainViews.find((domain) => domain.id === activeDomain) ?? domainViews[0]!;
  const validationReviewIssues = useMemo<ReviewIssue[]>(() => validation.issues.map((issue) => ({
    ...issue, key: `validation:${issue.id}`, source: "Validation"
  })), [validation]);
  const acceptanceReviewIssues = useMemo<ReviewIssue[]>(() => domainViews.flatMap((domain) =>
    domain.checks.filter((check) => !check.passed).map((check) => ({
      key: `acceptance:${domain.id}:${check.id}`, source: `${domain.label} · Acceptance check`,
      title: check.label, message: check.detail, severity: check.severity ?? "warning",
      nodeIds: check.nodeIds, edgeIds: check.edgeIds, recommendation: check.recommendation
    }))), [domainViews]);
  const reviewedIssue = [...validationReviewIssues, ...acceptanceReviewIssues].find((issue) => issue.key === reviewSelection?.key);
  const statusDomain = domainViews.find((domain) => domain.id === checkStatusScope);
  const currentCheckStatus = checkStatusScope === "scenario" && !currentScenarioRunResult
    ? "Design changed since the last scenario run. Run scenario checks again."
    : checkStatusScope === "all"
    ? `Current design: ${validation.counts.error} validation errors; ${domainSummary.completed}/${domainSummary.total} acceptance checks passed`
    : statusDomain ? `${statusDomain.label}: ${statusDomain.completed}/${statusDomain.total} acceptance checks passed${statusDomain.completed < statusDomain.total ? `; ${statusDomain.total - statusDomain.completed} need attention` : "; all passed"}` : statusMessage;

  const clearSelection = useCallback(() => {
    setNodes((currentNodes) => currentNodes.map((node): DesignNode => ({ ...node, selected: false })));
    setEdges((currentEdges) => currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false })));
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setContextMenu(null);
  }, []);

  const selectNode = useCallback(
    (nodeId: string) => {
      const node = nodes.find((candidate) => candidate.id === nodeId);
      setNodes((currentNodes) => currentNodes.map((candidate): DesignNode => ({ ...candidate, selected: candidate.id === nodeId })));
      setEdges((currentEdges) => currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false })));
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);
      setTab("inspector");
      setRightPanelMode("tools");
      setStatusMessage(node ? `${node.data.label} selected` : "Component selected");
    },
    [nodes]
  );

  const selectEdge = useCallback(
    (edgeId: string) => {
      const edge = edges.find((candidate) => candidate.id === edgeId);
      setEdges((currentEdges) => currentEdges.map((candidate): DesignEdge => ({ ...candidate, selected: candidate.id === edgeId })));
      setNodes((currentNodes) => currentNodes.map((node): DesignNode => ({ ...node, selected: false })));
      setSelectedEdgeId(edgeId);
      setSelectedNodeId(null);
      setTab("inspector");
      setRightPanelMode("tools");
      setStatusMessage(edge ? `${connectionDetails(edge, nodes).label} connection selected` : "Connection selected");
    },
    [edges, nodes]
  );

  const editNode = useCallback((nodeId: string) => { selectNode(nodeId); setCompactPane("inspector"); }, [selectNode]);

  const nodeIssueMap = useMemo(() => {
    const map = new Map<string, "error" | "warning" | "ok">();
    for (const node of nodes) {
      map.set(node.id, "ok");
    }
    for (const issue of validation.issues) {
      for (const nodeId of issue.nodeIds ?? []) {
        const current = map.get(nodeId);
        if (issue.severity === "error") {
          map.set(nodeId, "error");
        } else if (issue.severity === "warning" && current !== "error") {
          map.set(nodeId, "warning");
        }
      }
    }
    return map;
  }, [nodes, validation.issues]);

  const visibleNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        selected: node.id === selectedNodeId || node.selected,
        data: {
          ...node.data,
          health: nodeIssueMap.get(node.id) ?? "ok",
          onEdit: () => editNode(node.id)
        }
      })),
    [editNode, nodeIssueMap, nodes, selectedNodeId]
  );

  const edgeIssueMap = useMemo(() => {
    const map = new Map<string, "error" | "warning">();
    for (const issue of validation.issues) {
      for (const edgeId of issue.edgeIds ?? []) {
        if (issue.severity === "error") {
          map.set(edgeId, "error");
        } else if (!map.has(edgeId)) {
          map.set(edgeId, "warning");
        }
      }
    }
    return map;
  }, [validation.issues]);

  const edgeIssueMessageMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const issue of validation.issues) {
      for (const edgeId of issue.edgeIds ?? []) {
        const messages = map.get(edgeId) ?? [];
        messages.push(`${issue.title}: ${issue.message}`);
        map.set(edgeId, messages);
      }
    }
    return map;
  }, [validation.issues]);

  const visibleEdges = useMemo(
    () =>
      edges.map((edge) => {
        const signal = signalForEdge(edge, nodes);
        const issue = edgeIssueMap.get(edge.id);
        const issueMessages = edgeIssueMessageMap.get(edge.id) ?? [];
        const color = issue === "error" ? "#dc2626" : issue === "warning" ? "#c2410c" : signal ? signalColors[signal] : "#8ca0a5";
        const displayEdge = { ...edge, data: { ...edge.data, signal, issues: issueMessages } };
        const details = connectionDetails(displayEdge, nodes);
        return {
          ...edge,
          ariaLabel: connectionTooltip(displayEdge, nodes),
          data: displayEdge.data,
          focusable: true,
          interactionWidth: 26,
          label: details.label,
          labelBgBorderRadius: 6,
          labelBgPadding: [5, 3] as [number, number],
          labelBgStyle: { fill: issue ? "#fff7ed" : "#ffffff", fillOpacity: 0.94 },
          labelShowBg: true,
          labelStyle: { fill: color, fontSize: 10, fontWeight: 900 },
          markerEnd: { type: MarkerType.ArrowClosed, color },
          reconnectable: true,
          selectable: true,
          selected: edge.id === selectedEdgeId || edge.selected,
          style: { ...edge.style, stroke: color },
          className: [signal ? `edge-signal-${signal}` : undefined, issue ? `edge-${issue}` : undefined].filter(Boolean).join(" ") || undefined
        };
      }),
    [edgeIssueMap, edgeIssueMessageMap, edges, nodes, selectedEdgeId]
  );
  const canvasSignals = useMemo(
    () => SIGNAL_KINDS.filter((signal) => visibleEdges.some((edge) => edge.data?.signal === signal)),
    [visibleEdges]
  );

  const selectedNode = nodes.find((node) => node.id === selectedNodeId);
  const selectedEdge = selectedEdgeId ? edges.find((edge) => edge.id === selectedEdgeId) ?? null : null;
  const selectedEdgeDetails = selectedEdge
    ? connectionDetails(
        {
          ...selectedEdge,
          data: {
            ...selectedEdge.data,
            signal: signalForEdge(selectedEdge, nodes),
            issues: edgeIssueMessageMap.get(selectedEdge.id) ?? []
          }
        },
        nodes
      )
    : null;
  const hoveredEdge = hoveredConnection
    ? visibleEdges.find((edge) => edge.id === hoveredConnection.edgeId) ?? edges.find((edge) => edge.id === hoveredConnection.edgeId) ?? null
    : null;
  const hoveredEdgeDetails = hoveredEdge ? connectionDetails(hoveredEdge, nodes) : null;
  const hoveredTooltipPosition = hoveredConnection ? anchoredLayerPosition(hoveredConnection, 280, 142, 12) : null;
  const selectedDefinition = selectedNode ? getComponentDefinition(selectedNode.data.componentType) : null;
  const firmwareTargetNode =
    selectedNode?.data.componentType === "flight-controller"
      ? selectedNode
      : nodes.find((node) => node.data.componentType === "flight-controller");
  const gcsTargets = useMemo(() => targetDefaults(settings), [settings]);
  const buildGuide = useMemo(() => buildGuideFor(nodes, settings), [nodes, settings]);
  const flightDynamics = useMemo<FlightDynamicsState>(() => {
    const now = Date.now();
    const listener = telemetryStatus?.listener;
    const listenerStartedAt = Date.parse(listener?.startedAt ?? "");
    const vehicles = telemetryStatus?.vehicles ?? [];
    const isRecent = (receivedAt?: string) => {
      const timestamp = Date.parse(receivedAt ?? "");
      return now - timestamp >= 0 && now - timestamp <= 5000 &&
        (!Number.isFinite(listenerStartedAt) || timestamp >= listenerStartedAt);
    };
    const vehicle = listener?.active ? vehicles.find(({ attitude }) =>
      isRecent(attitude?.receivedAt) && [attitude?.rollDeg, attitude?.pitchDeg, attitude?.yawDeg].every(Number.isFinite)
    ) : undefined;
    const attitude = vehicle?.attitude;
    const hudSample = vehicle?.vfrHud;
    const hud = isRecent(hudSample?.receivedAt) &&
      [hudSample?.airspeedMps, hudSample?.climbMps, hudSample?.throttlePercent].every(Number.isFinite) ? hudSample : undefined;
    return normalizeFlightDynamics({
      source: attitude ? "telemetry" : "concept",
      connected: Boolean(attitude),
      stale: vehicles.length > 0 && !attitude,
      ageMs: attitude?.receivedAt ? now - Date.parse(attitude.receivedAt) : undefined,
      rollDeg: attitude?.rollDeg,
      pitchDeg: attitude?.pitchDeg,
      yawDeg: attitude?.yawDeg,
      hudAvailable: Boolean(hud),
      airspeedMps: hud?.airspeedMps,
      groundspeedMps: hud?.groundspeedMps,
      climbMps: hud?.climbMps,
      throttlePercent: hud?.throttlePercent,
      windSpeedMps: settings.windSpeedMps,
      windGustMps: settings.windGustMps
    });
  }, [settings.windGustMps, settings.windSpeedMps, telemetryStatus]);
  const performanceEstimate = useMemo(() => analyzePerformance(nodes, settings, selectedNode), [nodes, selectedNode, settings]);
  const surveyPlan = useMemo(() => surveyPlanWithDefaults(settings.survey), [settings.survey]);
  const liveVehiclePosition = useMemo(() => {
    for (const vehicle of telemetryStatus?.vehicles ?? []) {
      // 0,0 is reported before the EKF has an origin or the GPS has a fix.
      const fix = vehicle.position?.lat || vehicle.position?.lon ? vehicle.position : vehicle.gps?.fixType && vehicle.gps.fixType >= 3 ? vehicle.gps : undefined;
      if (fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lon) && (fix.lat || fix.lon)) {
        return { lat: fix.lat as number, lon: fix.lon as number, label: `SYS ${vehicle.sysid}` };
      }
    }
    return null;
  }, [telemetryStatus]);
  const batteryAlertSettings = useMemo(() => {
    const pack = nodes.find((node) => node.data.componentType === "battery");
    const metrics = pack ? batteryMetrics(pack.data.properties) : undefined;
    const valid = metrics && !metrics.issues.some((issue) => issue.severity === "error");
    return {
      lowPercent: settings.batteryLowPercent,
      criticalPercent: settings.batteryCriticalPercent,
      lowVoltageV: valid ? metrics.lowVoltageV : undefined,
      criticalVoltageV: valid ? metrics.criticalVoltageV : undefined,
      lowAction: settings.batteryFailsafeAction,
      criticalAction: settings.batteryCriticalAction,
      vehicle: settings.vehicle
    };
  }, [nodes, settings]);
  const wireSuggestions = useMemo(() => autoWireSuggestions(nodes, edges, settings), [edges, nodes, settings]);
  const reviewAutoWireSuggestions = useMemo(() => {
    if (!reviewedIssue) {
      return [];
    }
    return wireSuggestions.filter((wire) => reviewedIssue.portIds?.length
      ? reviewedIssue.portIds.some((port) => (port.nodeId === wire.targetId && port.portId === wire.targetHandle) || (port.nodeId === wire.sourceId && port.portId === wire.sourceHandle))
      : reviewedIssue.nodeIds?.includes(wire.targetId) || reviewedIssue.nodeIds?.includes(wire.sourceId));
  }, [reviewedIssue, wireSuggestions]);
  const reviewAutoFix = useMemo<IssueAutoFixAction | null>(() => {
    if (!reviewedIssue) {
      return null;
    }

    if (reviewAutoWireSuggestions.length > 0) {
      return {
        label: `Auto-fix ${reviewAutoWireSuggestions.length} safe connection${reviewAutoWireSuggestions.length === 1 ? "" : "s"}`,
        description: "Adds only compatible missing wires and preserves existing connections."
      };
    }

    const acceptanceCheck = reviewedIssue.key.match(/^acceptance:[^:]+:(.+)$/)?.[1];
    if (acceptanceCheck === "wire-rating") {
      const affectedHarnessIds = new Set(reviewedIssue.nodeIds ?? []);
      const unratedHarnesses = nodes.filter((node) => node.data.componentType === "wiring-harness" &&
        (affectedHarnessIds.size === 0 || affectedHarnessIds.has(node.id)) &&
        ((!Number.isFinite(Number(node.data.properties.powerWireAwg)) || Number(node.data.properties.powerWireAwg) <= 0) ||
          (!Number.isFinite(Number(node.data.properties.maxCurrentA)) || Number(node.data.properties.maxCurrentA) <= 0)));
      if (unratedHarnesses.length > 0) {
        return {
          label: "Auto-fix wiring ratings",
          description: "Fills missing harness gauge and current values from the catalog baseline; review the values afterward."
        };
      }

      const hasPowerSource = nodes.some((node) => ["power-module", "power-distribution-board", "fuse", "battery"].includes(node.data.componentType) && getPort(node.data.componentType, "power-out"));
      if (!nodes.some((node) => node.data.componentType === "wiring-harness") && hasPowerSource) {
        return {
          label: "Auto-fix wiring harness",
          description: "Adds a rated harness and connects its required power input to an existing power source."
        };
      }
    }

    return null;
  }, [nodes, reviewAutoWireSuggestions, reviewedIssue]);
  const bomRows = useMemo(() => bomRowsFor(nodes), [nodes]);
  const comparisonSummary = useMemo(() => {
    if (!comparisonDesign) {
      return null;
    }
    return {
      name: comparisonDesign.name,
      validationScore: validateDesign(comparisonDesign.nodes, comparisonDesign.edges, comparisonDesign.settings).score,
      estimate: analyzePerformance(comparisonDesign.nodes, comparisonDesign.settings)
    };
  }, [comparisonDesign]);

  const filteredCatalog = useMemo(() => {
    const query = catalogQuery.trim().toLowerCase();
    if (!query) {
      return componentCatalog;
    }
    return componentCatalog.filter(
      (component) =>
        component.name.toLowerCase().includes(query) ||
        component.category.toLowerCase().includes(query) ||
        component.summary.toLowerCase().includes(query)
    );
  }, [catalogQuery]);

  const filteredCustomComponents = useMemo(() => {
    const query = catalogQuery.trim().toLowerCase();
    if (!query) {
      return customComponents;
    }
    return customComponents.filter(
      (component) =>
        component.name.toLowerCase().includes(query) ||
        component.baseType.toLowerCase().includes(query) ||
        String(component.summary ?? "").toLowerCase().includes(query)
    );
  }, [catalogQuery, customComponents]);

  const filteredProductTemplates = useMemo(() => {
    const query = catalogQuery.trim().toLowerCase();
    if (!query) {
      return productTemplates;
    }
    return productTemplates.filter(
      (component) =>
        component.name.toLowerCase().includes(query) ||
        component.baseType.toLowerCase().includes(query) ||
        String(component.summary ?? "").toLowerCase().includes(query)
    );
  }, [catalogQuery]);

  const onNodesChange = useCallback(
    (changes: NodeChange<DesignNode>[]) => {
      const removedNodeIds: string[] = [];
      let selectedNodeChange: string | null = null;

      for (const change of changes) {
        if (change.type === "select" && change.selected) {
          selectedNodeChange = change.id;
        }
        if (change.type === "remove") {
          removedNodeIds.push(change.id);
        }
      }

      setNodes((currentNodes) => applyNodeChanges(changes, currentNodes));

      if (selectedNodeChange) {
        setSelectedNodeId(selectedNodeChange);
        setSelectedEdgeId(null);
        setEdges((currentEdges) => currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false })));
        setTab("inspector");
        setRightPanelMode("tools");
        setContextMenu(null);
      }

      if (removedNodeIds.length > 0) {
        const removed = new Set(removedNodeIds);
        setEdges((currentEdges) => currentEdges.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target)));
        setSelectedNodeId((currentSelectedId) => (currentSelectedId && removed.has(currentSelectedId) ? null : currentSelectedId));
        setSelectedEdgeId((currentSelectedId) => {
          const selectedEdgeWasRemoved = currentSelectedId
            ? edges.some((edge) => edge.id === currentSelectedId && (removed.has(edge.source) || removed.has(edge.target)))
            : false;
          return selectedEdgeWasRemoved ? null : currentSelectedId;
        });
      }
    },
    [edges, setEdges, setNodes]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange<DesignEdge>[]) => {
      const removedEdgeIds: string[] = [];
      let selectedEdgeChange: string | null = null;

      for (const change of changes) {
        if (change.type === "select" && change.selected) {
          selectedEdgeChange = change.id;
        }
        if (change.type === "remove") {
          removedEdgeIds.push(change.id);
        }
      }

      setEdges((currentEdges) => applyEdgeChanges(changes, currentEdges));

      if (selectedEdgeChange) {
        setSelectedEdgeId(selectedEdgeChange);
        setSelectedNodeId(null);
        setNodes((currentNodes) => currentNodes.map((node): DesignNode => ({ ...node, selected: false })));
        setTab("inspector");
        setRightPanelMode("tools");
        setContextMenu(null);
      }

      if (removedEdgeIds.length > 0) {
        const removed = new Set(removedEdgeIds);
        setSelectedEdgeId((currentSelectedId) => (currentSelectedId && removed.has(currentSelectedId) ? null : currentSelectedId));
      }
    },
    [setEdges, setNodes]
  );

  const isValidConnection = useCallback((connection: Connection | DesignEdge) => checkPortConnection(connection, nodes).valid, [nodes]);

  const onConnect = useCallback(
    (connection: Connection) => {
      const portCheck = checkPortConnection(connection, nodes);
      if (!portCheck.valid) {
        setStatusMessage(portCheck.message);
        return;
      }

      if (edges.some((edge) => sameConnection(edge, connection))) {
        setStatusMessage("Connection already exists");
        return;
      }

      const candidate: DesignEdge = {
        ...connection,
        id: `edge-${crypto.randomUUID()}`,
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed },
        selected: true,
        data: {
          signal: signalForEdge(connection as DesignEdge, nodes)
        }
      };
      const nextValidation = validateDesign(nodes, [...edges, candidate], settings);
      const blocking = nextValidation.issues.find(
        (issue) => issue.severity === "error" && issue.edgeIds?.includes(candidate.id)
      );

      if (blocking) {
        setStatusMessage(blocking.message);
        return;
      }

      setEdges((currentEdges) => addEdge(candidate, currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false }))));
      setNodes((currentNodes) => currentNodes.map((node): DesignNode => ({ ...node, selected: false })));
      setSelectedEdgeId(candidate.id);
      setSelectedNodeId(null);
      setTab("inspector");
      setStatusMessage("Connection added");
    },
    [edges, nodes, settings]
  );

  const onReconnect = useCallback(
    (oldEdge: DesignEdge, connection: Connection) => {
      const portCheck = checkPortConnection(connection, nodes);
      if (!portCheck.valid) {
        setStatusMessage(portCheck.message);
        return;
      }

      if (edges.some((edge) => edge.id !== oldEdge.id && sameConnection(edge, connection))) {
        setStatusMessage("Connection already exists");
        return;
      }

      const candidate: DesignEdge = {
        ...oldEdge,
        source: connection.source,
        sourceHandle: connection.sourceHandle,
        target: connection.target,
        targetHandle: connection.targetHandle,
        data: {
          ...oldEdge.data,
          signal: signalForEdge({ ...oldEdge, ...connection } as DesignEdge, nodes)
        }
      };
      const nextEdges = edges.map((edge) => (edge.id === oldEdge.id ? candidate : edge));
      const nextValidation = validateDesign(nodes, nextEdges, settings);
      const blocking = nextValidation.issues.find((issue) => issue.severity === "error" && issue.edgeIds?.includes(oldEdge.id));

      if (blocking) {
        setStatusMessage(blocking.message);
        return;
      }

      setEdges((currentEdges) =>
        reconnectEdge(oldEdge, connection, currentEdges, { shouldReplaceId: false }).map((edge): DesignEdge =>
          edge.id === oldEdge.id
            ? {
                ...edge,
                selected: true,
                data: {
                  ...edge.data,
                  signal: signalForEdge(edge, nodes)
                }
              }
            : { ...edge, selected: false }
        )
      );
      setNodes((currentNodes) => currentNodes.map((node): DesignNode => ({ ...node, selected: false })));
      setSelectedEdgeId(oldEdge.id);
      setSelectedNodeId(null);
      setTab("inspector");
      setStatusMessage("Connection reconnected");
    },
    [edges, nodes, settings]
  );

  const addComponent = (definition: ComponentDefinition) => {
    const limit = componentLimitStatus(definition.type, nodes, settings);
    if (!limit.allowed) {
      setStatusMessage(limit.message ?? `${definition.name} limit reached`);
      return;
    }

    const node: DesignNode = {
      ...createComponentNode(definition.type, nodes.length),
      position: findOpenNodePosition(nodes, definition.type),
      selected: true
    };
    setNodes((currentNodes) => [...currentNodes.map((currentNode): DesignNode => ({ ...currentNode, selected: false })), node]);
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setContextMenu(null);
    setTab("inspector");
    setStatusMessage(`${definition.name} added`);
    window.setTimeout(() => {
      void fitView({ nodes: [{ id: node.id }], duration: canvasMotionDuration(450), padding: 0.75, maxZoom: 1.05 });
    }, 50);
  };

  const addCustomComponent = (template: CustomComponentTemplate) => {
    let definition: ComponentDefinition;
    try {
      definition = getComponentDefinition(template.baseType);
    } catch {
      setStatusMessage(`${template.name} uses a component type that is no longer available`);
      return;
    }

    const limit = componentLimitStatus(definition.type, nodes, settings);
    if (!limit.allowed) {
      setStatusMessage(limit.message ?? `${definition.name} limit reached`);
      return;
    }

    const node: DesignNode = {
      ...createComponentNode(definition.type, nodes.length),
      position: findOpenNodePosition(nodes, definition.type),
      selected: true,
      data: {
        componentType: definition.type,
        label: template.name,
        properties: {
          ...defaultPropertiesForComponent(definition.type),
          ...template.properties
        }
      }
    };

    setNodes((currentNodes) => [...currentNodes.map((currentNode): DesignNode => ({ ...currentNode, selected: false })), node]);
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setContextMenu(null);
    setTab("inspector");
    setStatusMessage(`${template.name} added`);
    window.setTimeout(() => {
      void fitView({ nodes: [{ id: node.id }], duration: canvasMotionDuration(450), padding: 0.75, maxZoom: 1.05 });
    }, 50);
  };

  const handleSaveSelectedAsCustom = async () => {
    if (!selectedNode || !selectedDefinition) {
      setStatusMessage("Select a component before saving to the library");
      return;
    }

    try {
      const result = await saveCustomComponent({
        name: selectedNode.data.label,
        baseType: selectedNode.data.componentType,
        category: selectedDefinition.category,
        summary: `Saved ${selectedDefinition.name} template`,
        properties: selectedNode.data.properties
      });
      setCustomComponents((current) => [result.component, ...current.filter((component) => component.id !== result.component.id)]);
      setStatusMessage(`${result.component.name} saved to custom library`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not save custom component");
    }
  };

  const handleDeleteCustomComponent = async (component: CustomComponentTemplate) => {
    if (!component.id) {
      return;
    }

    try {
      await deleteCustomComponent(component.id);
      setCustomComponents((current) => current.filter((entry) => entry.id !== component.id));
      setStatusMessage(`${component.name} removed from custom library`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not remove custom component");
    }
  };

  const addGuideComponent = () => {
    if (!buildGuide.next) {
      setStatusMessage("Guided sequence complete");
      return;
    }
    addComponent(buildGuide.next.definition);
  };

  const applyAutoWireSuggestions = (suggestions = wireSuggestions) => {
    if (suggestions.length === 0) {
      setStatusMessage("No safe auto-wire suggestions available");
      return;
    }

    const nextEdges = suggestions.map((suggestion): DesignEdge => ({
      id: `edge-${crypto.randomUUID()}`,
      source: suggestion.sourceId,
      sourceHandle: suggestion.sourceHandle,
      target: suggestion.targetId,
      targetHandle: suggestion.targetHandle,
      type: "smoothstep",
      markerEnd: { type: MarkerType.ArrowClosed },
      data: { signal: suggestion.signal }
    }));

    setEdges((currentEdges) => [...currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false })), ...nextEdges]);
    setSelectedEdgeId(nextEdges.at(-1)?.id ?? null);
    setSelectedNodeId(null);
    setTab("validation");
    setStatusMessage(`${nextEdges.length} connection${nextEdges.length === 1 ? "" : "s"} added by Auto-Wire`);
  };

  const handleAutoFixReviewIssue = () => {
    if (!reviewedIssue || !reviewAutoFix) {
      setStatusMessage("No safe automatic repair is available for this issue");
      return;
    }

    if (reviewAutoWireSuggestions.length > 0) {
      applyAutoWireSuggestions(reviewAutoWireSuggestions);
      setCheckStatusScope("all");
      return;
    }

    const acceptanceCheck = reviewedIssue.key.match(/^acceptance:[^:]+:(.+)$/)?.[1];
    if (acceptanceCheck !== "wire-rating") {
      setStatusMessage("This issue still needs an engineering decision");
      return;
    }

    const affectedHarnessIds = new Set(reviewedIssue.nodeIds ?? []);
    const harnesses = nodes.filter((node) => node.data.componentType === "wiring-harness");
    const unratedHarnesses = harnesses.filter((node) =>
      (affectedHarnessIds.size === 0 || affectedHarnessIds.has(node.id)) &&
      ((!Number.isFinite(Number(node.data.properties.powerWireAwg)) || Number(node.data.properties.powerWireAwg) <= 0) ||
        (!Number.isFinite(Number(node.data.properties.maxCurrentA)) || Number(node.data.properties.maxCurrentA) <= 0))
    );
    const harnessDefaults = defaultPropertiesForComponent("wiring-harness");

    if (unratedHarnesses.length > 0) {
      const affectedIds = new Set(unratedHarnesses.map((node) => node.id));
      setNodes((currentNodes) => currentNodes.map((node): DesignNode => {
        if (!affectedIds.has(node.id)) {
          return node;
        }
        const powerWireAwg = Number.isFinite(Number(node.data.properties.powerWireAwg)) && Number(node.data.properties.powerWireAwg) > 0
          ? node.data.properties.powerWireAwg
          : harnessDefaults.powerWireAwg;
        const maxCurrentA = Number.isFinite(Number(node.data.properties.maxCurrentA)) && Number(node.data.properties.maxCurrentA) > 0
          ? node.data.properties.maxCurrentA
          : harnessDefaults.maxCurrentA;
        return {
          ...node,
          data: {
            ...node.data,
            properties: { ...node.data.properties, powerWireAwg, maxCurrentA }
          }
        };
      }));
      setSelectedNodeId(unratedHarnesses[0]?.id ?? null);
      setSelectedEdgeId(null);
      setTab("inspector");
      setCheckStatusScope("all");
      setStatusMessage(`${unratedHarnesses.length} harness rating${unratedHarnesses.length === 1 ? "" : "s"} filled from the catalog baseline`);
      return;
    }

    if (harnesses.length === 0) {
      const source = ["power-module", "power-distribution-board", "fuse", "battery"]
        .map((type) => nodes.find((node) => node.data.componentType === type && getPort(type, "power-out")))
        .find((node): node is DesignNode => Boolean(node));
      if (!source) {
        setStatusMessage("Add a power source before auto-fixing the wiring harness");
        return;
      }

      const harness: DesignNode = {
        ...createComponentNode("wiring-harness", nodes.length),
        position: findOpenNodePosition(nodes, "wiring-harness"),
        selected: true,
        data: {
          componentType: "wiring-harness",
          label: "Auto-rated Wiring Harness",
          properties: harnessDefaults
        }
      };
      const powerEdge: DesignEdge = {
        id: `edge-${crypto.randomUUID()}`,
        source: source.id,
        sourceHandle: "power-out",
        target: harness.id,
        targetHandle: "power-in",
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed },
        data: { signal: "power" }
      };
      setNodes((currentNodes) => [...currentNodes.map((node): DesignNode => ({ ...node, selected: false })), harness]);
      setEdges((currentEdges) => [...currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false })), powerEdge]);
      setSelectedNodeId(harness.id);
      setSelectedEdgeId(null);
      setContextMenu(null);
      setTab("inspector");
      setCheckStatusScope("all");
      setStatusMessage("Rated wiring harness added and connected to the power source");
    }
  };

  const updateFrameSetting = (frame: string) => {
    const normalizedFrame = normalizeAirframeValue(frame);
    const dimensions = airframeOption(normalizedFrame).dimensions;
    const nextVehicle = vehicleForAirframe(normalizedFrame);
    const nextSettings = { ...settings, vehicle: nextVehicle, frame: normalizedFrame };
    const frameUpdatedNodes = nodes.map((node) =>
      node.data.componentType === "frame"
        ? {
            ...node,
            data: {
              ...node.data,
              label: node.data.label === airframeLabel(settings.frame) || node.data.label === "Airframe" ? airframeLabel(normalizedFrame) : node.data.label,
              properties: {
                ...node.data.properties,
                ...(dimensions ? { spanMm: dimensions.spanM * 1000, lengthMm: dimensions.lengthM * 1000, heightMm: dimensions.heightM * 1000 } : {}),
                layout: normalizedFrame
              }
            }
          }
        : node.data.componentType === "flight-controller"
          ? {
              ...node,
              data: {
                ...node.data,
                properties: { ...node.data.properties, firmware: nextVehicle }
              }
            }
          : node
    );
    const trimmed = trimPropulsionForAirframe(frameUpdatedNodes, nextSettings);
    const removed = new Set(trimmed.removedIds);
    const removedNodes = frameUpdatedNodes.filter((node) => removed.has(node.id));

    setSettings(nextSettings);
    setNodes(trimmed.nodes);
    setEdges((currentEdges) => currentEdges.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target)));
    setSelectedNodeId((currentSelectedId) => (currentSelectedId && removed.has(currentSelectedId) ? null : currentSelectedId));
    setSelectedEdgeId((currentSelectedId) => {
      if (!currentSelectedId) {
        return null;
      }
      const selectedEdgeWasRemoved = edges.some((edge) => edge.id === currentSelectedId && (removed.has(edge.source) || removed.has(edge.target)));
      return selectedEdgeWasRemoved ? null : currentSelectedId;
    });
    setStatusMessage(propulsionTrimMessage(removedNodes, normalizedFrame));
  };

  const updateVehicleSetting = (vehicle: SimulationSettings["vehicle"]) => {
    const compatibleFrames = airframesForVehicle(vehicle);
    const frame = compatibleFrames.some((candidate) => candidate.value === settings.frame)
      ? settings.frame
      : compatibleFrames[0]?.value ?? "quad-x";
    updateFrameSetting(frame);
  };

  const updateSelectedProperty = (key: string, value: string | number | boolean) => {
    if (!selectedNode) {
      return;
    }

    if (selectedNode.data.componentType === "frame" && key === "layout" && typeof value === "string") {
      updateFrameSetting(value);
      return;
    }

    const normalizedValue =
      selectedNode.data.componentType === "frame" && key === "layout" && typeof value === "string" ? normalizeAirframeValue(value) : value;

    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === selectedNode.id
          ? {
              ...node,
              data: {
                ...node.data,
                properties: {
                  ...node.data.properties,
                  [key]: normalizedValue
                }
              }
            }
          : node
      )
    );
  };

  const applyBatteryPreset = (preset: (typeof productTemplates)[number]) => {
    if (!selectedNode || selectedNode.data.componentType !== "battery") return;
    const defaults = defaultPropertiesForComponent("battery");
    setNodes((currentNodes) => currentNodes.map((node) => node.id === selectedNode.id
      ? { ...node, data: { ...node.data, label: preset.name, properties: { ...defaults, ...preset.properties } } }
      : node));
    setStatusMessage(`${preset.name} applied; engineering checks and battery thresholds recalculated. Restart SITL to apply the replacement pack.`);
  };

  const updateSelectedLabel = (label: string) => {
    if (!selectedNode) {
      return;
    }

    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === selectedNode.id
          ? {
              ...node,
              data: {
                ...node.data,
                label
              }
            }
          : node
      )
    );
  };

  const updateSelectedPosition = (axis: "x" | "y", value: number) => {
    if (!selectedNode || Number.isNaN(value)) {
      return;
    }

    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === selectedNode.id
          ? {
              ...node,
              position: {
                ...node.position,
                [axis]: value
              }
            }
          : node
      )
    );
  };

  const handleThreeTransformChange = (nodeId: string, transform?: ThreeTransform) => {
    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              presentation3d: transform
                ? {
                    position: { ...transform.position },
                    rotation: { ...transform.rotation },
                    scale: { ...transform.scale }
                  }
                : undefined
            }
          : node
      )
    );
    setStatusMessage(transform ? "3D transform saved in the workspace" : "3D transform returned to deterministic automatic layout");
  };

  const handleFirmwareAttach = (firmware: FirmwareRecord) => {
    const targetId = firmware.selectedNode.nodeId;
    if (!targetId) {
      return;
    }
    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === targetId
          ? {
              ...node,
              data: {
                ...node.data,
                firmware: {
                  id: firmware.id,
                  originalName: firmware.originalName,
                  sha256: firmware.sha256,
                  byteSize: firmware.byteSize,
                  uploadedAt: firmware.uploadedAt,
                  compatibilityStatus: firmware.compatibility.status
                }
              }
            }
          : node
      )
    );
  };

  const handleFirmwareDetach = (firmwareId: string) => {
    setNodes((currentNodes) => currentNodes.map((node) =>
      node.data.firmware?.id === firmwareId
        ? { ...node, data: { ...node.data, firmware: undefined } }
        : node
    ));
  };

  const handleTracePacketSelected = (event: TelemetryTraceEvent) => {
    const flightController = nodes.find((node) => node.data.componentType === "flight-controller");
    if (!flightController) {
      return;
    }
    setNodes((currentNodes) =>
      currentNodes.map((node): DesignNode => ({
        ...node,
        selected: node.id === flightController.id
      }))
    );
    setEdges((currentEdges) => currentEdges.map((edge): DesignEdge => ({ ...edge, selected: false })));
    setSelectedNodeId(flightController.id);
    setSelectedEdgeId(null);
    setStatusMessage(`${event.messageName} selected · ${flightController.data.label} is the workspace inspection target; SYS ${event.systemId} is not a verified component mapping`);
  };

  const focusSelectedNode = () => {
    if (!selectedNode) {
      return;
    }

    void fitView({ nodes: [{ id: selectedNode.id }], duration: canvasMotionDuration(350), padding: 0.75, maxZoom: 1.05 });
    setStatusMessage(`${selectedNode.data.label} centered`);
  };

  const duplicateSelectedNode = () => {
    if (!selectedNode) {
      return;
    }

    const limit = componentLimitStatus(selectedNode.data.componentType, nodes, settings);
    if (!limit.allowed) {
      setStatusMessage(limit.message ?? "Component limit reached");
      return;
    }

    const duplicate: DesignNode = {
      id: `${selectedNode.data.componentType}-${crypto.randomUUID()}`,
      type: "componentNode",
      position: findOpenNodePosition(nodes, selectedNode.data.componentType, {
        x: selectedNode.position.x + NODE_CARD_WIDTH + NODE_PLACEMENT_GAP,
        y: selectedNode.position.y
      }),
      data: {
        componentType: selectedNode.data.componentType,
        label: `${selectedNode.data.label} copy`,
        properties: { ...selectedNode.data.properties }
      },
      selected: true
    };

    setNodes((currentNodes) => [...currentNodes.map((node): DesignNode => ({ ...node, selected: false })), duplicate]);
    setSelectedNodeId(duplicate.id);
    setSelectedEdgeId(null);
    setContextMenu(null);
    setTab("inspector");
    setStatusMessage("Component duplicated");
    window.setTimeout(() => {
      void fitView({ nodes: [{ id: duplicate.id }], duration: canvasMotionDuration(350), padding: 0.75, maxZoom: 1.05 });
    }, 50);
  };

  const removeSelectedNode = () => {
    if (!selectedNode) {
      return;
    }
    setNodes((currentNodes) => currentNodes.filter((node) => node.id !== selectedNode.id));
    setEdges((currentEdges) => currentEdges.filter((edge) => edge.source !== selectedNode.id && edge.target !== selectedNode.id));
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setContextMenu(null);
    setStatusMessage("Component removed");
  };

  const removeSelectedEdge = () => {
    if (!selectedEdge) {
      return;
    }

    setEdges((currentEdges) => currentEdges.filter((edge) => edge.id !== selectedEdge.id));
    setSelectedEdgeId(null);
    setContextMenu(null);
    setStatusMessage("Connection removed");
  };

  const focusNodeById = (nodeId: string) => {
    const node = nodes.find((candidate) => candidate.id === nodeId);
    if (!node) {
      return;
    }

    void fitView({ nodes: [{ id: node.id }], duration: canvasMotionDuration(350), padding: 0.75, maxZoom: 1.05 });
    setStatusMessage(`${node.data.label} centered`);
    setContextMenu(null);
  };

  const currentDesign = () => designFromState(designName, nodes, edges, settings, labSettings, designId);

  const refreshSetupDiagnostics = async () => {
    setSetupChecking(true);
    setStatusMessage("Checking local setup...");
    try {
      const diagnostics = await getSetupDiagnostics(settings.simVehiclePath);
      setSetupDiagnostics(diagnostics);
      setStatusMessage(diagnostics.ready ? "Setup diagnostics ready" : "Setup diagnostics found missing optional or required tools");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Setup diagnostics failed");
    } finally {
      setSetupChecking(false);
    }
  };

  const refreshParamExplanations = async () => {
    try {
      const result = await explainParamFile(currentDesign());
      setParamExplanations(result.explanations);
      setStatusMessage("Parameter explanation refreshed");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not explain parameter file");
    }
  };

  const handleBomCsvDownload = async () => {
    await handleArtifactDownload(buildBomCsvFile, "Bill of materials CSV exported");
  };

  const handleBomHtmlDownload = async () => {
    await handleArtifactDownload(buildBomHtmlFile, "Printable BOM report exported");
  };

  const handleRunScenario = () => {
    const result = scenarioRunFor(nodes, edges, settings, performanceEstimate, validation);
    setScenarioRunResult({ ...result, designKey: scenarioDesignKey });
    setStatusMessage(result.passed ? `${scenarioLabel(settings.testScenario)} scenario checks passed` : `${scenarioLabel(settings.testScenario)} scenario needs attention`);
    setCheckStatusScope("scenario");
  };

  const handleMissionUpload = async (vehicle: TelemetryStatus["vehicles"][number]) => {
    if (missionActionRef.current || missionStatus?.active) return;
    missionActionRef.current = true;
    missionRevisionRef.current += 1;
    setMissionAction("upload");
    try {
      const generatedMission = importedMission ? null : await buildMissionFile(currentDesign());
      const result = await uploadMission(vehicle.sysid, vehicle.compid, importedMission?.text ?? generatedMission!.content);
      setMissionStatus(result.mission);
      setStatusMessage(result.mission.message);
      refreshLogs();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Mission upload failed");
    } finally {
      missionActionRef.current = false;
      missionRevisionRef.current += 1;
      setMissionAction(null);
    }
  };

  const handleMissionDownload = async (vehicle: TelemetryStatus["vehicles"][number]) => {
    if (missionActionRef.current || missionStatus?.active) return;
    missionActionRef.current = true;
    missionRevisionRef.current += 1;
    setMissionAction("download");
    try {
      const result = await downloadMission(vehicle.sysid, vehicle.compid);
      setMissionStatus(result.mission);
      setStatusMessage(result.mission.message);
      refreshLogs();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Mission download failed");
    } finally {
      missionActionRef.current = false;
      missionRevisionRef.current += 1;
      setMissionAction(null);
    }
  };

  const handleSaveDownloadedMission = () => {
    if (!missionStatus?.missionText) {
      setStatusMessage("No downloaded mission is available yet");
      return;
    }
    downloadText(`${safeFileName(designName)}-downloaded.waypoints`, missionStatus.missionText, "text/plain");
    setStatusMessage("Downloaded mission saved");
  };

  const handleComparisonLoadClick = () => {
    comparisonFileInputRef.current?.click();
  };

  const handleComparisonFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Workspace files must be 10 MB or smaller.");
      const payload = JSON.parse(await file.text());
      const loadedDesign = normalizeDesignPayload(payload, file.name.replace(/\.saq$/i, ""));
      setComparisonDesign(loadedDesign);
      setStatusMessage(`${file.name} loaded for comparison`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not load comparison workspace");
    }
  };

  const applyWorkspaceDesign = (design: UavDesign, message: string, fromSavedSnapshot = false) => {
    const normalized = normalizeDesignPayload(design, design.name);
    const id = normalized.id ?? crypto.randomUUID();
    const lab = labSettingsWithDefaults(normalized.lab);
    workspaceGenerationRef.current += 1;

    setReviewSelection(null);
    setDesignId(id);
    setDesignName(normalized.name);
    setNodes(normalized.nodes.map((node): DesignNode => ({ ...node, selected: false })));
    setEdges(normalized.edges.map((edge): DesignEdge => ({ ...edge, selected: false })));
    setSettings(normalized.settings);
    if (!telemetryStatus?.listener.active) setTelemetryPort(normalized.settings.labTelemetryPort ?? 14552);
    setLabSettings(lab);
    setSelectedNodeId(normalized.nodes[0]?.id ?? null);
    setSelectedEdgeId(null);
    setHoveredConnection(null);
    setContextMenu(null);
    setTab("inspector");
    setSitlPlanResult(null);
    setScenarioRunResult(null);
    setImportedMission(null);
    if (fromSavedSnapshot) {
      setSavedWorkspaceKey(createHistoryEntry({ ...normalized, id, lab }).serialized);
    }
    setWorkflowStage("integrate");
    setStatusMessage(message);
    if (normalized.nodes.length > 0) {
      window.setTimeout(() => {
        void fitView({ duration: canvasMotionDuration(450), padding: 0.22, maxZoom: 1.05 });
      }, 50);
    }
  };

  const handleNewSpace = () => {
    setNewMissionWizard({ initialStep: 0 });
    setWorkflowStage("define");
    setStatusMessage("New mission setup opened; the current workspace is unchanged until Create workspace is selected");
  };

  const handleCreateMission = (draft: NewMissionDraft) => {
    applyWorkspaceDesign(createMissionDesign(draft), `${draft.projectName || "Mission"} workspace created with a complete engineering baseline`);
    setNewMissionWizard(null);
    setSidebarView("runbook");
    setRightPanelMode("domain");
    setActiveDomain("electrical-power");
  };

  const handleResetWorkspace = () => {
    applyWorkspaceDesign(createStarterDesign(), "Workspace reset to starter design");
  };

  const handleLoadWorkspaceClick = () => {
    workspaceFileInputRef.current?.click();
  };

  const handleWorkspaceFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Workspace files must be 10 MB or smaller.");
      const payload = JSON.parse(await file.text());
      const loadedDesign = normalizeDesignPayload(payload, file.name.replace(/\.saq$/i, ""));
      applyWorkspaceDesign(loadedDesign, `${file.name} loaded`, true);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not load the selected workspace file");
    }
  };

  const handleSave = async () => {
    // Serialize the file and library writes so a slower save cannot replace a newer revision.
    if (workspaceSavePendingRef.current) return;
    workspaceSavePendingRef.current = true;

    const generation = workspaceGenerationRef.current;
    const design = currentDesign();
    const savedKey = historyEntry.serialized;
    const report = (message: string) => {
      if (workspaceGenerationRef.current === generation) setStatusMessage(message);
    };

    try {
      const fileResult = await saveTextToUserFile(
        `${safeFileName(design.name)}.saq`,
        JSON.stringify(saqWorkspaceFor(design), null, 2),
        "application/vnd.ardupilot-uav-lab.saq+json",
        "ArduPilot UAV Lab workspace"
      );
      if (fileResult === "cancelled") {
        report("Save cancelled");
        return;
      }

      if (workspaceGenerationRef.current === generation) setSavedWorkspaceKey(savedKey);
      report(fileResult === "saved" ? "Workspace saved to selected location" : "Workspace downloaded");

      try {
        await saveDesign(design);
      } catch (error) {
        report(`Workspace file saved, but the local library could not be updated: ${error instanceof Error ? error.message : "API unavailable"}`);
      }
    } catch (error) {
      report(error instanceof Error ? error.message : "Workspace save failed");
    } finally {
      workspaceSavePendingRef.current = false;
    }
  };

  const handleJsonDownload = async () => {
    try {
      const result = await saveTextToUserFile(
        `${safeFileName(designName)}.uav.json`,
        JSON.stringify(currentDesign(), null, 2),
        "application/json",
        "UAV design JSON"
      );
      setStatusMessage(result === "saved" ? "Design JSON saved to selected location" : result === "downloaded" ? "Design JSON downloaded" : "Export cancelled");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Design JSON export failed");
    }
  };

  const handleParamsDownload = async () => {
    try {
      const design = currentDesign();
      const result = await saveGeneratedTextToUserFile(`${safeFileName(design.name)}.param`, "text/plain", "ArduPilot parameter file", async () => {
        const artifact = await buildParamFile(design);
        return artifact.content;
      });
      setStatusMessage(
        result === "saved" ? "ArduPilot parameter file saved to selected location" : result === "downloaded" ? "ArduPilot parameter file downloaded" : "Export cancelled"
      );
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Parameter export failed");
    }
  };

  const handleArtifactDownload = async (builder: (design: UavDesign) => Promise<ArtifactResult>, message: string) => {
    try {
      downloadArtifact(await builder(currentDesign()));
      setStatusMessage(message);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Export failed");
    }
  };

  const handleBundleDownload = async () => {
    try {
      const bundle = await buildSimulatorBundle(currentDesign());
      downloadBlob(bundle.fileName, bundle.blob);
      setStatusMessage("Simulator export bundle downloaded");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Bundle export failed");
    }
  };

  const handleCompileGazeboPlugins = async () => {
    setGazeboCompiling(true);
    setStatusMessage("Preparing Gazebo plugin build...");
    try {
      const result = await compileGazeboPlugins(currentDesign());
      setGazeboCompileResult(result);
      setGazeboStatus(result.status);
      setStatusMessage(result.message);
      refreshLogs();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Gazebo plugin compilation failed");
    } finally {
      setGazeboCompiling(false);
    }
  };

  const handleRefreshGazeboStatus = async () => {
    setStatusMessage("Checking Gazebo installations...");
    try {
      const status = await getGazeboStatus();
      setGazeboStatus(status);
      setStatusMessage(status.selected ? `${status.selected.label} is ready` : status.notes[0] ?? "No Gazebo installation detected");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Gazebo check failed");
    }
  };

  const handleMavlinkCommand = async (command: MavlinkCommandRequest) => {
    const result = await sendMavlinkCommand(command);
    setStatusMessage(result.message);
    refreshLogs();
  };

  const handleMissionImportClick = () => {
    missionFileInputRef.current?.click();
  };

  const handleMissionFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      if (file.size > MAX_MISSION_FILE_BYTES) throw new Error("Mission file must be no larger than 2 MiB.");
      const content = await file.text();
      const items = parseMissionText(content);
      const distanceKm = missionDistanceKm(items);
      if (distanceKm !== null) setSettings((currentSettings) => ({
        ...currentSettings, missionDistanceKm: Math.round(distanceKm * 100) / 100
      }));
      setImportedMission({ text: content, name: file.name, itemCount: items.length, distanceKm });
      setStatusMessage(`${file.name} imported (${items.length} items); ${items.length === 0 ? "uploading clears the vehicle route" : distanceKm === null ? "local route distance unavailable" : `estimated horizontal distance ${distanceKm.toFixed(2)} km`}`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not import mission");
    }
  };

  const handleUseSurveyMission = (text: string, result: SurveyPlanResult) => {
    try {
      // The shared parser guarantees the upload path accepts the generated file.
      const items = parseMissionText(text);
      const distanceKm = Math.round(result.routeLengthM / 10) / 100;
      setSettings((currentSettings) => ({ ...currentSettings, missionDistanceKm: distanceKm, missionAltitudeM: result.plan.altitudeM }));
      setImportedMission({ text, name: `${safeFileName(designName)}-survey.waypoints`, itemCount: items.length, distanceKm, source: "survey" });
      setStatusMessage(`Survey selected for the next mission upload (${items.length} items, ${distanceKm.toFixed(2)} km route)`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not use the survey route");
    }
  };

  const handleStartTelemetry = async () => {
    try {
      const status = await startTelemetryListener(telemetryPort, telemetryHost);
      setTelemetryStatus(status);
      setTelemetryPort(status.listener.port);
      setTelemetryHost(status.listener.host);
      setStatusMessage(`MAVLink telemetry reader listening on UDP ${status.listener.port}`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not start telemetry reader");
    }
  };

  const handleStopTelemetry = async () => {
    try {
      const status = await stopTelemetryListener();
      setTelemetryStatus(status);
      setTelemetryHost(status.listener.host);
      setStatusMessage("MAVLink telemetry reader stopped");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not stop telemetry reader");
    }
  };

  const handleClearLogs = async () => {
    try {
      await clearLogs();
      setLogs([]);
      setStatusMessage("Logs cleared");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not clear logs");
    }
  };

  const handleAutoConnectTelemetry = async () => {
    try {
      const status = await startTelemetryListener(telemetryPort, "0.0.0.0");
      setTelemetryStatus(status);
      setTelemetryPort(status.listener.port);
      setTelemetryHost(status.listener.host);
      setStatusMessage(`Auto-connected MAVLink UDP listener on ${status.listener.host}:${status.listener.port}. Send MAVLink to this port.`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not auto-connect the UDP listener");
    }
  };

  useEffect(() => {
    if (!telemetryStatus?.listener.active) setTelemetryPort(settings.labTelemetryPort ?? 14552);
  }, [settings.labTelemetryPort, telemetryStatus?.listener.active]);

  const handleRefreshLogs = async () => {
    try {
      const result = await getLogs(250);
      setLogs(result.logs);
      setStatusMessage(`${result.logs.length} log entries refreshed`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not refresh logs");
    }
  };

  const handleRunTerminalCommand = async () => {
    const command = terminalCommand.trim();
    if (!command) {
      return;
    }

    setTerminalRunning(true);
    setStatusMessage(`Running ${command}`);
    try {
      const result = await runTerminalCommand(command);
      setTerminalHistory((current) => [result, ...current].slice(0, 20));
      setStatusMessage(result.exitCode === 0 ? "Command completed" : `Command exited with ${result.exitCode}`);
      refreshLogs();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Command failed");
    } finally {
      setTerminalRunning(false);
    }
  };

  const handleSoftwareUpdate = async () => {
    setSoftwareUpdating(true);
    setStatusMessage("Updating software from Git and compiling...");
    try {
      const result = await updateSoftware();
      setStatusMessage(result.message);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Software update failed");
    } finally {
      setSoftwareUpdating(false);
    }
  };

  const handleLocateSimVehicle = async (candidatePath = settings.simVehiclePath) => {
    setSitlAction("locating");
    setStatusMessage("Searching Windows, Cygwin, and WSL for sim_vehicle.py...");
    try {
      const result = await locateSimVehicle(candidatePath);
      setSystemStatus(result);
      if (result.sitl.available) {
        setManualSimLocationOpen(false);
        if (result.sitl.configPath) {
          setSettings((current) => ({ ...current, simVehiclePath: result.sitl.configPath! }));
        }
        setStatusMessage(`Found sim_vehicle.py: ${result.sitl.displayPath ?? result.sitl.path}`);
      } else {
        setManualSimLocationOpen(true);
        setStatusMessage(result.sitl.notes[0] ?? "sim_vehicle.py was not found; locate it to continue");
      }
      return result;
    } catch (error) {
      setManualSimLocationOpen(true);
      setStatusMessage(error instanceof Error ? error.message : "SITL search failed");
      return null;
    } finally {
      setSitlAction(null);
    }
  };

  const handlePlan = async () => {
    const generation = workspaceGenerationRef.current;
    setSitlAction("planning");
    try {
      const design = currentDesign();
      const result = await buildSitlPlan({ ...design, settings: { ...design.settings, labTelemetryPort: telemetryPort } });
      if (workspaceGenerationRef.current !== generation) return;
      setSitlPlanResult({ kind: "preview", inputKey: sitlPlanInputKey, plan: result.plan });
      setStatusMessage(result.plan.available
        ? "SITL plan generated"
        : "Draft SITL plan generated. Locate sim_vehicle.py to launch it.");
    } catch (error) {
      if (workspaceGenerationRef.current === generation) {
        setSitlPlanResult((current) => current?.kind === "preview" ? null : current);
        setStatusMessage(error instanceof Error ? error.message : "Could not generate the SITL plan");
      }
    } finally {
      setSitlAction(null);
    }
  };

  const handleLaunch = async () => {
    const generation = workspaceGenerationRef.current;
    setSitlAction("launching");
    setStatusMessage(settings.sitlRebuild === false ? "Starting SITL with the existing autopilot build..." : "Starting firmware build with sim_vehicle.py...");
    try {
      const located = await locateSimVehicle(settings.simVehiclePath);
      setSystemStatus(located);
      if (workspaceGenerationRef.current !== generation) return false;
      if (!located.sitl.available) {
        setManualSimLocationOpen(true);
        setStatusMessage("sim_vehicle.py was not found. Locate the file or ArduPilot checkout to build firmware.");
        return false;
      }
      if (located.sitl.configPath && located.sitl.configPath !== settings.simVehiclePath) {
        setSettings((current) => current.simVehiclePath === settings.simVehiclePath
          ? { ...current, simVehiclePath: located.sitl.configPath! }
          : current);
      }
      const result = await launchSitl({
        ...currentDesign(),
        settings: { ...settings, labTelemetryPort: telemetryPort, simVehiclePath: located.sitl.configPath ?? settings.simVehiclePath }
      });
      if (workspaceGenerationRef.current === generation) {
        setSitlPlanResult({ kind: "launch", plan: result.plan });
        if (settings.sitlWipeOnLaunch === true) {
          setSettings((current) => ({ ...current, sitlWipeOnLaunch: false }));
        }
        setStatusMessage(`SITL launch started as PID ${result.pid}. Telemetry uses UDP ${result.plan.telemetry?.port ?? telemetryPort}; launch output is available in Logs.`);
      }
      refreshLogs();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Firmware build and SITL launch failed";
      if (workspaceGenerationRef.current === generation) {
        if (/sim_vehicle\.py|not found/i.test(message)) setManualSimLocationOpen(true);
        setStatusMessage(message);
      }
      return false;
    } finally {
      setSitlAction(null);
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (newMissionWizard || manualSimLocationOpen || reviewSelection || document.querySelector("dialog[open]")) {
        return;
      }
      const key = event.key.toLowerCase();
      const commandKey = event.ctrlKey || event.metaKey;

      if (key === "escape" && isCanvasShortcutTarget(event.target)) {
        event.preventDefault();
        clearSelection();
        setStatusMessage("Selection cleared");
        return;
      }

      if (isTextEditingTarget(event.target)) {
        return;
      }

      if (commandKey && key === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (commandKey && key === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (commandKey && key === "n") {
        event.preventDefault();
        handleNewSpace();
        return;
      }

      if (commandKey && event.shiftKey && key === "r") {
        event.preventDefault();
        handleResetWorkspace();
        return;
      }

      if (commandKey && event.shiftKey && key === "s") {
        event.preventDefault();
        void handleSave();
        return;
      }

      if (commandKey && key === "s") {
        event.preventDefault();
        void handleSave();
        return;
      }

      if (commandKey && key === "o") {
        event.preventDefault();
        handleLoadWorkspaceClick();
        return;
      }

      if (commandKey && key === "e") {
        event.preventDefault();
        void handleJsonDownload();
        return;
      }

      if (commandKey && key === "p") {
        event.preventDefault();
        void handleParamsDownload();
        return;
      }

      // Object edits belong to the schematic. Navigation, inspector controls,
      // and the 3D view must never nudge or delete a selected 2D object.
      if (!isCanvasShortcutTarget(event.target)) return;

      if (commandKey && key === "d" && selectedNode) {
        event.preventDefault();
        duplicateSelectedNode();
        return;
      }

      if ((key === "delete" || key === "backspace") && (selectedNode || selectedEdge)) {
        event.preventDefault();
        if (selectedEdge) {
          removeSelectedEdge();
        } else {
          removeSelectedNode();
        }
        return;
      }

      if (key === "f" && selectedNode) {
        event.preventDefault();
        focusSelectedNode();
        return;
      }

      if (selectedNode && ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        event.preventDefault();
        const step = event.shiftKey ? 50 : 10;
        const delta = {
          x: key === "arrowleft" ? -step : key === "arrowright" ? step : 0,
          y: key === "arrowup" ? -step : key === "arrowdown" ? step : 0
        };
        setNodes((currentNodes) =>
          currentNodes.map((node) =>
            node.id === selectedNode.id
              ? {
                  ...node,
                  position: {
                    x: node.position.x + delta.x,
                    y: node.position.y + delta.y
                  }
                }
              : node
          )
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    clearSelection,
    duplicateSelectedNode,
    focusSelectedNode,
    handleJsonDownload,
    handleLoadWorkspaceClick,
    handleNewSpace,
    handleParamsDownload,
    handleRedo,
    handleResetWorkspace,
    handleSave,
    handleUndo,
    manualSimLocationOpen,
    reviewSelection,
    newMissionWizard,
    removeSelectedEdge,
    removeSelectedNode,
    selectedEdge,
    selectedNode
  ]);

  const groupedCatalog = useMemo(() => {
    return filteredCatalog.reduce<Record<string, ComponentDefinition[]>>((groups, component) => {
      groups[component.category] ??= [];
      groups[component.category].push(component);
      return groups;
    }, {});
  }, [filteredCatalog]);

  const updateGcsTarget = <K extends keyof GcsTargetSettings>(id: GcsTargetSettings["id"], key: K, value: GcsTargetSettings[K]) => {
    setSettings((currentSettings) => {
      const targets = targetDefaults(currentSettings).map((target) => (target.id === id ? { ...target, [key]: value } : target));
      const qgc = targets.find((target) => target.id === "qgc");
      return {
        ...currentSettings,
        gcsTargets: targets,
        gcsHost: qgc?.host ?? currentSettings.gcsHost,
        gcsPort: qgc?.port ?? currentSettings.gcsPort
      };
    });
  };

  const contextMenuNode = contextMenu?.kind === "node" ? nodes.find((node) => node.id === contextMenu.nodeId) ?? null : null;
  const contextMenuEdge = contextMenu?.kind === "edge" ? edges.find((edge) => edge.id === contextMenu.edgeId) ?? null : null;
  const contextMenuEdgeDetails = contextMenuEdge
    ? connectionDetails(
        {
          ...contextMenuEdge,
          data: {
            ...contextMenuEdge.data,
            signal: signalForEdge(contextMenuEdge, nodes),
            issues: edgeIssueMessageMap.get(contextMenuEdge.id) ?? []
          }
        },
        nodes
      )
    : null;

  const openToolPanel = (nextTab: AppTab) => {
    setTab(nextTab);
    setRightPanelMode("tools");
    setCompactPane("inspector");
    focusWorkbenchInspector();
  };

  const handleDomainChange = (domain: EngineeringDomainId) => {
    setActiveDomain(domain);
    setRightPanelMode("domain");
    setCompactPane("inspector");
    focusWorkbenchInspector();
    setStatusMessage(`${domainViews.find((candidate) => candidate.id === domain)?.label ?? "Engineering"} review opened`);
  };

  const handleRunbookStage = (stage: WorkflowStage) => {
    setWorkflowStage(stage);
    if (stage === "define" || stage === "airframe" || stage === "systems") {
      const initialStep = stage === "define" ? 0 : stage === "airframe" ? 1 : 2;
      setNewMissionWizard({ initialStep });
      setStatusMessage(`${stage === "define" ? "Mission" : stage === "airframe" ? "Airframe" : "System"} setup opened`);
      return;
    }
    if (stage === "integrate") {
      setRightPanelMode("domain");
      setCompactPane("inspector");
      return;
    }
    openToolPanel(stage === "verify" ? "validation" : "simulation");
  };

  const handleCompleteIntegration = () => {
    if (workflowStage === "define" || workflowStage === "airframe" || workflowStage === "systems") {
      handleRunbookStage(workflowStage);
      return;
    }
    if (workflowStage === "verify") {
      if (validation.counts.error > 0 || domainSummary.completed < domainSummary.total) {
        openToolPanel("validation");
        setCheckStatusScope("all");
      } else {
        setWorkflowStage("simulate");
        openToolPanel("simulation");
        setStatusMessage("Verification passed. Firmware build and SITL simulation are ready.");
      }
      return;
    }
    if (workflowStage === "simulate") {
      openToolPanel("simulation");
      setStatusMessage("Simulation tools opened");
      return;
    }
    if (domainSummary.completed < domainSummary.total) {
      const incomplete = domainViews.find((domain) => domain.completed < domain.total);
      if (incomplete) {
        setActiveDomain(incomplete.id);
        const nodeId = incomplete.checks.find((check) => !check.passed)?.nodeIds?.[0];
        if (nodeId) {
          selectNode(nodeId);
          focusNodeById(nodeId);
        }
      }
      setRightPanelMode("domain");
      setCompactPane("inspector");
      setCheckStatusScope("all");
      return;
    }
    setWorkflowStage("verify");
    openToolPanel("validation");
    setStatusMessage("All engineering domains are complete. Final design verification is ready.");
  };

  const handleShowAffectedDomainCheck = (check: EngineeringDomainView["checks"][number]) => {
    setReviewSelection({ key: `acceptance:${activeDomain}:${check.id}`, title: check.label });
  };

  const handleRunDomainCheck = () => {
    setCheckStatusScope(activeDomain);
  };

  const handleLocateIssue = (location: IssueLocation) => {
    setReviewSelection(null);
    if (location.edgeId) {
      selectEdge(location.edgeId);
      const edge = edges.find((candidate) => candidate.id === location.edgeId);
      if (edge) focusNodeById(edge.target);
    } else if (location.nodeId) {
      selectNode(location.nodeId);
      focusNodeById(location.nodeId);
    }
  };

  return (
    <div className={`app-shell workbench-shell stitch-workbench compact-${compactPane}${labSettings.viewMode === "3d" ? " is-three-view" : ""}`}>
      <a className="workspace-skip-link" href={compactPane === "inspector" ? "#workspace-inspector" : "#workspace-canvas"}>Skip to {compactPane === "inspector" ? "inspector" : "workspace"}</a>
      <LabHeader
        designName={designName}
        designSaved={workspaceSaved}
        stage={workflowStage}
        onDesignNameChange={setDesignName}
        onSave={() => void handleSave()}
        onComplete={handleCompleteIntegration}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
      />
      <LabEvidence
        designSaved={workspaceSaved}
        validationReady={validation.counts.error === 0 && domainSummary.completed === domainSummary.total}
        openChecks={domainSummary.total - domainSummary.completed}
        simulatorStatus={telemetryStatus?.gcsBridge?.upstreamConnected ? "SITL link active" : !systemStatus ? "Checking SITL" : systemStatus.sitl.available ? "SITL detected" : "SITL not detected"}
        scenarioStatus={currentScenarioRunResult ? currentScenarioRunResult.passed ? "passed" : "attention" : "pending"}
        onSave={() => void handleSave()}
        onOpenValidation={() => openToolPanel("validation")}
        onOpenSimulation={() => openToolPanel("simulation")}
      />
      <LabWorkflow stage={workflowStage} />

      <div className="compact-workspace-controls">
        <button type="button" className="compact-tools-trigger" aria-haspopup="dialog" aria-controls="workbench-tool-dialog" aria-expanded={mobileToolsOpen} onClick={() => setMobileToolsOpen(true)}><Menu size={18} aria-hidden="true" />Tools</button>
        <div role="group" aria-label="Workspace panel" className="compact-pane-switch">
          <button type="button" aria-controls="workspace-canvas" aria-pressed={compactPane === "workspace"} onClick={() => setCompactPane("workspace")}><GitBranch size={16} aria-hidden="true" />Workspace</button>
          <button type="button" aria-controls="workspace-inspector" aria-pressed={compactPane === "inspector"} onClick={() => { setCompactPane("inspector"); focusWorkbenchInspector(); }}><Settings size={16} aria-hidden="true" />Inspector</button>
        </div>
        {compactPane === "inspector" ? <label className="compact-domain-picker">Engineering domain<select value={activeDomain} onChange={(event) => handleDomainChange(event.target.value as EngineeringDomainId)}>{domainViews.map((domain) => <option value={domain.id} key={domain.id}>{domain.shortLabel ?? domain.label} · {domain.completed}/{domain.total}</option>)}</select></label> : null}
      </div>

      <main className="workspace lab-workspace">
        <WorkbenchNavigation
          activeTab={rightPanelMode === "tools" ? tab : null}
          onSelect={openToolPanel}
          connected={Boolean(telemetryStatus?.listener.active)}
          mobileOpen={mobileToolsOpen}
          onMobileClose={() => setMobileToolsOpen(false)}
          domainProgress={`${domainAssessments.filter((domain) => domain.status === "complete").length} of ${domainAssessments.length} domains checked`}
          activeStage={workflowStage}
          onOpenLibrary={() => { setCompactPane("workspace"); setSidebarView("catalog"); }}
          onSelectStage={handleRunbookStage}
        />
        <aside className="catalog-panel catalog-drawer" hidden={sidebarView !== "catalog"} aria-label="Component library">
          <div className="catalog-sticky">
          <div className="panel-title">
            <span className="catalog-title-copy">
              <Boxes size={18} />
              Component library
            </span>
            <div className="catalog-panel-actions">
              <button className="catalog-remove-selected" type="button" onClick={removeSelectedNode} disabled={!selectedNode} title="Remove the selected component">
                <Trash2 size={14} />
                Remove selected
              </button>
              <button className="catalog-close" type="button" aria-label="Close component library" onClick={() => setSidebarView("runbook")}>
                <X size={15} aria-hidden="true" /> Close library
              </button>
            </div>
          </div>
          <label className="search-box">
            <Search size={16} />
            <input
              ref={catalogSearchRef}
              value={catalogQuery}
              onChange={(event) => setCatalogQuery(event.target.value)}
              placeholder="Search"
              aria-label="Search component library"
            />
          </label>
          <div className="catalog-summary" aria-live="polite">
            <span><strong>{filteredCatalog.length}</strong> components</span>
            <span><strong>{filteredProductTemplates.length}</strong> presets</span>
            <span><strong>{filteredCustomComponents.length}</strong> custom</span>
            <span><strong>{Object.keys(groupedCatalog).length}</strong> categories</span>
          </div>
          </div>

          <div className="catalog-scroll">
          <section className="catalog-freeform" aria-label="Free-form component selection">
            <div>
              <strong>Add components freely</strong>
              <span>Choose any category below. Select a component on the canvas and use Remove selected when you want to take it back out.</span>
            </div>
            <span className="catalog-node-count">{nodes.length} in design</span>
          </section>

          <details className="build-guide" aria-label="Optional design guide">
            <summary className="build-guide-header">
              <span>Optional design guide</span>
              <strong>
                {buildGuide.completedRequired}/{buildGuide.requiredTotal}
              </strong>
            </summary>
            <p className="catalog-guidance">Add or remove components in any order. The guide is a coverage checklist; it never locks the component library.</p>
            <div className="guide-start">
              <small>Start</small>
              <strong>{buildGuide.start.definition.name}</strong>
              <span>{buildGuide.start.placement}</span>
            </div>
            <div className={`guide-next ${buildGuide.next ? "" : "complete"}`}>
              <small>Suggested next</small>
              <strong>{buildGuide.next ? buildGuide.next.definition.name : "Guided sequence complete"}</strong>
              <span>{buildGuide.next ? `${buildGuide.next.placement} You can choose another item below.` : "Choose any optional payload or tune product specs."}</span>
            </div>
            <button className="guide-action" type="button" onClick={addGuideComponent} disabled={!buildGuide.next}>
              {buildGuide.next ? <Plus size={15} /> : <CheckCircle2 size={15} />}
              <span>{buildGuide.next ? `Add suggestion: ${buildGuide.next.definition.name}` : "Core checklist complete"}</span>
            </button>
            <div className="guide-step-list">
              {buildGuide.items.map((item) => (
                <div
                  className={`guide-step ${item.complete ? "done" : ""} ${buildGuide.next?.componentType === item.componentType ? "suggested" : ""}`}
                  key={item.componentType}
                >
                  <span>{item.definition.name}</span>
                  <small>
                    {item.targetCount === 0 ? "Skip" : `${item.count}/${item.targetCount}`}
                    {item.optional ? " optional" : ""}
                  </small>
                </div>
              ))}
            </div>
          </details>

          <section className="custom-library">
            <div className="build-guide-header">
              <span>Custom Library</span>
              <strong>{customComponents.length}</strong>
            </div>
            <button className="guide-action" type="button" onClick={handleSaveSelectedAsCustom} disabled={!selectedNode}>
              <Save size={15} />
              <span>Save Selected</span>
            </button>
            {filteredCustomComponents.length > 0 ? (
              <div className="custom-library-list">
                {filteredCustomComponents.map((component) => (
                  (() => {
                    const limit = componentLimitStatus(component.baseType, nodes, settings);
                    return (
                      <div className="custom-library-item" key={component.id ?? component.name}>
                        <button type="button" onClick={() => addCustomComponent(component)} disabled={!limit.allowed} title={limit.message}>
                          <Plus size={15} />
                          <span>
                            <strong>{component.name}</strong>
                            <small>{customComponentSummary(component)}</small>
                          </span>
                        </button>
                        <button
                          className="icon-button danger"
                          type="button"
                          title="Remove custom component"
                          onClick={() => void handleDeleteCustomComponent(component)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })()
                ))}
              </div>
            ) : (
              <div className="library-empty">No saved components</div>
            )}
          </section>

          <section className="custom-library product-library">
            <div className="build-guide-header">
              <span>Product Presets</span>
              <strong>{filteredProductTemplates.length}</strong>
            </div>
            <div className="custom-library-list">
              {filteredProductTemplates.map((component) => (
                (() => {
                  const limit = componentLimitStatus(component.baseType, nodes, settings);
                  return (
                    <div className="custom-library-item" key={component.id ?? component.name}>
                      <button type="button" onClick={() => addCustomComponent(component)} disabled={!limit.allowed} title={limit.message}>
                        <Plus size={15} />
                        <span>
                          <strong>{component.name}</strong>
                          <small>{customComponentSummary(component)}</small>
                        </span>
                      </button>
                    </div>
                  );
                })()
              ))}
            </div>
          </section>

          <div className="catalog-list">
            {Object.entries(groupedCatalog).map(([category, components]) => (
              <section key={category} className="catalog-group">
                <h2>{category}</h2>
                {components.map((component) => {
                  const Icon = iconMap[component.icon as keyof typeof iconMap] ?? Boxes;
                  const limit = componentLimitStatus(component.type, nodes, settings);
                  return (
                    <button
                      className="catalog-item"
                      type="button"
                      key={component.type}
                      onClick={() => addComponent(component)}
                      disabled={!limit.allowed}
                      title={limit.message}
                    >
                      <Icon size={18} />
                      <span>
                        <strong>{component.name}</strong>
                        <small>{component.summary}</small>
                      </span>
                    </button>
                  );
                })}
              </section>
            ))}
          </div>
          </div>
        </aside>

        <section id="workspace-canvas" tabIndex={-1} className="lab-canvas-stage" aria-label="Design workspace">
          <div className="workspace-contextbar">
            <div><GitBranch size={18} aria-hidden="true" /><h1>Systems integration</h1></div>
            <span>{nodes.length} components <i aria-hidden="true">·</i> {edges.length} connections</span>
          </div>
          <div className="workspace-viewbar">
          <div className="canvas-mode-tabs" role="tablist" aria-label="Design workspace view" onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const nextView = event.key === "Home" ? "2d" : event.key === "End" ? "3d" : labSettings.viewMode === "2d" ? "3d" : "2d";
            setLabSettings((current) => ({ ...current, viewMode: nextView }));
            document.getElementById(`view-tab-${nextView}`)?.focus();
          }}>
            <button
              id="view-tab-2d"
              role="tab"
              aria-controls="design-view-panel"
              tabIndex={labSettings.viewMode === "2d" ? 0 : -1}
              aria-selected={labSettings.viewMode === "2d"}
              className={labSettings.viewMode === "2d" ? "active" : ""}
              type="button"
              onClick={() => setLabSettings((current) => ({ ...current, viewMode: "2d" }))}
            >
              <GitBranch size={15} /> 2D Design
            </button>
            <button
              id="view-tab-3d"
              role="tab"
              aria-controls="design-view-panel"
              tabIndex={labSettings.viewMode === "3d" ? 0 : -1}
              aria-selected={labSettings.viewMode === "3d"}
              className={labSettings.viewMode === "3d" ? "active" : ""}
              type="button"
              onClick={() => setLabSettings((current) => ({ ...current, viewMode: "3d" }))}
            >
              <Rotate3D size={15} /> 3D Lab
            </button>
          </div>
          <WorkspaceActions
            onNew={handleNewSpace}
            onReset={handleResetWorkspace}
            onSave={() => void handleSave()}
            onLoad={handleLoadWorkspaceClick}
          />
          </div>
          <DomainStrip domains={domainViews} activeDomain={activeDomain} onChange={handleDomainChange} />
          <div id="design-view-panel" className="design-view-panel" role="tabpanel" aria-labelledby={`view-tab-${labSettings.viewMode}`}>
          <input
            ref={workspaceFileInputRef}
            className="workspace-file-input"
            type="file"
            aria-label="Load workspace file"
            accept=".saq,.json,application/json"
            onChange={handleWorkspaceFileSelected}
          />
          {labSettings.viewMode === "2d" ? (
          <section className="canvas-panel">
            <ReactFlow
            nodes={visibleNodes}
            edges={visibleEdges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onReconnect={onReconnect}
            isValidConnection={isValidConnection}
            onNodeClick={(_, node) => {
              selectNode(node.id);
            }}
            onEdgeClick={(event, edge) => {
              event.stopPropagation();
              selectEdge(edge.id);
            }}
            onNodeContextMenu={(event, node) => {
              event.preventDefault();
              event.stopPropagation();
              selectNode(node.id);
              setContextMenu({
                kind: "node",
                nodeId: node.id,
                ...anchoredLayerPosition(event, 224, 178, 4)
              });
            }}
            onEdgeContextMenu={(event, edge) => {
              event.preventDefault();
              event.stopPropagation();
              selectEdge(edge.id);
              setContextMenu({
                kind: "edge",
                edgeId: edge.id,
                ...anchoredLayerPosition(event, 224, 170, 4)
              });
            }}
            onEdgeMouseEnter={(event, edge) => {
              setHoveredConnection({ edgeId: edge.id, x: event.clientX, y: event.clientY });
            }}
            onEdgeMouseMove={(event, edge) => {
              setHoveredConnection({ edgeId: edge.id, x: event.clientX, y: event.clientY });
            }}
            onEdgeMouseLeave={() => {
              setHoveredConnection(null);
            }}
            onPaneClick={() => {
              clearSelection();
            }}
            onPaneContextMenu={(event) => {
              event.preventDefault();
              setContextMenu(null);
            }}
            connectionLineType={ConnectionLineType.SmoothStep}
            connectionLineStyle={{ stroke: "#2563eb", strokeWidth: 2.4 }}
            deleteKeyCode={null}
            edgesFocusable
            edgesReconnectable
            reconnectRadius={14}
            fitView
            minZoom={0.25}
            maxZoom={1.6}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color="#cbd5e1" />
            <Controls showInteractive={false} orientation="horizontal" />
            <MiniMap pannable zoomable nodeStrokeWidth={3} />
            {canvasSignals.length > 0 ? (
              <Panel position="top-right" className="canvas-bus-legend" aria-label="Bus protocols in this design">
                <span>Bus protocol</span>
                {canvasSignals.map((signal) => (
                  <span className="canvas-bus-legend-item" key={signal}>
                    <span className={`legend-swatch ${signal}`} aria-hidden="true" />
                    {signalLabel(signal)}
                  </span>
                ))}
              </Panel>
            ) : null}
            </ReactFlow>

          {hoveredEdgeDetails && hoveredTooltipPosition ? (
            <div className="connection-tooltip" style={{ left: hoveredTooltipPosition.x, top: hoveredTooltipPosition.y }}>
              <strong>{hoveredEdgeDetails.title}</strong>
              <span>{hoveredEdgeDetails.route}</span>
              <small>
                {hoveredEdgeDetails.sourceDetail}
                {" -> "}
                {hoveredEdgeDetails.targetDetail}
              </small>
              {hoveredEdgeDetails.issues.length > 0 ? <em>{hoveredEdgeDetails.issues[0]}</em> : null}
            </div>
          ) : null}

          {contextMenu && (contextMenuNode || contextMenuEdgeDetails) ? (
            <div
              className="object-context-menu"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.preventDefault()}
            >
              {contextMenu.kind === "node" && contextMenuNode ? (
                <>
                  <div className="context-menu-title">
                    <strong>{contextMenuNode.data.label}</strong>
                    <small>{getComponentDefinition(contextMenuNode.data.componentType).name}</small>
                  </div>
                  <button type="button" onClick={() => focusNodeById(contextMenuNode.id)}>
                    <Search size={15} />
                    <span>Center</span>
                  </button>
                  <button type="button" onClick={duplicateSelectedNode}>
                    <Copy size={15} />
                    <span>Duplicate</span>
                  </button>
                  <button className="danger" type="button" onClick={removeSelectedNode}>
                    <Trash2 size={15} />
                    <span>Remove</span>
                  </button>
                </>
              ) : null}

              {contextMenu.kind === "edge" && contextMenuEdge && contextMenuEdgeDetails ? (
                <>
                  <div className="context-menu-title">
                    <strong>{contextMenuEdgeDetails.label} connection</strong>
                    <small>{contextMenuEdgeDetails.title}</small>
                  </div>
                  <button type="button" onClick={() => focusNodeById(contextMenuEdge.source)}>
                    <Search size={15} />
                    <span>Source</span>
                  </button>
                  <button type="button" onClick={() => focusNodeById(contextMenuEdge.target)}>
                    <Link2 size={15} />
                    <span>Target</span>
                  </button>
                  <button className="danger" type="button" onClick={removeSelectedEdge}>
                    <Trash2 size={15} />
                    <span>Remove</span>
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
          </section>
          ) : (
            <section className="canvas-panel three-canvas-panel">
              <Suspense fallback={<div className="three-loading">Loading the 3D engineering workspace…</div>}>
                <ThreeLabWorkspace
                  nodes={visibleNodes}
                  edges={visibleEdges}
                  selectedNodeId={selectedNodeId}
                  settings={labSettings.three}
                  dynamics={flightDynamics}
                  onSettingsChange={(three) => setLabSettings((current) => ({ ...current, three }))}
                  onSelectNode={selectNode}
                  onClearSelection={clearSelection}
                  onTransformChange={handleThreeTransformChange}
                />
              </Suspense>
            </section>
          )}
          </div>
        </section>

        <aside id="workspace-inspector" tabIndex={-1} className="detail-panel" aria-label={rightPanelMode === "domain" ? `${activeDomainView.label} domain review` : workbenchToolLabels[tab]}>
          {rightPanelMode === "domain" ? (
            <DomainReviewPanel
              domain={activeDomainView}
              onShowAffected={handleShowAffectedDomainCheck}
              onAutoFix={() => applyAutoWireSuggestions()}
              autoFixCount={wireSuggestions.length}
              onRunCheck={handleRunDomainCheck}
              onOpenTools={() => openToolPanel("inspector")}
            />
          ) : (
            <>
          <div className="lab-tools-header">
            <button
              type="button"
              title={`Back to the ${activeDomainView.label} acceptance review`}
              aria-label={`Back to ${activeDomainView.shortLabel ?? activeDomainView.label} check`}
              onClick={() => { setRightPanelMode("domain"); focusWorkbenchInspector(); }}
            >
              <ShieldCheck size={16} />
              {activeDomainView.shortLabel ?? activeDomainView.label} check
            </button>
            <div>
              <button type="button" title="Export JSON" aria-label="Export JSON" onClick={() => void handleJsonDownload()}><FileJson size={15} /></button>
              <button type="button" title="Export ArduPilot parameters" aria-label="Export ArduPilot parameters" onClick={handleParamsDownload}><Download size={15} /></button>
              <button type="button" title="Check for software updates" aria-label="Check for software updates" onClick={handleSoftwareUpdate} disabled={softwareUpdating}><RefreshCw size={15} /></button>
            </div>
          </div>
          <div className="inspector-tool-context"><small>Workspace tool</small><h2>{workbenchToolLabels[tab]}</h2><p>{tab === "inspector" ? selectedEdge ? "Selected connection" : selectedNode ? selectedNode.data.label : "Select a component or connection to inspect" : designName}</p></div>
          <section className="connection-legend" hidden={tab !== "inspector" && tab !== "validation"}>
            <h2>Connections</h2>
            <div>
              {SIGNAL_KINDS.map((signal) => (
                <span className="legend-item" key={signal}>
                  <span className={`legend-swatch ${signal}`} />
                  {signalLabel(signal)}
                </span>
              ))}
            </div>
          </section>

          {tab === "inspector" && (
            <div className="detail-content">
              {selectedEdge && selectedEdgeDetails ? (
                <>
                  <div className="panel-title">
                    <span>{selectedEdgeDetails.label} Connection</span>
                    <button className="icon-button danger" type="button" title="Remove connection (Del)" aria-keyshortcuts="Delete" onClick={removeSelectedEdge}>
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <section className="connection-editor">
                    <h2>Route</h2>
                    <div className="connection-route-card">
                      <strong>{selectedEdgeDetails.title}</strong>
                      <span>{selectedEdgeDetails.route}</span>
                      <small>
                        {selectedEdgeDetails.sourceDetail}
                        {" -> "}
                        {selectedEdgeDetails.targetDetail}
                      </small>
                    </div>
                    <div className="object-action-row">
                      <button className="icon-button" type="button" title="Center source" onClick={() => focusNodeById(selectedEdge.source)}>
                        <Search size={16} />
                      </button>
                      <button className="icon-button" type="button" title="Center target" onClick={() => focusNodeById(selectedEdge.target)}>
                        <Link2 size={16} />
                      </button>
                    </div>
                  </section>

                  <section className="ports-list">
                    <h2>Endpoints</h2>
                    <div className="port-row">
                      <span className={`port-dot ${selectedEdgeDetails.signal ?? "mount"}`} />
                      <span>{selectedEdgeDetails.sourceName}</span>
                      <small>{selectedEdgeDetails.sourcePortName}</small>
                    </div>
                    <div className="port-row">
                      <span className={`port-dot ${selectedEdgeDetails.signal ?? "mount"}`} />
                      <span>{selectedEdgeDetails.targetName}</span>
                      <small>{selectedEdgeDetails.targetPortName}</small>
                    </div>
                  </section>

                  {selectedEdgeDetails.issues.length > 0 ? (
                    <section className="connection-issues">
                      <h2>Issues</h2>
                      {selectedEdgeDetails.issues.map((issue) => (
                        <p key={issue}>{issue}</p>
                      ))}
                    </section>
                  ) : null}
                </>
              ) : selectedNode && selectedDefinition ? (
                <>
                  <div className="panel-title">
                    <span>{selectedDefinition.name}</span>
                    <button className="icon-button danger" type="button" title="Remove component (Del)" aria-keyshortcuts="Delete" onClick={removeSelectedNode}>
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <label className="field">
                    <span>Name</span>
                    <input value={selectedNode.data.label} onChange={(event) => updateSelectedLabel(event.target.value)} />
                  </label>

                  <section className="object-editor">
                    <h2>Object</h2>
                    <div className="position-grid">
                      <label className="field">
                        <span>X</span>
                        <input
                          type="number"
                          step={10}
                          value={Math.round(selectedNode.position.x)}
                          onChange={(event) => updateSelectedPosition("x", Number(event.target.value))}
                        />
                      </label>
                      <label className="field">
                        <span>Y</span>
                        <input
                          type="number"
                          step={10}
                          value={Math.round(selectedNode.position.y)}
                          onChange={(event) => updateSelectedPosition("y", Number(event.target.value))}
                        />
                      </label>
                    </div>
                    <div className="object-action-row">
                      <button className="icon-button" type="button" title="Center object (F)" aria-keyshortcuts="F" onClick={focusSelectedNode}>
                        <Search size={16} />
                      </button>
                      <button className="icon-button" type="button" title="Duplicate object (Ctrl+D)" aria-keyshortcuts="Control+D" onClick={duplicateSelectedNode}>
                        <Copy size={16} />
                      </button>
                    </div>
                  </section>

                  <section className="product-spec-editor">
                    <h2>Product Spec</h2>
                    {productSpecProperties.map((property) => (
                      <label className="field" key={property.key}>
                        <span>
                          {property.label}
                          {property.unit ? <small>{property.unit}</small> : null}
                        </span>
                        {propertyInput(property, selectedNode.data.properties[property.key] ?? property.defaultValue, (value) =>
                          updateSelectedProperty(property.key, value)
                        )}
                      </label>
                    ))}
                  </section>

                  {selectedNode.data.componentType === "battery" ? (
                    <BatteryDetails node={selectedNode} presets={productTemplates} onApplyPreset={applyBatteryPreset} />
                  ) : null}

                  {selectedDefinition.properties.map((property) => (
                    <label className="field" key={property.key}>
                      <span>
                        {property.label}
                        {property.unit ? <small>{property.unit}</small> : null}
                      </span>
                      {propertyInput(property, selectedNode.data.properties[property.key] ?? property.defaultValue, (value) =>
                        updateSelectedProperty(property.key, value)
                      )}
                    </label>
                  ))}

                  {selectedNode.data.componentType === "companion-computer" ? <CompanionComputerPanel key={selectedNode.id} node={selectedNode} gcsTcpPort={settings.gcsTcpPort ?? 5762} onPropertyChange={updateSelectedProperty} /> : null}

                  <section className="ports-list">
                    <h2>Ports</h2>
                    {selectedDefinition.ports.map((port) => (
                      <div className="port-row" key={port.id}>
                        <span className={`port-dot ${port.kind}`} />
                        <span>{port.label}</span>
                        <small>{port.direction}</small>
                      </div>
                    ))}
                  </section>
                </>
              ) : (
                <div className="empty-state">Select a component or connection</div>
              )}
            </div>
          )}

          {tab === "validation" && (
            <div className="detail-content">
              <div className="panel-title">
                <span>Validation</span>
                <span className={`status-pill ${validation.counts.error ? "bad" : "good"}`}>
                  {validation.counts.error ? "Errors to resolve" : "No validation errors"}
                </span>
              </div>
              <section className="validation-summary" aria-label="Current check results">
                <strong>{validation.counts.error} errors · {validation.counts.warning} warnings · {validation.counts.info} notes</strong>
                <p>Validation and acceptance checks update automatically. Fixed issues disappear; remaining issues stay visible until their cause is corrected.</p>
                <span>{domainSummary.completed}/{domainSummary.total} acceptance checks passed</span>
                <button type="button" onClick={() => {
                  const domain = domainViews.find((candidate) => candidate.completed < candidate.total) ?? activeDomainView;
                  setActiveDomain(domain.id);
                  setRightPanelMode("domain");
                }}>Review acceptance checks</button>
              </section>
              <section className="auto-wire-panel">
                <div className="mavlink-command-title">
                  <strong>Auto-Wire Assistant</strong>
                  <span>{wireSuggestions.length} suggestions</span>
                </div>
                <button className="guide-action" type="button" onClick={() => applyAutoWireSuggestions()} disabled={wireSuggestions.length === 0}>
                  <Link2 size={15} />
                  <span>Apply Safe Wires</span>
                </button>
                {wireSuggestions.length > 0 ? (
                  <div className="wire-suggestion-list">
                    {wireSuggestions.slice(0, 8).map((suggestion) => (
                      <button type="button" key={suggestion.id} onClick={() => applyAutoWireSuggestions([suggestion])}>
                        <span className={`legend-swatch ${suggestion.signal}`} />
                        <span>{suggestion.title}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="scenario-note">All recognized safe connections are already present.</p>
                )}
              </section>
              <ValidationIssueList issues={validationReviewIssues} nodes={nodes} edges={edges} onReview={(issue) => setReviewSelection({ key: issue.key, title: issue.title })} />
            </div>
          )}

          {tab === "simulation" && (
            <div className="detail-content">
              <div className="panel-title">
                <span>Simulation</span>
                <span className={`status-pill ${systemStatus?.sitl.available ? "good" : "neutral"}`}>
                  {systemStatus?.sitl.available
                    ? `SITL · ${systemStatus.sitl.source === "wsl" ? `WSL ${systemStatus.sitl.distro ?? ""}` : systemStatus.sitl.source ?? "found"}`
                    : "SITL not found"}
                </span>
              </div>

              <SimulationPreview nodes={nodes} settings={settings} score={validation.score} />

              <SitlLaunchSettings settings={settings} port={telemetryPort} listenerActive={Boolean(telemetryStatus?.listener.active)}
                launching={sitlAction === "launching"}
                onChange={(patch) => setSettings((current) => ({ ...current, ...patch }))}
                onPortChange={(port) => { setTelemetryPort(port); setSettings((current) => ({ ...current, labTelemetryPort: port })); }} />

              <SitlProcessControls disabled={sitlAction !== null} launchDisabled={validation.counts.error > 0}
                onLaunch={handleLaunch} onActionChange={setSitlAction} />

              <SitlConsolePanel disabled={sitlAction !== null} />

              <label className="field">
                <span>Vehicle</span>
                <select value={settings.vehicle} onChange={(event) => updateVehicleSetting(event.target.value as SimulationSettings["vehicle"])}>
                  <option value="ArduCopter">ArduCopter</option>
                  <option value="ArduPlane">ArduPlane</option>
                  <option value="Rover">Rover</option>
                </select>
              </label>

              <label className="field">
                <span>Frame</span>
                <select value={settings.frame} onChange={(event) => updateFrameSetting(event.target.value)}>
                  {airframesForVehicle(settings.vehicle).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Physics</span>
                <select
                  value={settings.physicsBackend}
                  onChange={(event) => setSettings({ ...settings, physicsBackend: event.target.value as SimulationSettings["physicsBackend"] })}
                >
                  <option value="sitl">SITL frame</option>
                  <option value="json">JSON backend</option>
                </select>
              </label>

              {settings.physicsBackend === "json" ? (
                <label className="field">
                  <span>JSON host</span>
                  <input value={settings.jsonHost} onChange={(event) => setSettings({ ...settings, jsonHost: event.target.value })} />
                </label>
              ) : null}

              <section className="sitl-locator">
                <h2>sim_vehicle.py</h2>
                <div className="path-row">
                  <input
                    aria-label="sim_vehicle.py location"
                    value={settings.simVehiclePath}
                    onChange={(event) => setSettings({ ...settings, simVehiclePath: event.target.value })}
                    placeholder="File path or ArduPilot checkout folder"
                  />
                  <button type="button" title="Search Windows, Cygwin, and WSL" aria-label="Search for sim_vehicle.py" onClick={() => void handleLocateSimVehicle()} disabled={sitlAction !== null}>
                    <Search size={16} />
                  </button>
                </div>
                <p>{systemStatus?.sitl.displayPath ?? systemStatus?.sitl.notes[0] ?? "Automatic search checks native paths, Cygwin, and WSL."}</p>
                {!systemStatus?.sitl.available ? (
                  <button className="guide-action" type="button" onClick={() => setManualSimLocationOpen(true)}>
                    <FolderOpen size={15} />
                    <span>Locate sim_vehicle.py</span>
                  </button>
                ) : null}
              </section>

              <section className="setup-diagnostics">
                <div className="mavlink-command-title">
                  <strong>SITL Setup Wizard</strong>
                  <span>{setupDiagnostics?.ready ? "Ready" : "Check"}</span>
                </div>
                <button className="guide-action" type="button" onClick={() => void refreshSetupDiagnostics()} disabled={setupChecking}>
                  <RefreshCw size={15} />
                  <span>{setupChecking ? "Checking" : "Run Diagnostics"}</span>
                </button>
                {setupDiagnostics ? (
                  <div className="setup-check-list">
                    {setupDiagnostics.checks.map((check) => (
                      <article className={check.ok ? "ok" : "bad"} key={check.id}>
                        <div>
                          <strong>{check.label}</strong>
                          <span>{check.ok ? "OK" : "Missing"}</span>
                        </div>
                        <p>{check.detail}</p>
                        {check.fix ? <small>{check.fix}</small> : null}
                      </article>
                    ))}
                  </div>
                ) : null}
              </section>

              <label className="field">
                <span>Location</span>
                <input value={settings.locationName} onChange={(event) => setSettings({ ...settings, locationName: event.target.value })} />
              </label>

              <label className="field">
                <span>Speedup</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={settings.speedup}
                  onChange={(event) => setSettings({ ...settings, speedup: Number(event.target.value) })}
                />
              </label>

              <section className="swarm-layout">
                <h2>Swarm</h2>
                <div className="environment-grid">
                  <label className="field">
                    <span>Vehicles</span>
                    <input
                      type="number"
                      min={1}
                      max={32}
                      value={settings.swarmCount}
                      onChange={(event) => setSettings({ ...settings, swarmCount: Number(event.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>
                      Spacing
                      <small>m</small>
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={settings.swarmSpacingM}
                      onChange={(event) => setSettings({ ...settings, swarmSpacingM: Number(event.target.value) })}
                    />
                  </label>
                </div>
                <label className="field" htmlFor="sitl-swarm-layout">
                  <span>Layout</span>
                  <select
                    id="sitl-swarm-layout"
                    value={settings.swarmLayout}
                    onChange={(event) => setSettings({ ...settings, swarmLayout: event.target.value as SimulationSettings["swarmLayout"] })}
                  >
                    <option value="line">Line</option>
                    <option value="grid">Grid</option>
                    <option value="circle">Circle</option>
                  </select>
                </label>
              </section>

              <section className="mission-test">
                <h2>Offline scenario checks</h2>
                <p className="scenario-note">Review the design and scenario inputs here. Use a simulator run to observe vehicle behavior.</p>
                <label className="field">
                  <span>Scenario</span>
                  <select
                    value={settings.testScenario}
                    onChange={(event) =>
                      setSettings({ ...settings, testScenario: event.target.value as SimulationSettings["testScenario"] })
                    }
                  >
                    <option value="nominal">Nominal</option>
                    <option value="wind-gust">Wind gust</option>
                    <option value="low-battery">Low battery</option>
                    <option value="gps-denied">GPS denied</option>
                    <option value="payload-endurance">Payload endurance</option>
                    <option value="sensor-failure">Sensor failure</option>
                  </select>
                </label>

                <label className="field">
                  <span>
                    Mission distance
                    <small>km</small>
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={0.1}
                    value={settings.missionDistanceKm}
                    onChange={(event) => setSettings({ ...settings, missionDistanceKm: Number(event.target.value) })}
                  />
                </label>

                <div className="environment-grid">
                  <label className="field">
                    <span>
                      Wind
                      <small>m/s</small>
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      step={0.5}
                      value={settings.windSpeedMps}
                      onChange={(event) => setSettings({ ...settings, windSpeedMps: Number(event.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>
                      Gust
                      <small>m/s</small>
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      step={0.5}
                      value={settings.windGustMps}
                      onChange={(event) => setSettings({ ...settings, windGustMps: Number(event.target.value) })}
                    />
                  </label>
                </div>

                <div className="failsafe-grid">
                  <label className="field">
                    <span>
                      Low reserve
                      <small>%</small>
                    </span>
                    <input
                      type="number"
                      min={0.1}
                      max={100}
                      step={0.1}
                      value={settings.batteryLowPercent}
                      onChange={(event) => setSettings({ ...settings, batteryLowPercent: Number(event.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>
                      Critical reserve
                      <small>%</small>
                    </span>
                    <input
                      type="number"
                      min={0.1}
                      max={99.9}
                      step={0.1}
                      value={settings.batteryCriticalPercent}
                      onChange={(event) => setSettings({ ...settings, batteryCriticalPercent: Number(event.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>Low action</span>
                    <select
                      aria-label="Low action"
                      value={settings.batteryFailsafeAction}
                      onChange={(event) =>
                        setSettings({ ...settings, batteryFailsafeAction: event.target.value as SimulationSettings["batteryFailsafeAction"] })
                      }
                    >
                      {batteryActionOptions(settings.vehicle, false).map((action) => <option key={action} value={action}>{action}</option>)}
                      {!batteryActionOptions(settings.vehicle, false).includes(settings.batteryFailsafeAction) ? <option value={settings.batteryFailsafeAction}>{settings.batteryFailsafeAction} (legacy)</option> : null}
                    </select>
                  </label>
                  <label className="field">
                    <span>Critical action</span>
                    <select
                      aria-label="Critical action"
                      value={settings.batteryCriticalAction}
                      onChange={(event) =>
                        setSettings({ ...settings, batteryCriticalAction: event.target.value as SimulationSettings["batteryCriticalAction"] })
                      }
                    >
                      {batteryActionOptions(settings.vehicle, true).map((action) => <option key={action} value={action}>{action}</option>)}
                      {!batteryActionOptions(settings.vehicle, true).includes(settings.batteryCriticalAction) ? <option value={settings.batteryCriticalAction}>{settings.batteryCriticalAction} (legacy)</option> : null}
                    </select>
                  </label>
                </div>

                <GeofenceSettings settings={settings} onChange={(patch) => setSettings((current) => ({ ...current, ...patch }))} />

                <p className="scenario-note">{scenarioHint(settings)}</p>
                <button className="guide-action" type="button" onClick={handleRunScenario}>
                  <CheckCircle2 size={15} />
                  <span>Run Scenario Checks</span>
                </button>
                {scenarioRunResult && !currentScenarioRunResult ? <p className="scenario-note" role="status">Design changed since the last run. Run scenario checks again for the current design.</p> : null}
                {currentScenarioRunResult ? (
                  <div className={`scenario-run-card ${currentScenarioRunResult.passed ? "ok" : "bad"}`} role="region" aria-label="Offline scenario result">
                    <strong>
                      {scenarioLabel(currentScenarioRunResult.scenario)} {currentScenarioRunResult.passed ? "checks passed" : "needs attention"}
                    </strong>
                    {currentScenarioRunResult.checks.map((check) => (
                      <p key={check.label}>
                        <span>{check.status.toUpperCase()}</span>
                        {check.label}: {check.detail}
                      </p>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="artifact-panel">
                <h2>Scenario Files</h2>
                <div className="artifact-grid">
                  <button type="button" onClick={() => void handleArtifactDownload(buildMissionFile, "Mission waypoints exported")}>
                    <Download size={16} />
                    <span>Mission</span>
                  </button>
                  <button type="button" onClick={handleMissionImportClick}>
                    <FolderOpen size={16} />
                    <span>Import route</span>
                  </button>
                  <button type="button" onClick={() => void handleArtifactDownload(buildPrearmFile, "Pre-arm scenario exported")}>
                    <ShieldCheck size={16} />
                    <span>Pre-arm</span>
                  </button>
                  <button type="button" onClick={() => void handleArtifactDownload(buildJsonBridgeFile, "JSON bridge template exported")}>
                    <FileJson size={16} />
                    <span>Bridge</span>
                  </button>
                  <button type="button" onClick={() => void handleArtifactDownload(buildGazeboWorldFile, "Gazebo world exported")}>
                    <Wind size={16} />
                    <span>Gazebo</span>
                  </button>
                  <button type="button" onClick={() => void handleBundleDownload()}>
                    <FilePlus size={16} />
                    <span>Bundle</span>
                  </button>
                </div>
              </section>

              <section className="gazebo-helper">
                <h2>Gazebo Plugins</h2>
                <div className="ai-detail-row">
                  <span>Install</span>
                  <strong>
                    {gazeboStatus?.selected
                      ? `${gazeboStatus.selected.label}${gazeboStatus.selected.version ? ` ${gazeboStatus.selected.version}` : ""}`
                      : "Not detected"}
                  </strong>
                </div>
                {gazeboStatus?.notes[0] ? <p className="scenario-note">{gazeboStatus.notes[0]}</p> : null}
                <div className="action-grid gazebo-actions">
                  <button type="button" onClick={() => void handleRefreshGazeboStatus()}>
                    <RefreshCw size={16} />
                    <span>Check</span>
                  </button>
                  <button type="button" onClick={() => void handleCompileGazeboPlugins()} disabled={gazeboCompiling}>
                    <Settings size={16} />
                    <span>{gazeboCompiling ? "Building" : "Compile"}</span>
                  </button>
                </div>
                {gazeboCompileResult ? (
                  <div className="gazebo-build-output">
                    <p>{gazeboCompileResult.message}</p>
                    <code>{gazeboCompileResult.projectDir}</code>
                    {gazeboCompileResult.steps.at(-1)?.stderr ? <pre>{gazeboCompileResult.steps.at(-1)?.stderr}</pre> : null}
                  </div>
                ) : null}
              </section>

              <section className="gcs-targets">
                <h2>Ground Stations</h2>
                <GcsConnectionGuide bridge={telemetryStatus?.gcsBridge} targets={gcsTargets} tcpPort={settings.gcsTcpPort ?? 5762} labPort={settings.labTelemetryPort ?? 14552} />
                <label className="field"><span>MAVLink TCP port</span><input type="number" min={1024} max={65535}
                  value={settings.gcsTcpPort ?? 5762}
                  onChange={(event) => setSettings((current) => ({ ...current, gcsTcpPort: Number(event.target.value) }))} /></label>
                {gcsTargets.map((target) => (
                  <div className="gcs-target-card" key={target.id}>
                    <label className="toggle-row">
                      <input
                        type="checkbox"
                        checked={target.enabled}
                        onChange={(event) => updateGcsTarget(target.id, "enabled", event.target.checked)}
                      />
                      <span>{target.name}</span>
                    </label>
                    <div className="gcs-target-grid">
                      <label className="field">
                        <span>Host</span>
                        <input value={target.host} onChange={(event) => updateGcsTarget(target.id, "host", event.target.value)} />
                      </label>
                      <label className="field">
                        <span>Port</span>
                        <input type="number" min={1024} max={65535} step={1} value={target.port} onChange={(event) => updateGcsTarget(target.id, "port", Number(event.target.value))} />
                      </label>
                    </div>
                  </div>
                ))}
              </section>

              <div className="action-grid">
                <button type="button" onClick={() => void handlePlan()} disabled={sitlAction !== null}>
                  <GitBranch size={16} />
                  <span>{sitlAction === "planning" ? "Planning" : "Plan"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLaunch()}
                  disabled={validation.counts.error > 0 || sitlAction !== null}
                  title={validation.counts.error > 0 ? "Resolve validation errors before building firmware" : "Build ArduPilot firmware with sim_vehicle.py and start SITL"}
                >
                  <Play size={16} />
                  <span>{sitlAction === "launching" ? "Starting build" : "Build & Launch"}</span>
                </button>
              </div>

              {sitlPlanStale ? <p className="scenario-note" role="status">Simulation inputs changed. Select Plan to generate an updated command.</p> : null}
              {sitlPlan ? (
                <section className="command-box" aria-labelledby="sitl-plan-heading">
                  <h2 id="sitl-plan-heading">{sitlPlanResult?.kind === "launch" ? "Last SITL launch" : sitlPlan.available ? "SITL plan" : "Draft SITL plan"}</h2>
                  <p>{sitlPlan.headless === false ? "External windows requested" : "Headless"}{sitlPlan.telemetry ? ` · Telemetry UDP ${sitlPlan.telemetry.host}:${sitlPlan.telemetry.port}` : ""}</p>
                  {sitlPlanResult?.kind === "launch" ? <p>Command used for the last managed launch.</p> : null}
                  <code>{sitlPlan.commandLine}</code>
                  {sitlPlan.swarm && sitlPlan.swarm.count > 1 ? (
                    <div className="swarm-map" role="group" aria-label="External simulator offsets">
                      {sitlPlan.swarm.vehicles.map((vehicle) => (
                        <span key={vehicle.sysid}>#{vehicle.sysid} {vehicle.x},{vehicle.y} m</span>
                      ))}
                    </div>
                  ) : null}
                  {sitlPlan.notes.map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </section>
              ) : null}
            </div>
          )}

          {tab === "mission" && (
            <MissionPanel
              settings={settings}
              telemetry={telemetryStatus}
              mission={missionStatus}
              importedMission={importedMission}
              action={missionAction}
              online={apiOnline === true}
              onImport={handleMissionImportClick}
              onClearImport={() => { setImportedMission(null); setStatusMessage("Generated route selected for the next upload"); }}
              onUpload={(vehicle) => void handleMissionUpload(vehicle)}
              onDownload={(vehicle) => void handleMissionDownload(vehicle)}
              onSaveDownloaded={handleSaveDownloadedMission}
            />
          )}

          {tab === "survey" && (
            <SurveyPlannerPanel
              plan={surveyPlan}
              settings={settings}
              enduranceMin={performanceEstimate.missionEnduranceMin}
              livePosition={liveVehiclePosition}
              selectedSurveyText={importedMission?.source === "survey" ? importedMission.text : null}
              onChange={(plan) => setSettings((current) => ({ ...current, survey: plan }))}
              onUseAsMission={handleUseSurveyMission}
              onDownload={(text) => {
                downloadText(`${safeFileName(designName)}-survey.waypoints`, text, "text/plain");
                setStatusMessage("Survey waypoints exported");
              }}
            />
          )}

          {tab === "telemetry" && (
            <TelemetryPanel
              status={telemetryStatus}
              port={telemetryPort}
              host={telemetryHost}
              onPortChange={(port) => { setTelemetryPort(port); setSettings((current) => ({ ...current, labTelemetryPort: port })); }}
              onHostChange={setTelemetryHost}
              onStart={() => void handleStartTelemetry()}
              onAutoConnect={() => void handleAutoConnectTelemetry()}
              onStop={() => void handleStopTelemetry()}
              onCommand={handleMavlinkCommand}
            />
          )}

          {tab === "firmware" && (
            <FirmwareLab
              targetNode={firmwareTargetNode}
              settings={settings}
              sitlBusy={sitlAction === "launching"}
              onAttach={handleFirmwareAttach}
              onDetach={handleFirmwareDetach}
              onLaunchSitl={() => void handleLaunch()}
            />
          )}

          {tab === "trace" && (
            <PacketTracePanel
              settings={labSettings.trace}
              onSettingsChange={(trace) => setLabSettings((current) => ({ ...current, trace }))}
              onSelectPacket={handleTracePacketSelected}
            />
          )}

          {tab === "logs" && <LogsPanel logs={logs} onRefresh={() => void handleRefreshLogs()} onClear={() => void handleClearLogs()} />}

          {tab === "terminal" && (
            <TerminalPanel
              command={terminalCommand}
              history={terminalHistory}
              running={terminalRunning}
              onCommandChange={setTerminalCommand}
              onRun={() => void handleRunTerminalCommand()}
            />
          )}

          {tab === "performance" && <PerformancePanel estimate={performanceEstimate} vehicle={settings.vehicle} />}

          {tab === "bom" && (
            <BomPanel rows={bomRows} onExportCsv={() => void handleBomCsvDownload()} onExportHtml={() => void handleBomHtmlDownload()} />
          )}

          {tab === "params" && (
            <ParamExplanationPanel
              explanations={paramExplanations}
              onRefresh={() => void refreshParamExplanations()}
              onExport={() => void handleParamsDownload()}
            />
          )}

          {tab === "connections" && <ConnectionsPanel
            system={systemStatus} targets={gcsTargets} telemetry={telemetryStatus} locating={sitlAction !== null}
            onDetect={() => void handleLocateSimVehicle("")}
            onLocate={() => setManualSimLocationOpen(true)}
            onOpenTelemetry={() => openToolPanel("telemetry")}
            onOpenSimulation={() => openToolPanel("simulation")}
          />}
          {tab === "files" && <WorkspaceFilesPanel
            onLoad={(design) => applyWorkspaceDesign(design, `${design.name} opened from saved workspaces`, true)}
            onBrowse={handleLoadWorkspaceClick} onSave={() => void handleSave()}
          />}
          {tab === "compare" && (
            <ComparePanel
              current={{ name: designName, validationScore: validation.score, estimate: performanceEstimate }}
              comparison={comparisonSummary}
              onLoadClick={handleComparisonLoadClick}
            />
          )}
            </>
          )}
        </aside>
      </main>
      <input ref={missionFileInputRef} className="workspace-file-input" type="file"
        aria-label="Import mission file" accept=".waypoints,.txt,text/plain" onChange={handleMissionFileSelected} />

      {newMissionWizard ? (
        <NewMissionWizard
          initialStep={newMissionWizard.initialStep}
          onCancel={() => {
            setNewMissionWizard(null);
            setWorkflowStage("integrate");
            setStatusMessage("New mission setup cancelled; the existing workspace was preserved");
          }}
          onCreate={handleCreateMission}
          onStepChange={(step) => setWorkflowStage(step === 0 ? "define" : step === 1 ? "airframe" : "systems")}
        />
      ) : null}

      <IssueReviewDialog selection={reviewSelection} issue={reviewedIssue} nodes={nodes} edges={edges} suggestions={wireSuggestions}
        autoFix={reviewAutoFix} onAutoFix={handleAutoFixReviewIssue}
        onApplyWire={(suggestion) => { applyAutoWireSuggestions([suggestion]); setCheckStatusScope("all"); }}
        onLocate={handleLocateIssue}
        onOpenLibrary={() => { setReviewSelection(null); setSidebarView("catalog"); }}
        onOpenSettings={() => { setReviewSelection(null); openToolPanel("simulation"); }}
        onClose={() => setReviewSelection(null)} />
      <TelemetryAlertDialog
        status={telemetryStatus}
        batterySettings={batteryAlertSettings}
        onCommand={handleMavlinkCommand}
        onOpenTelemetry={() => openToolPanel("telemetry")}
      />
      <dialog
        ref={manualLocationDialogRef}
        className="sim-location-dialog"
        aria-labelledby="sim-location-title"
        onCancel={(event) => {
          event.preventDefault();
          setManualSimLocationOpen(false);
        }}
      >
        <form
          method="dialog"
          onSubmit={(event) => {
            event.preventDefault();
            void handleLocateSimVehicle();
          }}
        >
          <header>
            <div>
              <small>SITL setup</small>
              <h2 id="sim-location-title">Locate sim_vehicle.py</h2>
            </div>
            <button type="button" className="mission-wizard-close" onClick={() => setManualSimLocationOpen(false)} aria-label="Close location request">
              <X size={20} />
            </button>
          </header>
          <p>Automatic search checked Windows, Cygwin, and WSL. Paste the exact file path or the root of an ArduPilot checkout.</p>
          <label className="mission-field">
            <span>Location</span>
            <input
              autoFocus
              value={settings.simVehiclePath}
              onChange={(event) => setSettings((current) => ({ ...current, simVehiclePath: event.target.value }))}
              placeholder="C:\\ardupilot or wsl://Ubuntu/home/user/ardupilot"
            />
          </label>
          <div className="sim-location-examples">
            <code>C:\ardupilot</code>
            <code>wsl://Ubuntu/home/user/ardupilot</code>
            <code>cygwin:/home/user/ardupilot</code>
          </div>
          <footer>
            <button type="button" className="wizard-cancel" onClick={() => setManualSimLocationOpen(false)}>Not now</button>
            <button type="button" className="wizard-back" onClick={() => void handleLocateSimVehicle("")} disabled={sitlAction !== null}>
              <Search size={16} />Search again
            </button>
            <button type="submit" className="wizard-primary" disabled={!settings.simVehiclePath.trim() || sitlAction !== null}>
              <Check size={16} />{sitlAction === "locating" ? "Checking" : "Use location"}
            </button>
          </footer>
        </form>
      </dialog>

      <input
        ref={comparisonFileInputRef}
        className="workspace-file-input"
        type="file"
        accept=".saq,application/json"
        onChange={handleComparisonFileSelected}
      />

      <nav className="compact-quicknav" aria-label="Mobile workspace shortcuts">
        <button type="button" aria-pressed={compactPane === "workspace"} onClick={() => setCompactPane("workspace")}><GitBranch size={20} aria-hidden="true" /><span>Workspace</span></button>
        <button type="button" aria-controls="workspace-inspector" aria-pressed={compactPane === "inspector" && rightPanelMode === "domain"} onClick={() => { setRightPanelMode("domain"); setCompactPane("inspector"); focusWorkbenchInspector(); }}><ShieldCheck size={20} aria-hidden="true" /><span>Review</span></button>
        <button type="button" aria-pressed={compactPane === "inspector" && rightPanelMode === "tools" && tab === "mission"} onClick={() => openToolPanel("mission")}><MapPin size={20} aria-hidden="true" /><span>Mission</span></button>
        <button type="button" aria-pressed={compactPane === "inspector" && rightPanelMode === "tools" && tab === "params"} onClick={() => openToolPanel("params")}><ScrollText size={20} aria-hidden="true" /><span>Params</span></button>
        <button type="button" aria-pressed={compactPane === "inspector" && rightPanelMode === "tools" && tab === "firmware"} onClick={() => openToolPanel("firmware")}><CircuitBoard size={20} aria-hidden="true" /><span>Firmware</span></button>
      </nav>
      <footer className="statusbar" role="status" aria-live="polite">
        <span>{currentCheckStatus}</span>
        <button type="button" onClick={() => openToolPanel("connections")}><span className={`connection-dot ${telemetryStatus?.listener.active ? "" : "inactive"}`} />{apiOnline === false ? "API offline · telemetry unavailable" : apiOnline === null ? "Connecting to API" : telemetryStatus?.listener.active ? `UDP ${telemetryStatus.listener.port} listening` : "Telemetry stopped"} · {!systemStatus ? "SITL detection pending" : systemStatus.sitl.available ? "SITL detected" : "SITL not detected"}</button>
      </footer>
    </div>
  );
}

export default App;
