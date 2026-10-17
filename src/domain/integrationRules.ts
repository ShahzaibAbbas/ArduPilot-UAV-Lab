import type { DesignEdge, DesignNode, SimulationSettings } from "./design";
import type { ValidationIssue } from "./validators";
import { getPort } from "./componentCatalog";
import { airframeOption, normalizeAirframeValue } from "./airframes";
import { batteryMetrics } from "../../server/batteryModel.js";

// Pad-level integration rules modelled on the DIYFPV builder's wiring assistant:
// supply voltage per input, free UARTs, propeller clearance, motor/ESC
// matching, wire/fuse coordination and power loops. Every function expects
// connections that validDesignConnections has already accepted.

export interface SupplyWindow {
  minV: number;
  maxV: number;
  basis: string;
}

export interface FlightControllerProfile {
  board: string;
  /** ArduPilot SERIAL1..n available to peripherals; USB SERIAL0 is excluded. */
  serialPorts: number;
  /** Receiver protocols a dedicated RC input decodes without consuming a serial port. */
  rcInputProtocols: readonly string[];
  supply?: SupplyWindow;
  source: string;
}

const brickSupply: SupplyWindow = { minV: 4.75, maxV: 6, basis: "5 V power-brick input" };

// Serial counts follow ArduPilot's SERIAL_ORDER (hwdef) and board pages; RC input
// protocols follow the board pages. CRSF/ELRS and SRXL2 always need a full UART.
export const flightControllerProfiles: Readonly<Record<string, FlightControllerProfile>> = {
  "Cube Orange+": {
    board: "Cube Orange+", serialPorts: 5, rcInputProtocols: ["SBUS"], supply: brickSupply,
    source: "CubeOrange hwdef: TELEM1, TELEM2, GPS1, GPS2 and SERIAL5; RCIN decodes CPPM, DSM and S.Bus"
  },
  "Pixhawk 6C": {
    board: "Pixhawk 6C", serialPorts: 6, rcInputProtocols: ["SBUS", "FPort", "IBUS"],
    supply: { ...brickSupply, basis: "5 V power input (Holybro: 6 V maximum)" },
    source: "ArduPilot Pixhawk 6C: SERIAL1-6 (Telem1-3, GPS1-2, debug); RCIN takes all protocols except CRSF/ELRS and SRXL2"
  },
  "Pixhawk 6X": {
    board: "Pixhawk 6X", serialPorts: 7, rcInputProtocols: ["SBUS", "FPort", "IBUS"],
    supply: { ...brickSupply, basis: "5 V power input (Holybro: 6 V maximum)" },
    source: "ArduPilot Pixhawk 6X: SERIAL1-7 (Telem1-3, GPS1-2, UART4, debug); RCIN takes all protocols except CRSF/ELRS and SRXL2"
  },
  "Pixhawk 4": {
    board: "Pixhawk 4", serialPorts: 6, rcInputProtocols: ["SBUS"], supply: brickSupply,
    source: "fmuv5 hwdef: TELEM1-3, GPS1-2 and debug; RC input on the IOMCU"
  },
  "Matek H743": {
    board: "Matek H743", serialPorts: 7, rcInputProtocols: [],
    supply: { minV: 9, maxV: 36, basis: "Matek H743-WING battery input" },
    source: "ArduPilot MatekH743: SERIAL1-7; the RC pad is UART6 RX, so a receiver always takes a serial port"
  },
  "SITL-only": { board: "SITL-only", serialPorts: Number.POSITIVE_INFINITY, rcInputProtocols: [], source: "Simulated serial ports are not limited" }
};

const fiveVoltPeripheral: SupplyWindow = { minV: 4.5, maxV: 5.5, basis: "5 V peripheral input" };
const fiveVoltTypes = new Set(["gps", "compass", "rangefinder", "airspeed-sensor", "optical-flow", "telemetry-radio", "rc-receiver", "adsb-remote-id", "buzzer"]);
const fiveVoltComputers = new Set(["Raspberry Pi 5", "Orange Pi 5"]);
const passThroughTypes = new Set(["fuse", "wiring-harness"]);

