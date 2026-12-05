import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const baseUrl = process.env.UAV_LAB_URL || "http://127.0.0.1:5173/";
const browser = await chromium.launch({ headless: true, channel: process.env.UAV_LAB_BROWSER_CHANNEL });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
page.setDefaultTimeout(10000);
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

const apiResponses = {
  "/api/system": { sitl: { available: false, notes: [] } },
  "/api/components/custom": { components: [] },
  "/api/gazebo/status": { supported: false, tools: {}, packages: [], notes: [] },
  "/api/logs": { logs: [] },
  "/api/mission/status": { mission: null },
  "/api/telemetry": { listener: { active: false }, vehicles: [] }
};
await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
await page.route("**/api/**", (route) => {
  const request = route.request();
  const pathname = new URL(request.url()).pathname;
  if (pathname === "/api/designs" && request.method() === "POST") {
    return route.fulfill({ json: { design: request.postDataJSON() } });
  }
  return route.fulfill({ json: apiResponses[pathname] ?? {}, status: pathname in apiResponses ? 200 : 404 });
});

const scenario = page.getByRole("combobox", { name: "Scenario", exact: true });
const run = page.getByRole("button", { name: "Run Scenario Checks", exact: true });
const result = page.getByRole("region", { name: "Offline scenario result" });
const evidence = page.getByRole("button", { name: /^Offline scenario check/ });
const distance = page.getByRole("spinbutton", { name: /^Mission distance/ });
const gust = page.getByRole("spinbutton", { name: /^Gust/ });

async function openFixture(design, name) {
  await page.getByLabel("Load workspace file", { exact: true }).setInputFiles({
    name: `${name}.json`, mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...design, name }))
  });
  await page.waitForFunction((projectName) => document.querySelector('[aria-label="Project name"]').value === projectName, name);
  await page.getByRole("button", { name: "SITL", exact: true }).click();
}

