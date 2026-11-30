import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.UAV_LAB_URL || "http://127.0.0.1:5173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.setDefaultTimeout(12000);
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

const simulator = { available: true, source: "wsl", distro: "Test", configPath: "wsl://Test/ardupilot", notes: [] };
const requests = [];
let available = false;
let telemetryActive = false;
let nextPlanGate;
let processId;
let consoleCleared = false;

function fixturePlan(settings) {
  return {
    available,
    source: available ? simulator.source : undefined,
    headless: settings.sitlHeadless,
    telemetry: { host: "127.0.0.1", port: settings.labTelemetryPort },
    commandLine: `synthetic plan ${settings.speedup}x`,
    notes: ["A local simulation test fixture."]
  };
}

await page.route("**/api/**", async (route) => {
  const request = route.request();
  const pathname = new URL(request.url()).pathname;
  const method = request.method();
  if (pathname === "/api/sitl/plan" || pathname === "/api/sitl/launch") {
    const { settings } = request.postDataJSON();
    requests.push({ pathname, settings });
    const plan = fixturePlan(settings);
    if (pathname.endsWith("/launch")) {
      processId = 1200 + requests.length;
      return route.fulfill({ json: { pid: processId, plan } });
    }
    const gate = nextPlanGate;
    nextPlanGate = undefined;
    if (gate) await gate;
    return route.fulfill({ json: { plan } });
  }
  if (pathname === "/api/sitl/locate") {
    available = true;
    return route.fulfill({ json: { sitl: simulator } });
  }
  if (pathname === "/api/sitl/processes") {
    return route.fulfill({ json: {
      processes: processId ? [processId] : [],
      details: processId ? [{ pid: processId, vehicle: "ArduCopter", status: "running" }] : []
    } });
  }
  if (processId && pathname === `/api/sitl/processes/${processId}` && method === "DELETE") {
    const stopped = processId;
    processId = undefined;
    return route.fulfill({ json: { stopped, status: "stopped" } });
  }
  if (processId && pathname === `/api/sitl/processes/${processId}/console`) {
    if (method === "DELETE") consoleCleared = true;
    return route.fulfill({ json: {
      available: true, state: "ready", cleared: consoleCleared,
      lines: consoleCleared ? [] : [{ at: "2026-11-30T00:00:00Z", stream: "stdout", text: "Synthetic output" }]
    } });
  }
  const fixtures = {
    "/api/system": { sitl: { ...simulator, available } },
    "/api/setup/diagnostics": { ready: true, checks: [{ id: "sim", ok: true, label: "Fixture runtime" }] },
    "/api/components/custom": { components: [] },
    "/api/gazebo/status": { supported: false, notes: [] },
    "/api/logs": { logs: [] },
    "/api/telemetry": { listener: { active: telemetryActive, host: "127.0.0.1", port: 14562 }, vehicles: [] },
    "/api/mission/status": { mission: { active: false } }
  };
  return route.fulfill(fixtures[pathname] ? { json: fixtures[pathname] } : { status: 404, json: { error: "Unexpected test request" } });
});

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "SITL", exact: true }).click();
  const inspector = page.getByRole("complementary", { name: "SITL", exact: true });
  const plan = inspector.getByRole("button", { name: "Plan", exact: true });
  const telemetryPort = inspector.getByLabel("Lab telemetry UDP port");
  const speedup = inspector.getByLabel("Speedup");
  const stale = inspector.getByText("Simulation inputs changed. Select Plan to generate an updated command.", { exact: true });

  await plan.click();
  const draft = inspector.getByRole("region", { name: "Draft SITL plan", exact: true });
  await draft.getByText("synthetic plan 1x").waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0);

  await inspector.getByRole("button", { name: "Search for sim_vehicle.py" }).click();
  await stale.waitFor();
  await inspector.getByRole("button", { name: "Run Diagnostics" }).click();
  await inspector.getByText("Fixture runtime", { exact: true }).waitFor();

  const gate = Promise.withResolvers();
  nextPlanGate = gate.promise;
  const requested = page.waitForRequest("**/api/sitl/plan");
  await plan.click();
  await requested;
  await speedup.fill("2");
  gate.resolve();
  await plan.waitFor();
  await stale.waitFor();
  assert.equal(await inspector.getByText("synthetic plan 1x").count(), 0);

  await inspector.getByLabel("Physics").selectOption("json");
  await inspector.getByLabel("JSON host").fill("localhost");
  await inspector.getByLabel("Location", { exact: true }).fill("Test Field");
  await telemetryPort.fill("14561");
  await inspector.getByLabel("Run without external windows").uncheck();
  await inspector.getByLabel("Rebuild autopilot before launch").uncheck();
  const wipe = inspector.getByLabel("Wipe SITL EEPROM on next launch");
  await wipe.check();
  await inspector.getByLabel("Vehicles", { exact: true }).fill("3");
  await inspector.getByLabel("Spacing").fill("25");

  for (const layout of ["line", "grid", "circle"]) {
    await inspector.getByRole("combobox", { name: /^Layout\b/ }).selectOption(layout);
    await plan.click();
    const preview = inspector.getByRole("region", { name: "SITL plan", exact: true });
    await preview.getByText("External windows requested · Telemetry UDP 127.0.0.1:14561").waitFor();
    const { settings } = requests.at(-1);
    for (const [key, value] of Object.entries({
      physicsBackend: "json", jsonHost: "localhost", locationName: "Test Field", labTelemetryPort: 14561,
      sitlHeadless: false, sitlRebuild: false, sitlWipeOnLaunch: true, speedup: 2, swarmCount: 3, swarmSpacingM: 25, swarmLayout: layout
    })) assert.equal(settings[key], value, key);
  }

  await inspector.getByRole("button", { name: "Build & Launch", exact: true }).click();
  await inspector.getByRole("region", { name: "Last SITL launch", exact: true }).waitFor();
  assert.equal(await wipe.isChecked(), false);
  assert.equal(requests.at(-1).settings.sitlWipeOnLaunch, true);
  const output = inspector.getByRole("region", { name: "MAVProxy console" });
  await output.getByText("Synthetic output").waitFor();
  await output.getByRole("button", { name: "Clear" }).click();
  await output.getByText("No MAVProxy output captured.").waitFor();

  const reset = inspector.getByRole("button", { name: "Reset SITL", exact: true });
  await reset.click();
  await inspector.getByText("SITL reset launch started. Check Logs for build and startup progress.").waitFor();
  assert.equal(requests.at(-1).settings.sitlWipeOnLaunch, false);
  await inspector.getByRole("button", { name: "Stop SITL", exact: true }).click();
  await inspector.getByText("All managed SITL processes stopped.").waitFor();
  assert.equal(processId, undefined);

  telemetryActive = true;
  await inspector.locator('input[disabled][value="14562"]').waitFor();
  assert.equal(await telemetryPort.isDisabled(), true);
  assert.deepEqual(pageErrors, []);
  console.log("Simulation controls passed: offline and stale plans, launch options, simulated reset/stop, console and active UDP port.");
} finally {
  await browser.close();
}