/** Conservative chassis-wiring ampacity by AWG (PowerStream wire-size table). */
export const chassisWireAmpacityA: Readonly<Record<number, number>> = {
  2: 181, 3: 158, 4: 135, 5: 118, 6: 101, 7: 89, 8: 73, 9: 64, 10: 55, 11: 47, 12: 41, 13: 35, 14: 32, 15: 28, 16: 22,
  17: 19, 18: 16, 19: 14, 20: 11, 21: 9, 22: 7, 23: 4.7, 24: 3.5, 25: 2.7, 26: 2.2, 27: 1.7, 28: 1.4, 29: 1.2, 30: 0.86
};

/** Minimum tip gap between adjacent propellers, as a fraction of diameter. */
export const propTipGapRatio = 0.1;

function propertyNumber(node: DesignNode, key: string, fallback = 0) {
  const raw = node.data.properties[key];
  const value = typeof raw === "number" || typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isFinite(value) ? value : fallback;
}

const volts = (value: number) => `${Number(value.toFixed(2))} V`;

export function flightControllerProfile(node: DesignNode): FlightControllerProfile | undefined {
  const profile = flightControllerProfiles[String(node.data.properties.board ?? "").trim()];
  if (!profile) return undefined;
  const override = Math.round(propertyNumber(node, "serialPorts"));
  return override > 0 ? { ...profile, serialPorts: override } : profile;
}

function catalogSupplyWindow(node: DesignNode): SupplyWindow | undefined {
  const type = node.data.componentType;
  if (type === "flight-controller") return flightControllerProfile(node)?.supply;
  if (type === "companion-computer") {
    return fiveVoltComputers.has(String(node.data.properties.model)) ? { minV: 4.75, maxV: 5.5, basis: "5 V single-board computer input" } : undefined;
  }
  if (type === "servo") {
    // A rated 4.8 V servo usually tolerates 6.0 V; -20 % / +25 % brackets that.
    const rated = propertyNumber(node, "voltage");
    return rated > 0 ? { minV: rated * 0.8, maxV: rated * 1.25, basis: `${volts(rated)} rated servo supply` } : undefined;
  }
  return fiveVoltTypes.has(type) ? fiveVoltPeripheral : undefined;
}

/** A recorded product input range overrides the catalog default for that side. */
export function supplyWindow(node: DesignNode): SupplyWindow | undefined {
  const base = catalogSupplyWindow(node);
  const minV = propertyNumber(node, "specInputMinV");
  const maxV = propertyNumber(node, "specInputMaxV");
  if (minV <= 0 && maxV <= 0) return base;
  return { minV: minV > 0 ? minV : base?.minV ?? 0, maxV: maxV > 0 ? maxV : base?.maxV ?? Number.POSITIVE_INFINITY, basis: "recorded product input range" };
}

function auxRails(node: DesignNode) {
  const aux = String(node.data.properties.auxVoltage ?? "");
  return [aux.includes("5 V") ? 5 : 0, aux.includes("12 V") ? 12 : 0].filter((value) => value > 0);
}

interface PowerGraph {
  byId: ReadonlyMap<string, DesignNode>;
  edges: readonly DesignEdge[];
  feedOf: ReadonlyMap<string, DesignEdge>;
}

function powerGraph(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): PowerGraph {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = connections.filter((edge) => {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    return source && target && getPort(source.data.componentType, edge.sourceHandle)?.kind === "power" &&
      getPort(target.data.componentType, edge.targetHandle)?.kind === "power";
  });
  // Conflict filtering leaves at most one valid feed per power input.
  return { byId, edges, feedOf: new Map(edges.map((edge) => [edge.target, edge])) };
}

interface SupplyTrace {
  voltages: Array<{ voltageV: number; from: string }>;
  edgeIds: string[];
  sourceIds: string[];
}

/**
 * Voltages a load can draw from its feed. A power module or auxiliary rail
 * regulates for a load wired to it; once the path crosses a distribution board's
 * main bus, everything upstream delivers battery voltage.
 */
