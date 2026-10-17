import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { MarkerType } from "@xyflow/react";

const sourceRoot = fileURLToPath(new URL("../src/", import.meta.url));
const requirePackage = createRequire(import.meta.url);
const loaded = new Map();
function loadTypeScript(relativeFile) {
  const file = path.resolve(sourceRoot, relativeFile);
  if (loaded.has(file)) return loaded.get(file).exports;
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const module = { exports: {} };
  loaded.set(file, module);
  new Function("require", "module", "exports", outputText)((specifier) => {
    if (specifier === "@xyflow/react") return { MarkerType };
    if (specifier.startsWith(".") && specifier.endsWith(".js")) return requirePackage(path.resolve(path.dirname(file), specifier));
    return loadTypeScript(path.relative(sourceRoot, path.resolve(path.dirname(file), `${specifier}.ts`)));
  }, module, module.exports);
  return module.exports;
}

const { validateDesign } = loadTypeScript("domain/validators.ts");
const { assessEngineeringDomains } = loadTypeScript("domain/engineeringDomains.ts");
const { autoWireSuggestions } = loadTypeScript("domain/autoWire.ts");
const { createStarterDesign } = loadTypeScript("domain/starterDesign.ts");
const { createMissionDesign, defaultNewMissionDraft } = loadTypeScript("domain/missionTemplates.ts");
const { defaultPropertiesForComponent } = loadTypeScript("domain/componentCatalog.ts");
const { defaultSettings } = loadTypeScript("domain/design.ts");
const { minimumWheelbaseMm, parsePropDiameterMm } = loadTypeScript("domain/integrationRules.ts");

const issues = (design) => validateDesign(design.nodes, design.edges, design.settings).issues;
const issue = (design, id) => issues(design).find((item) => item.id === id);
const check = (design, domain, id) => assessEngineeringDomains(design.nodes, design.edges, design.settings)
  .find((item) => item.id === domain).checks.find((item) => item.id === id);
const wire = (source, sourceHandle, target, targetHandle) => ({ id: `${source}:${sourceHandle}->${target}:${targetHandle}`, source, sourceHandle, target, targetHandle });
const node = (type, id, properties = {}) => ({ id, type: "componentNode", position: { x: 0, y: 0 },
  data: { componentType: type, label: id, properties: { ...defaultPropertiesForComponent(type), ...properties } } });
const props = (design, id) => design.nodes.find((item) => item.id === id).data.properties;
const allSystems = ["camera", "companion-computer", "rangefinder", "optical-flow", "rc-receiver", "parachute"];
const mission = (overrides = {}) => createMissionDesign({ ...defaultNewMissionDraft(), ...overrides });
const rewire = (design, edgeId, change) => { design.edges = design.edges.map((item) => item.id === edgeId ? { ...item, ...change } : item); };

test("battery voltage on a 5 V input is a blocking error on the exact feed and clears after repair", () => {
  const design = createStarterDesign();
  assert.deepEqual(issues(design).filter((item) => item.id.startsWith("supply-")), []);
  rewire(design, "e-pm-gps-power", { source: "battery-1" });
  const danger = issue(design, "supply-gps-1-overvoltage");
  assert.equal(danger.severity, "error");
  assert.deepEqual(danger.edgeIds, ["e-pm-gps-power"], "the new wire is the one Assisted mode refuses");
  assert.match(danger.message, /16\.8 V from 4S Battery at full charge.*4\.5 V–5\.5 V/);
  rewire(design, "e-pm-gps-power", { source: "pm-1" });
  assert.equal(issue(design, "supply-gps-1-overvoltage"), undefined);
});

test("a distribution board only supplies 5 V loads from a matching auxiliary rail", () => {
  const design = mission({ systems: ["rc-receiver"] });
  assert.equal(issues(design).some((item) => item.id.startsWith("supply-")), false);
  props(design, "pdb-1").auxVoltage = "None";
  const raw = issue(design, "supply-radio-1-overvoltage");
  assert.ok(raw, "harness loads reach the battery bus when the board has no auxiliary rail");
  assert.deepEqual(raw.edgeIds, ["e-harness-radio", "e-pdb-harness", "e-fuse-pdb", "e-battery-fuse"]);
  assert.ok(issue(design, "supply-rc-receiver-mission-overvoltage"));
  props(design, "pdb-1").auxVoltage = "12 V";
  assert.match(issue(design, "supply-radio-1-overvoltage").message, /12 V from Protected Power Distribution 12 V auxiliary rail/);
  props(design, "pdb-1").auxVoltage = "5 V + 12 V";
  assert.equal(issues(design).some((item) => item.id.startsWith("supply-")), false);
});

