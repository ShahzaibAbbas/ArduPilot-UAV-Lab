import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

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
    ? loadTypeScript(path.relative(sourceRoot, path.resolve(path.dirname(file), `${specifier}.ts`)))
    : requirePackage(specifier);
  new Function("require", "module", "exports", outputText)(requireLocal, module, module.exports);
  return module.exports;
}

const { productTemplates } = loadTypeScript("domain/productTemplates.ts");
const { componentCatalog, productSpecProperties } = loadTypeScript("domain/componentCatalog.ts");
const preset = (id) => {
  const result = productTemplates.find((candidate) => candidate.id === id);
  assert.ok(result, `Missing product preset ${id}`);
  return result;
};

test("product presets can be edited using their base component's declared property values", () => {
  assert.equal(new Set(productTemplates.map(({ id }) => id)).size, productTemplates.length);
  for (const template of productTemplates) {
    const definition = componentCatalog.find(({ type }) => type === template.baseType);
    assert.ok(definition, template.id);
    const properties = new Map([...definition.properties, ...productSpecProperties].map((property) => [property.key, property]));
    for (const [key, value] of Object.entries(template.properties)) {
      const property = properties.get(key);
      const context = `${template.id}/${key}`;
      assert.ok(property, context);
      if (property.type === "select") assert.ok(property.options.includes(value), `${context}: ${value}`);
      if (property.type === "number") {
        assert.equal(typeof value, "number", context);
        assert.ok(Number.isFinite(value) && value >= property.min && value <= property.max, context);
      }
    }
  }
});

test("PM07 presets use the supplied wiring limit and keep their aliases consistent", () => {
  const properties = preset("preset-holybro-pm07-14s").properties;
  assert.equal(properties.maxAmps, 30, "90 A is a bare PCB rating, not the factory XT60 assembly rating");
  assert.equal(properties.peakAmps, 60);
  assert.equal(properties.inputCellsMax, 14);
  assert.equal(properties.regulatedVoltage, 5.2);
  assert.equal(properties.regulatedMaxAmps, 3);
  assert.deepEqual(preset("preset-holybro-pm07").properties, properties);
});

test("standard XRotor presets use PWM rather than unsupported DShot defaults", () => {
  const properties = preset("preset-hobbywing-xrotor-40a-6s").properties;
  assert.equal(properties.protocol, "PWM");
  assert.equal(properties.maxAmps, 40);
  assert.equal(properties.peakAmps, 60);
  assert.equal(properties.maxCells, 6);
  assert.equal(properties.becVoltage, 0);
  assert.deepEqual(preset("preset-hobbywing-xrotor-40a").properties, properties);
});

test("researched DroneCAN navigation presets expose a CAN port and dated primary source", () => {
  for (const id of ["preset-here3-gps", "preset-holybro-f9p-dronecan", "preset-holybro-rm3100-compass"]) {
    const template = preset(id);
    assert.equal(template.properties.interface, "DroneCAN", id);
    const definition = componentCatalog.find(({ type }) => type === template.baseType);
    assert.ok(definition.ports.some(({ id, kind, direction }) => id === "can-out" && kind === "can" && direction === "output"), id);
    assert.ok(["docs.cubepilot.org", "docs.holybro.com"].includes(new URL(template.properties.specDatasheetUrl).hostname), id);
    assert.match(template.properties.specCheckedDate, /^\d{4}-\d{2}-\d{2}$/);
  }
  const here3 = preset("preset-here3-gps").properties;
  assert.equal(here3.model, "Here3 DroneCAN");
  assert.equal(here3.rateHz, 8);
  assert.equal(here3.specMassG, 48.8, "Here3+ is a different 51.8 g variant");
  assert.match(here3.specNotes, /M8P-2/);
  assert.equal(preset("preset-holybro-rm3100-compass").properties.specModel, "DroneCAN RM3100 Compass");
  assert.ok(!preset("preset-holybro-rm3100-compass").properties.specDatasheetUrl.includes("f9p"));
});