function traceSupply(loadId: string, graph: PowerGraph, viaBus = false, visited = new Set<string>()): SupplyTrace {
  const empty: SupplyTrace = { voltages: [], edgeIds: [], sourceIds: [] };
  const feed = graph.feedOf.get(loadId);
  const source = feed && graph.byId.get(feed.source);
  if (!feed || !source || visited.has(source.id)) return empty;
  visited.add(source.id);
  const upstream = (bus: boolean) => {
    const trace = traceSupply(source.id, graph, bus, visited);
    return trace.voltages.length ? { ...trace, edgeIds: [feed.id, ...trace.edgeIds] } : empty;
  };
  const local = (voltages: SupplyTrace["voltages"]): SupplyTrace => ({ voltages, edgeIds: [feed.id], sourceIds: [source.id] });
  switch (source.data.componentType) {
    case "battery":
      return local([{ voltageV: batteryMetrics(source.data.properties).fullVoltageV, from: `${source.data.label} at full charge` }]);
    case "power-module": {
      const regulated = propertyNumber(source, "regulatedVoltage");
      if (viaBus) return upstream(true);
      return regulated > 0 ? local([{ voltageV: regulated, from: `${source.data.label} regulator` }]) : empty;
    }
    case "power-distribution-board": {
      const rails = auxRails(source);
      if (viaBus || rails.length === 0) return upstream(true);
      return local(rails.map((voltageV) => ({ voltageV, from: `${source.data.label} ${voltageV} V auxiliary rail` })));
    }
    default:
      return passThroughTypes.has(source.data.componentType) ? upstream(viaBus) : empty;
  }
}

/** DIYFPV "Danger": battery voltage reaching a regulated input destroys it on first power-up. */
export function supplyVoltageIssues(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): ValidationIssue[] {
  const graph = powerGraph(nodes, connections);
  const issues: ValidationIssue[] = [];
  for (const node of nodes) {
    const window = supplyWindow(node);
    if (!window) continue;
    const trace = traceSupply(node.id, graph);
    if (!trace.voltages.length) continue;
    const fits = trace.voltages.some(({ voltageV }) => voltageV >= window.minV - 1e-9 && voltageV <= window.maxV + 1e-9);
    if (fits) continue;
    const over = trace.voltages.every(({ voltageV }) => voltageV > window.maxV);
    const supplied = trace.voltages.map(({ voltageV, from }) => `${volts(voltageV)} from ${from}`).join(" or ");
    const range = Number.isFinite(window.maxV) ? `${volts(window.minV)}–${volts(window.maxV)}` : `at least ${volts(window.minV)}`;
    issues.push({
      id: `supply-${node.id}-${over ? "overvoltage" : "undervoltage"}`,
      severity: over ? "error" : "warning",
      title: over ? "Supply voltage exceeds input rating" : "Supply voltage below input rating",
      message: `${node.data.label} receives ${supplied}, outside its ${window.basis} of ${range}. ${over
        ? "Feed it from a matching regulated rail before connecting the battery."
        : "Confirm the supply range or feed it from a rail that matches the input."}`,
      nodeIds: [...new Set([node.id, ...trace.sourceIds])],
      edgeIds: trace.edgeIds
    });
  }
  return issues;
}

/** A closed power loop has no energy source, yet every input in it looks fed. */
export function powerLoopIssues(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): ValidationIssue[] {
  const graph = powerGraph(nodes, connections);
  const issues: ValidationIssue[] = [];
  const reported = new Set<string>();
  for (const start of graph.feedOf.keys()) {
    const chain: string[] = [];
    let current: string | undefined = start;
    while (current && !chain.includes(current) && !reported.has(current)) {
      chain.push(current);
      current = graph.feedOf.get(current)?.source;
    }
    if (!current || reported.has(current)) {
      chain.forEach((id) => reported.add(id));
      continue;
    }
    const loop = chain.slice(chain.indexOf(current));
    chain.forEach((id) => reported.add(id));
    issues.push({
      id: `power-loop-${[...loop].sort()[0]}`,
      severity: "error",
      title: "Power loop without a source",
      message: `${loop.map((id) => graph.byId.get(id)?.data.label ?? id).join(" → ")} feed each other in a closed loop with no battery. Break the loop and feed it from the battery path.`,
      nodeIds: loop,
      edgeIds: loop.map((id) => graph.feedOf.get(id)!.id)
    });
  }
  return issues;
}

