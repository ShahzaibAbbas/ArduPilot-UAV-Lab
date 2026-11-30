import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execute = promisify(execFile);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const probeOptions = { encoding: "utf8", timeout: 2000, windowsHide: true };
const bashCandidates = ["bash"];
if (windows) {
  // The Windows Bash launcher may resolve to WSL, which cannot use the fixture's Windows paths.
  const git = spawnSync("git", ["--exec-path"], probeOptions);
  if (git.status === 0 && git.stdout.trim()) {
    bashCandidates.unshift(path.resolve(git.stdout.trim(), "../../..", "bin", "bash.exe"));
  }
}
const bash = bashCandidates.find((candidate) => {
  const probe = spawnSync(candidate, ["--version"], probeOptions);
  const banner = probe.stdout?.split("\n", 1)[0] ?? "";
  return probe.status === 0 && /GNU bash/.test(banner) && (!windows || /\b(?:cygwin|msys|mingw)/i.test(banner));
});
const skipWithoutBash = bash ? false : "A working Bash installation is required for Unix launcher tests.";

async function executable(target, content) {
  await writeFile(target, content, "utf8");
  await chmod(target, 0o755);
}

async function fixture(t, launcher, major = 22) {
  const root = await mkdtemp(path.join(tmpdir(), "uav-launcher-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = path.join(root, "bin");
  const log = path.join(root, "calls.log");
  await Promise.all([mkdir(bin), mkdir(path.join(root, "server")), mkdir(path.join(root, "node_modules"))]);
  await Promise.all([
    copyFile(path.join(projectRoot, launcher), path.join(root, launcher)),
    copyFile(path.join(projectRoot, "server", "runtimeConfig.js"), path.join(root, "server", "runtimeConfig.js")),
    writeFile(path.join(root, "package.json"), '{"type":"module"}\n'),
    writeFile(log, "")
  ]);
  const record = (command) => `launcher_test_call='${command}'\nfor launcher_test_arg in "$@"; do launcher_test_call+=$'\\t'; launcher_test_call+="$launcher_test_arg"; done\nprintf '%s\\n' "$launcher_test_call" >> "$LAUNCHER_TEST_LOG"\n`;
  await Promise.all([
    executable(path.join(bin, "node"), `#!/usr/bin/env bash\n${record("node")}if [[ "$1" == "-p" ]]; then\n  printf '%s\\n' "$LAUNCHER_TEST_NODE_MAJOR"\nelif [[ "$1" == "--version" ]]; then\n  printf 'v%s.0.0\\n' "$LAUNCHER_TEST_NODE_MAJOR"\nelse\n  exec "$LAUNCHER_TEST_NODE" "$@"\nfi\n`),
    executable(path.join(bin, "npm"), `#!/usr/bin/env bash\n${record("npm")}if [[ "$1" == "--version" ]]; then printf '10.0.0\\n'; fi\n`),
    ...["open", "xdg-open", "sleep"].map((command) => executable(path.join(bin, command), `#!/usr/bin/env bash\n${record(command)}`)),
    ...["lsof", "fuser"].map((command) => executable(path.join(bin, command), `#!/usr/bin/env bash\n${record(command)}printf '999999\\n'\n`))
  ]);
  const bashEnvironment = path.join(root, "bash-environment.sh");
  // Intercept Bash's builtin as well as external port probes: even the old
  // launchers are safe to execute, and any attempted process kill is observable.
  await writeFile(bashEnvironment, `kill() {\n${record("kill")}return 0\n}\nexport -f kill\n`);
  const env = {
    ...process.env,
    PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
    BASH_ENV: bashEnvironment,
    LAUNCHER_TEST_LOG: log,
    LAUNCHER_TEST_NODE: process.execPath,
    LAUNCHER_TEST_NODE_MAJOR: String(major),
    PORT: "14310",
    CLIENT_PORT: "15173",
    NO_NODE_INSTALL: "1",
    SKIP_NPM_INSTALL: "1",
    FORCE_NPM_INSTALL: "0",
    CHECK_ONLY: "0",
    SKIP_BROWSER: "0"
  };
  return {
    async launch() {
      try {
        const output = await execute(bash, [path.join(root, launcher)], { cwd: root, env, timeout: 15000, windowsHide: true });
        return { ...output, code: 0 };
      } catch (error) {
        return { stdout: error.stdout ?? "", stderr: error.stderr ?? "", code: error.code };
      }
    },
    async calls() {
      return (await readFile(log, "utf8")).split("\n").filter(Boolean).map((line) => line.split("\t"));
    }
  };
}

for (const [launcher, browserCommand] of [["Launch-Ubuntu.sh", "xdg-open"], ["Launch-macOS.command", "open"]]) {
  test(`${launcher} preserves existing listeners and opens the configured client URL`, { skip: skipWithoutBash }, async (t) => {
    const app = await fixture(t, launcher);
    const result = await app.launch();
    assert.equal(result.code, 0, `${result.stdout}\n${result.stderr}`);
    let calls;
    // Browser startup is intentionally asynchronous; the sleep mock makes it
    // immediate while this short poll waits for the background shell to finish.
    const deadline = Date.now() + 2000;
    do {
      calls = await app.calls();
      if (calls.some(([command]) => command === browserCommand)) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (Date.now() < deadline);
    assert.deepEqual(calls.filter(([command]) => ["kill", "lsof", "fuser"].includes(command)), [], "Existing listeners must never be probed or killed by a launcher.");
    assert.deepEqual(calls.filter(([command]) => command === browserCommand), [[browserCommand, "http://127.0.0.1:15173/"]]);
    assert.ok(calls.some(([command, ...args]) => command === "npm" && args.join(" ") === "run dev"), "The shared development launcher should own the app processes.");
    assert.equal(calls.some(([command, ...args]) => command === "npm" && args[0] === "install"), false);
  });

  for (const major of [18, 20]) {
    test(`${launcher} rejects Node ${major} before invoking npm`, { skip: skipWithoutBash }, async (t) => {
      const app = await fixture(t, launcher, major);
      const result = await app.launch();
      assert.equal(result.code, 1, `${result.stdout}\n${result.stderr}`);
      assert.match(`${result.stdout}\n${result.stderr}`, /Node\.js 22/);
      const calls = await app.calls();
      assert.equal(calls.some(([command]) => command === "npm"), false);
      assert.equal(calls.some(([command]) => ["kill", "open", "xdg-open"].includes(command)), false);
    });
  }
}