test("a power module regulates for its own loads but passes battery voltage through a distribution bus", () => {
  const nodes = [node("battery", "battery"), node("power-module", "pm"), node("power-distribution-board", "pdb", { auxVoltage: "None" }), node("gps", "gps")];
  const direct = { nodes, edges: [wire("battery", "power-out", "pm", "power-in"), wire("pm", "power-out", "gps", "power-in")], settings: defaultSettings };
  assert.equal(issues(direct).some((item) => item.id.startsWith("supply-")), false);
  const viaBus = { nodes, settings: defaultSettings, edges: [wire("battery", "power-out", "pm", "power-in"), wire("pm", "power-out", "pdb", "power-in"), wire("pdb", "power-out", "gps", "power-in")] };
  assert.match(issue(viaBus, "supply-gps-overvoltage").message, /16\.8 V from battery at full charge/);
});

test("controller supply windows follow the selected board, and recorded product ranges override defaults", () => {
  const design = createStarterDesign();
  props(design, "fc-1").board = "Matek H743";
  const low = issue(design, "supply-fc-1-undervoltage");
  assert.equal(low.severity, "warning");
  assert.match(low.message, /5\.2 V from Power Module regulator.*Matek H743-WING battery input of 9 V–36 V/);
  rewire(design, "e-pm-fc-power", { source: "battery-1" });
  assert.equal(issues(design).some((item) => item.id.startsWith("supply-fc-1")), false, "a 4S pack suits the Matek battery input");
  props(design, "fc-1").board = "Pixhawk 6C";
  assert.equal(issue(design, "supply-fc-1-overvoltage").severity, "error");
  props(design, "fc-1").board = "SITL-only";
  assert.equal(issues(design).some((item) => item.id.startsWith("supply-fc-1")), false, "a simulated board has no electrical input");

  const gps = createStarterDesign();
  props(gps, "pm-1").regulatedVoltage = 5.4;
  assert.equal(issue(gps, "supply-gps-1-overvoltage"), undefined, "5.4 V is inside the generic 5 V window");
  props(gps, "gps-1").specInputMaxV = 5.25;
  assert.match(issue(gps, "supply-gps-1-overvoltage").message, /recorded product input range of 4\.5 V–5\.25 V/);
});

test("servo supply follows its rated voltage", () => {
  const design = mission({ vehicle: "ArduPlane", frame: "fixed-wing" });
  assert.equal(issues(design).some((item) => item.id.startsWith("supply-servo")), false);
  rewire(design, "e-regulated-servo-1", { source: "battery-1" });
  assert.match(issue(design, "supply-servo-1-overvoltage").message, /5 V rated servo supply of 4 V–6\.25 V/);
});

test("a wire that would overvolt an input is refused like DIYFPV's assisted mode", () => {
  const design = createStarterDesign();
  design.edges = design.edges.filter((item) => item.id !== "e-pm-radio-power");
  const candidate = wire("battery-1", "power-out", "radio-1", "power-in");
  const blocking = validateDesign(design.nodes, [...design.edges, candidate], design.settings).issues
    .find((item) => item.severity === "error" && item.edgeIds?.includes(candidate.id));
  assert.equal(blocking?.id, "supply-radio-1-overvoltage");
});

test("serial devices are counted per controller and supported receivers use the RC input", () => {
  const design = mission({ systems: allSystems });
  const capacity = () => check(design, "wiring-buses", "serial-capacity");
  assert.equal(issue(design, "serial-fc-1-capacity"), undefined);
  assert.match(capacity().detail, /5 of 5 serial ports used/);
  design.nodes.push(node("adsb-remote-id", "adsb"));
  design.edges.push(wire("adsb", "uart-out", "fc-1", "uart-in"), wire("pm-1", "power-out", "adsb", "power-in"));
  const exhausted = issue(design, "serial-fc-1-capacity");
  assert.equal(exhausted.severity, "error");
  assert.match(exhausted.message, /Cube Orange\+\) has 5 usable serial ports, but 6 devices need one/);
  assert.equal(capacity().passed, false);
  props(design, "rc-receiver-mission").protocol = "SBUS";
  assert.equal(issue(design, "serial-fc-1-capacity"), undefined, "S.Bus moves to the Cube's dedicated RC input");
  assert.match(capacity().detail, /Pilot Control Receiver on the RC input/);
  props(design, "fc-1").board = "Matek H743";
  assert.equal(issue(design, "serial-fc-1-capacity"), undefined, "seven Matek UARTs cover six devices");
  props(design, "fc-1").serialPorts = 5;
  assert.ok(issue(design, "serial-fc-1-capacity"), "the Matek RC pad is a UART, so the receiver still needs a port");
  props(design, "fc-1").board = "Pixhawk 6X";
  props(design, "fc-1").serialPorts = 0;
  assert.equal(capacity().passed, true);
});