export interface SerialAllocation {
  controller: DesignNode;
  profile: FlightControllerProfile;
  devices: DesignNode[];
  rcInput?: DesignNode;
}

/** Devices sharing the controller's grouped UART handle each need their own serial port. */
export function controllerSerialAllocations(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): SerialAllocation[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const order = new Map(nodes.map((node, index) => [node.id, index]));
  const uartEdges = connections.filter((edge) => {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    return source && target && getPort(source.data.componentType, edge.sourceHandle)?.kind === "uart" &&
      getPort(target.data.componentType, edge.targetHandle)?.kind === "uart";
  });
  return nodes.filter((node) => node.data.componentType === "flight-controller").flatMap((controller) => {
    const profile = flightControllerProfile(controller);
    if (!profile) return [];
    const visited = new Set([controller.id]);
    const pending = [controller.id];
    const devices: DesignNode[] = [];
    while (pending.length) {
      const current = pending.pop()!;
      for (const edge of uartEdges) {
        const nextId = edge.source === current ? edge.target : edge.target === current ? edge.source : undefined;
        const next = nextId && byId.get(nextId);
        if (!next || visited.has(next.id)) continue;
        visited.add(next.id);
        const type = next.data.componentType;
        if (type === "wiring-harness") pending.push(next.id);
        // A SITL bridge endpoint is software, not a physical serial port.
        else if (type !== "flight-controller" && type !== "virtual-telemetry") devices.push(next);
      }
    }
    devices.sort((left, right) => order.get(left.id)! - order.get(right.id)!);
    const rcInput = devices.find((device) => device.data.componentType === "rc-receiver" &&
      profile.rcInputProtocols.includes(String(device.data.properties.protocol)));
    return [{ controller, profile, devices: devices.filter((device) => device !== rcInput), rcInput }];
  });
}

export function serialPortIssues(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): ValidationIssue[] {
  return controllerSerialAllocations(nodes, connections).flatMap(({ controller, profile, devices }) => devices.length <= profile.serialPorts ? [] : [{
    id: `serial-${controller.id}-capacity`,
    severity: "error" as const,
    title: "Serial ports exhausted",
    message: `${controller.data.label} (${profile.board}) has ${profile.serialPorts} usable serial port${profile.serialPorts === 1 ? "" : "s"}, but ${devices.length} devices need one: ${devices.map((device) => device.data.label).join(", ")}. Move a sensor to CAN or I2C, use the dedicated RC input where the receiver protocol allows it, or choose a controller with more UARTs.`,
    nodeIds: [controller.id, ...devices.map((device) => device.id)]
  }]);
}

