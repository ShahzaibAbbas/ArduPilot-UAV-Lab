import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

test("unexpected custom library structure blocks reads and mutations without discarding the file", async (t) => {
  const temporaryDirectory = path.resolve(os.tmpdir());
  const root = await mkdtemp(path.join(temporaryDirectory, "uav-custom-components-"));
  assert.equal(path.dirname(root), temporaryDirectory);
  t.after(() => rm(root, { recursive: true, force: true }));

  // Load a temporary copy so the module's relative data path stays isolated.
  const serverDirectory = path.join(root, "server");
  const libraryDirectory = path.join(root, "data", "library");
  await Promise.all([mkdir(serverDirectory), mkdir(libraryDirectory, { recursive: true })]);
  const moduleFile = path.join(serverDirectory, "customComponents.mjs");
  await copyFile(new URL("./customComponents.js", import.meta.url), moduleFile);
  const { listCustomComponents, saveCustomComponent, deleteCustomComponent } = await import(pathToFileURL(moduleFile).href);

  const component = { id: "fixture-id", name: "Fixture component", baseType: "battery" };
  const libraryFile = path.join(libraryDirectory, "custom-components.json");
  const originalContents = Buffer.from(`${JSON.stringify({ components: [component] }, null, 2)}\n`);
  await writeFile(libraryFile, originalContents);
  const expectedError = { message: /must contain a JSON array.*custom-components\.json/, statusCode: 422 };

  await assert.rejects(listCustomComponents(), expectedError);
  await assert.rejects(saveCustomComponent(component), expectedError);
  assert.deepEqual(await readFile(libraryFile), originalContents);
  await assert.rejects(deleteCustomComponent(component.id), expectedError);
  assert.deepEqual(await readFile(libraryFile), originalContents);

  await writeFile(libraryFile, "[]");
  const saved = await saveCustomComponent(component);
  assert.deepEqual(await listCustomComponents(), [saved]);
  assert.equal(await deleteCustomComponent(component.id), true);
  assert.deepEqual(await listCustomComponents(), []);
});
