import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { runtimePorts } from "../server/runtimeConfig.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = path.join(projectRoot, "test-results");
// PORT/CLIENT_PORT select the same Vite instance `npm run dev` starts; UAV_LAB_URL overrides both.
const baseUrl = process.env.UAV_LAB_URL || runtimePorts().clientUrl;
await mkdir(outputDirectory, { recursive: true });

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    console.warn("Bundled Playwright Chromium is not available. Falling back to Microsoft Edge.");
    return await chromium.launch({ headless: true, channel: "msedge" });
  }
}

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1600, height: 1050 } });
page.setDefaultTimeout(15000);
const pageErrors = [];
const consoleErrors = [];
const unexpectedActions = [];
const report = { startedAt: new Date().toISOString(), baseUrl, passed: false, checks: [] };
page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });

// Read-only requests and the stateless parameter explanation reach the local server.
// Design saves stay in the page, and nothing launches simulators or talks to vehicles.
await page.route("**/api/**", async (route) => {
  const request = route.request();
  const pathname = new URL(request.url()).pathname;
  if (pathname.startsWith("/api/designs")) {
    await route.fulfill({ json: request.method() === "POST" ? { design: request.postDataJSON() } : { designs: [] } });
    return;
  }
  if (request.method() === "GET" || pathname === "/api/export/params/explain") return route.continue();
  unexpectedActions.push(`${request.method()} ${pathname}`);
  await route.fulfill({ status: 409, json: { error: "Survey smoke check does not operate simulators or hardware." } });
});

const tools = page.getByRole("navigation", { name: "Workspace tools", exact: true });
const openTool = (name) => tools.getByRole("button", { name, exact: true }).click();
const survey = page.locator(".survey-planner");
const surveyNotice = survey.locator("p.scenario-note[role=status]");
const statusbar = page.locator(".statusbar");
async function until(check, message) {
  const deadline = Date.now() + 15000;
  while (!(await check())) {
    if (Date.now() >= deadline) throw new Error(message);
    await page.waitForTimeout(100);
  }
}
function passed(name) {
  report.checks.push(name);
  console.log(`PASS ${name}`);
}
async function metric(label) {
  const value = survey.locator(".ai-metric-card").filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
  return value.evaluate((element) => element.textContent.trim());
}
async function openSurvey() {
  await openTool("Survey");
  await survey.waitFor();
}

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  const group = tools.locator(".navigation-group").filter({ has: page.getByRole("heading", { name: "SIMULATE & CONNECT", exact: true }) });
  await group.getByRole("button", { name: "Survey", exact: true }).click();
  await survey.waitFor();
  assert.equal(await metric("Ground resolution"), "1.64cm/px");
  assert.equal(await metric("Line spacing"), "31.5m");
  assert.equal(await metric("Trigger distance"), "15.0m");
  assert.equal(await metric("Flight lines"), "5");
  assert.equal(await metric("Photos"), "105");
  passed("default survey reports 1.64 cm/px GSD, 31.5 m spacing, 15.0 m trigger distance, 5 lines and 105 photos");

  await survey.getByRole("button", { name: "Use as mission route", exact: true }).click();
  await until(async () => (await statusbar.innerText()).includes("Survey selected for the next mission upload (24 items"), "Survey selection status was not shown.");
  await survey.getByRole("button", { name: "Mission route selected", exact: true }).waitFor();
  await openTool("Mission");
  await page.getByRole("button", { name: "Upload imported", exact: true }).waitFor();
  passed("Use as mission route selects 24 items and the Mission panel offers Upload imported");

  await openSurvey();
  await survey.getByLabel("Altitude above home", { exact: true }).fill("70");
  await until(async () => (await surveyNotice.innerText()).includes("The survey changed after it was selected"), "Stale survey notice did not appear after an edit.");
  await survey.getByRole("button", { name: "Update mission route", exact: true }).click();
  await until(async () => !(await surveyNotice.innerText()).includes("The survey changed after it was selected"), "Stale survey notice remained after updating the route.");
  assert.match(await surveyNotice.innerText(), /The Mission panel will upload this survey \(\d+ items\)/);
  await survey.getByRole("button", { name: "Mission route selected", exact: true }).waitFor();
  passed("editing altitude marks the selection stale and Update mission route clears it");

  await openTool("SITL");
  const fenceToggle = page.getByRole("checkbox", { name: /^Geofence: home-centred circle/ });
  await fenceToggle.check();
  await page.getByLabel("Fence radius", { exact: true }).fill("120");
  assert.equal(await page.locator(".geofence-settings [role=alert]").count(), 0, "A 120 m fence radius should be accepted.");
  await openSurvey();
  await until(async () => (await survey.locator(".ai-detail-list").innerText()).includes("beyond the 120 m fence"), "Survey did not warn about the 120 m fence.");
  const preview = survey.locator("svg.survey-preview");
  assert.match(await preview.getAttribute("aria-label"), /120 m fence circle/);
  await preview.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(outputDirectory, "survey-geofence.png") });
  passed("120 m geofence produces a survey warning and a fence circle in the preview");

  await openTool("Params");
  await page.getByRole("button", { name: "Refresh explanations", exact: true }).click();
  await until(async () => (await statusbar.innerText()).includes("Parameter explanation refreshed"), "Parameter explanation did not refresh.");
  const parameters = await page.locator(".param-explain-list article strong").allTextContents();
  for (const name of ["FENCE_ENABLE", "FENCE_TYPE", "FENCE_ACTION", "FENCE_RADIUS", "FENCE_ALT_MAX", "FENCE_MARGIN"]) {
    assert.ok(parameters.includes(name), `${name} is missing from the parameter explanation.`);
  }
  const radiusRow = page.locator(".param-explain-list article").filter({ has: page.getByText("FENCE_RADIUS", { exact: true }) });
  assert.equal((await radiusRow.locator("code").textContent()).trim(), "120");
  passed("parameter explanation lists FENCE_ENABLE, FENCE_TYPE, FENCE_ACTION, FENCE_RADIUS=120, FENCE_ALT_MAX and FENCE_MARGIN");

  assert.deepEqual(pageErrors, [], "Browser errors occurred during the survey check.");
  assert.deepEqual(consoleErrors, [], "Console errors occurred during the survey check.");
  assert.deepEqual(unexpectedActions, [], "Survey check attempted an unrelated server mutation.");
  passed("no page or console errors");
  report.passed = true;
  console.log(`Survey browser smoke passed: ${report.checks.length} checks.`);
} catch (error) {
  report.error = error.message;
  await page.screenshot({ path: path.join(outputDirectory, "survey-smoke-failure.png"), fullPage: true }).catch(() => undefined);
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  report.pageErrors = pageErrors;
  report.consoleErrors = consoleErrors;
  report.unexpectedActions = unexpectedActions;
  await writeFile(path.join(outputDirectory, "survey-smoke.json"), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