async function expectCheck(label, status, detail) {
  const check = result.locator("p").filter({ hasText: `${label}:` });
  await check.getByText(status, { exact: true }).waitFor();
  if (detail) assert.match(await check.textContent(), detail);
}

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save .saq", exact: true }).click();
  const starter = JSON.parse(await readFile(await (await pendingDownload).path(), "utf8")).design;

  await page.getByRole("button", { name: "SITL", exact: true }).click();
  assert.deepEqual(await scenario.locator("option").evaluateAll((options) => options.map((option) => option.value)), [
    "nominal", "wind-gust", "low-battery", "gps-denied", "payload-endurance", "sensor-failure"
  ]);
  await run.click();
  await expectCheck("Mission reserve", "PASS", /estimated to the low-battery threshold/);
  await evidence.getByText("Checks passed", { exact: true }).waitFor();
  await distance.fill("0");
  await page.getByText(/Design changed since the last run/).waitFor();
  await evidence.getByText("Not run", { exact: true }).waitFor();
  await run.click();
  await expectCheck("Mission reserve", "SKIP", /No mission distance/);

  await scenario.selectOption("wind-gust");
  await run.click();
  await expectCheck("Wind envelope", "CHECK", /positive gust speed/);
  await evidence.getByText("Needs attention", { exact: true }).waitFor();
  await gust.fill("2");
  await run.click();
  await expectCheck("Wind envelope", "PASS", /75% of estimated vehicle speed/);
  await gust.fill("60");
  await run.click();
  await expectCheck("Wind envelope", "CHECK", /60 m\/s gust/);
  await gust.fill("0");

  await scenario.selectOption("low-battery");
  await page.getByRole("combobox", { name: "Low action", exact: true }).selectOption("Warn");
  await run.click();
  await expectCheck("Battery thresholds", "PASS", /20% low .*10% critical/);
  await expectCheck("Battery responses", "CHECK", /Choose an automatic response/);
  await page.getByRole("combobox", { name: "Low action", exact: true }).selectOption("RTL");
  await run.click();
  await expectCheck("Battery responses", "PASS", /Low: RTL\. Critical: Land/);
  await page.getByRole("spinbutton", { name: /^Critical reserve/ }).fill("25");
  await run.click();
  await expectCheck("Battery thresholds", "CHECK", /critical < low/);

  await scenario.selectOption("sensor-failure");
  await run.click();
  await expectCheck("Sensor failure coverage", "PASS", /2 navigation or environment sensors linked/);
  const disconnectedCompass = { ...starter, edges: starter.edges.filter((edge) => edge.id !== "e-compass-fc") };
  await openFixture(disconnectedCompass, "Disconnected compass");
  await scenario.selectOption("sensor-failure");
  await run.click();
  await expectCheck("Sensor failure coverage", "CHECK", /1 navigation or environment sensor/);

  const makeNode = (id, type) => ({ id, position: { x: 600, y: 450 }, data: { componentType: type, properties: {} } });
  const route = (id, source, sourceHandle, target, targetHandle) => ({ id, source, sourceHandle, target, targetHandle });
  const sensors = [makeNode("flow-test", "optical-flow"), makeNode("range-test", "rangefinder")];
  const withSensors = { ...starter, nodes: [...starter.nodes, ...sensors] };
  await openFixture(withSensors, "Disconnected local position sensors");
  await scenario.selectOption("gps-denied");
  await run.click();
  await expectCheck("Local-position sensors", "CHECK", /Optical flow needs a controller data link\. Rangefinder needs a controller data link/);
  withSensors.edges = [
    ...starter.edges,
    route("flow-data", "flow-test", "i2c-out", "fc-1", "i2c-in"),
    route("range-data", "range-test", "uart-out", "fc-1", "uart-in"),
    ...sensors.flatMap(({ id }) => [route(`${id}-power`, "pm-1", "power-out", id, "power-in"), route(`${id}-mount`, "frame-1", "mount-out", id, "mount-in")])
  ];
  await openFixture(withSensors, "Linked local position sensors");
  await scenario.selectOption("gps-denied");
  await run.click();
  await expectCheck("Local-position sensors", "PASS", /Optical flow linked\. Rangefinder linked/);

  await scenario.selectOption("payload-endurance");
  await distance.fill("0");
  await run.click();
  await expectCheck("Mission reserve", "CHECK", /positive mission distance/);
  await expectCheck("Payload inputs", "CHECK", /positive mass/);
  const withPayload = { ...starter, nodes: [...starter.nodes, makeNode("camera-test", "camera")] };
  await openFixture(withPayload, "Payload endurance fixture");
  await scenario.selectOption("payload-endurance");
  await run.click();
  await expectCheck("Payload inputs", "PASS", /installed payload mass/);
  await distance.fill("1000");
  await run.click();
  await expectCheck("Mission reserve", "CHECK", /20% target/);

  const noBattery = { ...starter, nodes: starter.nodes.filter((node) => node.id !== "battery-1"), edges: starter.edges.filter((edge) => edge.source !== "battery-1") };
  await openFixture(noBattery, "Missing energy data");
  await run.click();
  await expectCheck("Mission reserve", "CHECK", /Range is unavailable/);

  const motorIds = new Set(starter.nodes.filter((node) => node.data.componentType === "motor").map((node) => node.id));
  const noMotors = {
    ...starter,
    nodes: starter.nodes.filter((node) => !motorIds.has(node.id)),
    edges: starter.edges.filter((edge) => !motorIds.has(edge.source) && !motorIds.has(edge.target))
  };
  await openFixture(noMotors, "No propulsion installed");
  await scenario.selectOption("wind-gust");
  await gust.fill("2");
  await run.click();
  await expectCheck("Wind envelope", "CHECK", /Speed is unavailable.*Add a propulsion motor/);

  const insufficientLift = {
    ...starter,
    nodes: starter.nodes.map((node) => motorIds.has(node.id)
      ? { ...node, data: { ...node.data, properties: { ...node.data.properties, thrustGrams: 50 } } }
      : node)
  };
  await openFixture(insufficientLift, "Insufficient estimated lift");
  await run.click();
  await expectCheck("Mission reserve", "CHECK", /Range is unavailable.*Estimated thrust does not exceed vehicle weight/);
  assert.deepEqual(pageErrors, []);
  console.log("Offline scenario smoke passed for all six scenarios, missing or insufficient propulsion, unavailable estimates, and stale evidence.");
} finally {
  await browser.close();
}