test("harness-routed serial devices count and a SITL bridge does not", () => {
  const nodes = [node("flight-controller", "fc"), node("wiring-harness", "loom"), node("gps", "gps"), node("telemetry-radio", "radio"), node("virtual-telemetry", "sitl")];
  const design = { nodes, settings: defaultSettings, edges: [
    wire("gps", "uart-out", "loom", "uart-in"), wire("loom", "uart-out", "fc", "uart-in"),
    wire("fc", "uart-out", "radio", "uart-in"), wire("fc", "uart-out", "sitl", "uart-in")
  ] };
  props(design, "fc").serialPorts = 1;
  assert.match(issue(design, "serial-fc-capacity").message, /2 devices need one: gps, radio/);
});

test("propeller size parsing and the clearance-derived wheelbase", () => {
  assert.equal(parsePropDiameterMm("10x4.5"), 254);
  assert.equal(parsePropDiameterMm("5x4.3x3"), 127);
  assert.equal(parsePropDiameterMm('7"'), 7 * 25.4);
  assert.equal(parsePropDiameterMm("10 in"), 254);
  assert.equal(parsePropDiameterMm("254 mm"), 254);
  for (const unknown of ["", "None (wheel / track drive)", "1045", "large"]) assert.equal(parsePropDiameterMm(unknown), undefined, unknown);
  assert.equal(minimumWheelbaseMm(4, 254), 400);
  assert.equal(minimumWheelbaseMm(6, 254), 560);
  assert.equal(minimumWheelbaseMm(1, 254), 0);
});