/** Parses "10x4.5", "5x4.3x3", '7"', "10 in" or "254 mm" to a diameter in millimetres. */
export function parsePropDiameterMm(value: unknown): number | undefined {
  const text = String(value ?? "").trim().toLowerCase();
  const millimetres = text.match(/^(\d+(?:\.\d+)?)\s*mm\b/);
  if (millimetres) return Number(millimetres[1]) || undefined;
  const inches = text.match(/^(\d+(?:\.\d+)?)\s*(?:in(?:ch(?:es)?)?\b|"|″)?\s*(?:[x×*]|$)/);
  const diameter = inches ? Number(inches[1]) : NaN;
  return diameter > 0 && diameter <= 80 ? diameter * 25.4 : undefined;
}

/** Wheelbase that leaves the minimum tip gap between adjacent rotors, rounded up to 10 mm. */
export function minimumWheelbaseMm(rotorCount: number, propDiameterMm: number) {
  if (rotorCount < 2 || propDiameterMm <= 0) return 0;
  return Math.ceil(propDiameterMm * (1 + propTipGapRatio) / Math.sin(Math.PI / rotorCount) / 10) * 10;
}

/** Adjacent rotors on a symmetric N-rotor frame sit wheelbase × sin(π/N) apart. */
export function propellerClearanceIssues(nodes: readonly DesignNode[], settings: SimulationSettings): ValidationIssue[] {
  if (settings.vehicle !== "ArduCopter") return [];
  const motors = nodes.filter((node) => node.data.componentType === "motor" && node.data.properties.propulsionRole !== "Ground drive" && node.data.properties.propulsionRole !== "Cruise");
  const sized = motors.map((motor) => ({ motor, diameterMm: parsePropDiameterMm(motor.data.properties.propSize) }))
    .filter((item): item is { motor: DesignNode; diameterMm: number } => item.diameterMm !== undefined);
  if (!sized.length) return [];
  const largest = sized.reduce((best, item) => item.diameterMm > best.diameterMm ? item : best);
  return nodes.filter((node) => node.data.componentType === "frame").flatMap((frame): ValidationIssue[] => {
    const airframe = airframeOption(normalizeAirframeValue(String(frame.data.properties.layout ?? settings.frame)));
    const wheelbaseMm = propertyNumber(frame, "wheelbaseMm");
    if (airframe.vehicle !== "ArduCopter" || airframe.rotorCount < 2 || wheelbaseMm <= 0) return [];
    const spacingMm = wheelbaseMm * Math.sin(Math.PI / airframe.rotorCount);
    const gapMm = spacingMm - largest.diameterMm;
    if (gapMm >= largest.diameterMm * propTipGapRatio) return [];
    const overlap = gapMm <= 0;
    const prop = `${Number((largest.diameterMm / 25.4).toFixed(1))}" (${Math.round(largest.diameterMm)} mm)`;
    return [{
      id: `frame-${frame.id}-prop-${overlap ? "overlap" : "clearance"}`,
      severity: overlap ? "error" : "warning",
      title: overlap ? "Propellers overlap" : "Propeller tip clearance is tight",
      message: `${airframe.label} motors on a ${wheelbaseMm} mm wheelbase sit ${Math.round(spacingMm)} mm apart; ${prop} propellers ${overlap
        ? `overlap by ${Math.round(-gapMm)} mm`
        : `leave a ${Math.round(gapMm)} mm tip gap, under the ${Math.round(propTipGapRatio * 100)} % design margin`}. Use a wheelbase of at least ${minimumWheelbaseMm(airframe.rotorCount, largest.diameterMm)} mm or smaller propellers.`,
      nodeIds: [frame.id, ...sized.map(({ motor }) => motor.id)]
    }];
  });
}

function upstreamBatteries(nodeId: string, graph: PowerGraph) {
  const batteries: DesignNode[] = [];
  const visited = new Set<string>();
  for (let current = graph.feedOf.get(nodeId)?.source; current && !visited.has(current); current = graph.feedOf.get(current)?.source) {
    visited.add(current);
    const node = graph.byId.get(current);
    if (node?.data.componentType === "battery") batteries.push(node);
  }
  return batteries;
}

/** Motor ratings recorded from a datasheet are checked against their ESC and pack. */
export function propulsionMatchIssues(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): ValidationIssue[] {
  const graph = powerGraph(nodes, connections);
  const issues: ValidationIssue[] = [];
  for (const motor of nodes.filter((node) => node.data.componentType === "motor")) {
    const escEdge = graph.feedOf.get(motor.id);
    const esc = escEdge && graph.byId.get(escEdge.source);
    const motorCurrentA = propertyNumber(motor, "maxCurrentA");
    const escCurrentA = esc?.data.componentType === "esc" ? propertyNumber(esc, "maxAmps") : 0;
    if (esc && motorCurrentA > 0 && escCurrentA > 0 && escCurrentA < motorCurrentA) {
      issues.push({
        id: `motor-${motor.id}-esc-current`, severity: "warning", title: "ESC current below motor maximum",
        message: `${esc.data.label} is rated ${escCurrentA} A continuous, below ${motor.data.label}'s ${motorCurrentA} A maximum. Choose an ESC rated at or above the motor's maximum current, or confirm the propeller keeps the draw within the ESC rating.`,
        nodeIds: [esc.id, motor.id], edgeIds: [escEdge.id]
      });
    }
    const maxCells = propertyNumber(motor, "maxCells");
    if (maxCells <= 0) continue;
    const pack = esc && upstreamBatteries(esc.id, graph).find((battery) => batteryMetrics(battery.data.properties).seriesCells > maxCells);
    if (pack) {
      const metrics = batteryMetrics(pack.data.properties);
      issues.push({
        id: `motor-${motor.id}-cells`, severity: "warning", title: "Motor cell rating exceeded",
        message: `${motor.data.label} is rated to ${maxCells}S, but ${pack.data.label} is ${metrics.seriesCells}S (${volts(metrics.fullVoltageV)} full). Higher voltage raises RPM and current; reduce the pack voltage or the propeller load.`,
        nodeIds: [pack.id, motor.id]
      });
    }
  }
  return issues;
}

/** A harness rating cannot exceed what its power-wire gauge carries. */
export function harnessAmpacityIssues(nodes: readonly DesignNode[]): ValidationIssue[] {
  return nodes.filter((node) => node.data.componentType === "wiring-harness").flatMap((harness) => {
    const ratingA = propertyNumber(harness, "maxCurrentA");
    const awg = Math.round(propertyNumber(harness, "powerWireAwg"));
    const ampacityA = chassisWireAmpacityA[awg];
    return ampacityA && ratingA > ampacityA ? [{
      id: `harness-${harness.id}-ampacity`, severity: "warning" as const, title: "Harness rating exceeds wire ampacity",
      message: `${harness.data.label} is rated ${ratingA} A on ${awg} AWG power wire; conservative chassis-wiring ampacity for ${awg} AWG is ${ampacityA} A. Use a heavier gauge or lower the documented harness rating to the conductor's verified limit.`,
      nodeIds: [harness.id]
    }] : [];
  });
}

/** The nearest upstream fuse must trip at or below the harness rating it protects. */
export function fuseCoordinationIssues(nodes: readonly DesignNode[], connections: readonly DesignEdge[]): ValidationIssue[] {
  const graph = powerGraph(nodes, connections);
  const issues: ValidationIssue[] = [];
  for (const harness of nodes.filter((node) => node.data.componentType === "wiring-harness")) {
    const ratingA = propertyNumber(harness, "maxCurrentA");
    if (ratingA <= 0) continue;
    const path: DesignEdge[] = [];
    const visited = new Set<string>();
    let protection: DesignNode | undefined;
    for (let edge = graph.feedOf.get(harness.id); edge && !visited.has(edge.source); edge = graph.feedOf.get(edge.source)) {
      visited.add(edge.source);
      path.push(edge);
      const upstream = graph.byId.get(edge.source);
      if (upstream?.data.componentType === "fuse" || upstream?.data.componentType === "power-distribution-board" && upstream.data.properties.protectedOutputs === true) {
        protection = upstream;
        break;
      }
    }
    const tripA = protection?.data.componentType === "fuse" ? propertyNumber(protection, "ratingAmps") : 0;
    if (protection && tripA > ratingA) {
      issues.push({
        id: `harness-${harness.id}-fuse-coordination`, severity: "warning", title: "Fuse does not protect the harness",
        message: `${protection.data.label} trips at ${tripA} A, above ${harness.data.label}'s ${ratingA} A rating, so a harness fault can overheat the wire before the fuse opens. Add a branch fuse at or below ${ratingA} A, or feed the harness from protected distribution outputs.`,
        nodeIds: [protection.id, harness.id], edgeIds: path.map((edge) => edge.id)
      });
    }
  }
  return issues;
}

export function integrationRuleIssues(nodes: readonly DesignNode[], connections: readonly DesignEdge[], settings: SimulationSettings): ValidationIssue[] {
  return [
    ...supplyVoltageIssues(nodes, connections),
    ...powerLoopIssues(nodes, connections),
    ...serialPortIssues(nodes, connections),
    ...propellerClearanceIssues(nodes, settings),
    ...propulsionMatchIssues(nodes, connections),
    ...harnessAmpacityIssues(nodes),
    ...fuseCoordinationIssues(nodes, connections)
  ];
}