test("propellers that overlap or crowd on the wheelbase are reported and clear after resizing", () => {
  const design = createStarterDesign();
  assert.equal(issues(design).some((item) => item.id.includes("-prop-")), false);
  props(design, "frame-1").layout = "hexa-x";
  const overlap = issue(design, "frame-frame-1-prop-overlap");
  assert.equal(overlap.severity, "error");
  assert.match(overlap.message, /Hexa X motors on a 450 mm wheelbase sit 225 mm apart; 10" \(254 mm\) propellers overlap by 29 mm.*at least 560 mm/);
  assert.equal(check(design, "mechanical-mounting", "prop-clearance").passed, false);
  props(design, "frame-1").wheelbaseMm = 520;
  assert.equal(issue(design, "frame-frame-1-prop-clearance").severity, "warning");
  assert.equal(check(design, "mechanical-mounting", "prop-clearance").passed, true, "a tight gap is a review warning, not an overlap");
  props(design, "frame-1").wheelbaseMm = 560;
  assert.equal(issues(design).some((item) => item.id.includes("-prop-")), false);
  assert.equal(check(design, "mechanical-mounting", "prop-clearance").passed, true);
});

test("mission templates size multirotor frames for their propellers", () => {
  assert.equal(props(mission({ frame: "quad-x" }), "frame-1").wheelbaseMm, 450);
  assert.equal(props(mission({ frame: "hexa-x" }), "frame-1").wheelbaseMm, 560);
  assert.equal(props(mission({ frame: "octa-x" }), "frame-1").wheelbaseMm, 740);
  assert.equal(props(mission({ vehicle: "ArduPlane", frame: "quadplane" }), "frame-1").wheelbaseMm, 450);
});

test("recorded motor limits are checked against the driving ESC and the pack", () => {
  const design = createStarterDesign();
  props(design, "motor-1").maxCurrentA = 45;
  const current = issue(design, "motor-motor-1-esc-current");
  assert.match(current.message, /ESC 1 is rated 35 A continuous, below Motor 1's 45 A maximum/);
  assert.deepEqual(current.edgeIds, ["e-esc1-m1"]);
  assert.equal(check(design, "propulsion", "propulsion-ratings").passed, false);
  props(design, "esc-1").maxAmps = 50;
  assert.equal(issue(design, "motor-motor-1-esc-current"), undefined);
  props(design, "motor-2").maxCells = 3;
  assert.match(issue(design, "motor-motor-2-cells").message, /rated to 3S, but 4S Battery is 4S \(16\.8 V full\)/);
  props(design, "motor-2").maxCells = 6;
  assert.equal(check(design, "propulsion", "propulsion-ratings").passed, true);
});

test("harness ratings respect wire ampacity, and an oversized upstream fuse is a review warning", () => {
  const design = mission();
  assert.equal(check(design, "electrical-power", "wire-rating").passed, true);
  props(design, "harness-1").maxCurrentA = 60;
  assert.match(issue(design, "harness-harness-1-ampacity").message, /60 A on 12 AWG.*12 AWG is 41 A/);
  assert.equal(check(design, "electrical-power", "wire-rating").passed, false);
  props(design, "harness-1").maxCurrentA = 40;
  assert.equal(check(design, "electrical-power", "wire-rating").passed, true);
  assert.equal(issue(design, "harness-harness-1-fuse-coordination"), undefined, "protected distribution outputs guard the harness");
  props(design, "pdb-1").protectedOutputs = false;
  const coordination = issue(design, "harness-harness-1-fuse-coordination");
  assert.equal(coordination.severity, "warning");
  assert.match(coordination.message, /Main Protection trips at 80 A, above Documented Wiring Harness's 40 A rating/);
  assert.deepEqual(coordination.edgeIds, ["e-pdb-harness", "e-fuse-pdb"]);
  assert.equal(check(design, "electrical-power", "wire-rating").passed, true, "coordination is reviewed in validation, like module current");
  props(design, "fuse-1").ratingAmps = 40;
  assert.equal(issue(design, "harness-harness-1-fuse-coordination"), undefined);
});

test("the starter design's harness auto-fix still completes the wire-rating check", () => {
  const design = createStarterDesign();
  assert.equal(check(design, "electrical-power", "wire-rating").passed, false);
  design.nodes.push(node("wiring-harness", "harness-fix"));
  design.edges.push(wire("pm-1", "power-out", "harness-fix", "power-in"));
  assert.equal(check(design, "electrical-power", "wire-rating").passed, true);
  assert.equal(issue(design, "harness-harness-fix-fuse-coordination").severity, "warning");
});

test("a closed power loop is an error even though every input in it looks fed", () => {
  const design = createStarterDesign();
  design.nodes.push(node("fuse", "fuse-a"), node("wiring-harness", "loom-a"), node("gps", "gps-2"));
  design.edges.push(wire("fuse-a", "power-out", "loom-a", "power-in"), wire("loom-a", "power-out", "fuse-a", "power-in"), wire("loom-a", "power-out", "gps-2", "power-in"));
  const loop = issues(design).find((item) => item.id.startsWith("power-loop-"));
  assert.equal(loop.severity, "error");
  assert.deepEqual(new Set(loop.nodeIds), new Set(["fuse-a", "loom-a"]));
  assert.equal(loop.edgeIds.length, 2);
  assert.equal(check(design, "electrical-power", "power-path").passed, false);
  assert.equal(issues(design).some((item) => item.id.startsWith("supply-gps-2")), false, "a loop delivers no voltage");
});

test("auto-wire never proposes a supply that overvolts an input", () => {
  const nodes = [node("battery", "battery"), node("power-distribution-board", "pdb", { auxVoltage: "12 V" }),
    node("flight-controller", "fc"), node("gps", "gps"), node("telemetry-radio", "radio")];
  const suggestions = autoWireSuggestions(nodes, [wire("battery", "power-out", "pdb", "power-in")], { ...defaultSettings, frame: "quad-x" });
  const powered = suggestions.filter((entry) => entry.targetHandle === "power-in").map((entry) => entry.targetId);
  assert.deepEqual(powered, [], "a 12 V rail must not feed the 5 V controller or peripherals");
  nodes[1].data.properties.auxVoltage = "5 V + 12 V";
  const repaired = autoWireSuggestions(nodes, [wire("battery", "power-out", "pdb", "power-in")], { ...defaultSettings, frame: "quad-x" });
  assert.deepEqual(new Set(repaired.filter((entry) => entry.targetHandle === "power-in").map((entry) => entry.targetId)), new Set(["fc", "gps", "radio"]));
});
