# ArduPilot UAV Lab

Design a UAV as one connected system, review it across every engineering discipline, and carry the same design evidence into ArduPilot configuration and simulation.

## Redesigned engineering workspace

The workbench uses a light surface and deep teal accents from the December 2026 Stitch Agent designs. The status cards show the snapshot, open engineering checks, and local SITL status. The workflow strip shows all six steps on desktop and the current step on phones. The searchable tool palette groups Design, Verify, Simulate & Connect, and Workspace. Search accepts terms such as `bill of materials`, and Enter opens a unique match. [Stitch Agent desktop and mobile designs](https://stitch.google.com/projects/16758613641391748162)

The canvas and contextual inspector draw on QGroundControl. The workflow strip follows Methodic Configurator’s compact progress display, and the status cards follow Mission Planner’s Quick view. [QGroundControl Plan View](https://github.com/mavlink/qgroundcontrol/blob/master/docs/en/qgc-user-guide/plan_view/plan_view.md) · [Methodic Configurator progress](https://github.com/ArduPilot/MethodicConfigurator/blob/master/USERMANUAL.md#4a-configuration-sequence-progress-bar) · [Mission Planner Flight Data](https://github.com/ArduPilot/ardupilot_wiki/blob/master/planner/source/docs/mission-planner-flight-data.rst#control-and-status-lower-left)

- **Ports & setup** shows the browser address, actual API TCP port, MAVLink UDP listener, managed SITL processes, simulator discovery, and configured ground-station destinations. Use it to re-run autodetection, enter a simulator location, configure telemetry, or stop a managed simulation.
- **Workspace files** automatically lists saved lab snapshots. Search by name, vehicle, frame, or ID; open a result or browse for a `.saq`/JSON file elsewhere on the computer. Corrupt snapshots no longer hide valid saved workspaces.
- **SITL** searches native, Cygwin, and WSL environments. WSL discovery and launch use Bash login so an existing ArduPilot Python environment can activate. A detected script and a running autopilot are separate states.

Airframe selection includes **seven fixed-wing / VTOL concepts** and **six rover concepts**. Choose a variant in **New → Airframe**, the Airframe inspector's grouped Layout menu, or SITL's Frame selector. Fixed-wing choices include trainer, flying wing, V-tail, motor glider, twin-boom pusher, and QuadPlane; rover choices include buggy, skid steer, tracked crawler, six-wheel explorer, and balance bot. See the [variant catalog and simulator mappings](docs/AIRFRAME_VARIANTS.md).

The 3D workbench renders the selected wing, tail, rotor, wheel, or track arrangement, with detailed procedural electronics and studio lighting. **View airframe** isolates and frames the vehicle; **Isolate** returns to the complete component scene. Optional transforms and model dimensions survive `.saq` round trips.

The API defaults to TCP `4310` and the browser development server to TCP `5173`. Change them together for a second installation or occupied ports:

```powershell
$env:PORT = "4420"
$env:CLIENT_PORT = "5280"
npm run app
```

The API, Vite proxy, and browser launcher use these settings consistently. The ports must differ. MAVLink uses a separate UDP listener (default `14552`); ground-station outputs default to UDP `14550` and `14551`. Stop the listener before changing its port. Configured destinations do not prove a ground station is connected. See [workbench verification and limitations](docs/WORKBENCH_REDESIGN.md).

SITL launch starts the existing telemetry reader and adds its UDP destination automatically. It keeps an active reader's port and resolves the Windows host address for WSL NAT networking. Launch defaults to no external windows. The embedded MAVProxy console captures managed output, and the external-windows option requests native map and console windows when the host has GUI support. **Plan** shows a draft even without an installed runtime and asks for a fresh plan when simulation inputs change. The last managed launch command is labeled separately. Each launch uses its own temporary parameter file, which is cleaned up when the process exits.

Run `npm test` and `npm run build` for automated verification. With the app running, `npm run test:smoke` checks the main workflows and `npm run test:airframes` checks all 13 fixed-wing and Rover presets and representative save/load round trips. `npm run test:simulation` checks SITL controls against mocked endpoints, and `npm run test:scenarios` exercises all six offline readiness scenarios. Each scenario reports passed checks, inputs that need attention, and checks it skipped.

`npm run test:sitl` is an opt-in integration check against an installed simulator. It starts an isolated, disarmed ArduCopter and verifies telemetry, a version response, mission download, trace exports, shutdown, and temporary parameter cleanup. Set `UAV_LAB_SITL_VEHICLE` to `ArduPlane` or `Rover` to select another installed firmware. The check refuses to run beside an existing simulator and uses the existing binary unless `UAV_LAB_SITL_REBUILD=1` is set.

The **Mission** panel imports, uploads, downloads, and saves QGC WPL 110 routes. Browser imports and backend transfers share the same file validation, with a 2 MiB / 5,000-item limit. Single-point and stationary routes are accepted; local-coordinate routes retain their coordinates without inventing a global distance. A header-only empty mission is explicitly labeled because uploading it clears the vehicle route. **Use generated route** restores the design-based upload. Transfer controls lock while a request starts or sync runs, and delayed status responses cannot overwrite a newer transfer. Run `npm run test:mission` with the app running for isolated browser checks; all mission traffic in that check is synthetic.

The **Survey** panel plans a rectangular photo survey for ArduCopter and ArduPlane designs. From the camera sensor, lens, altitude, and overlap it reports ground resolution, image footprint, line spacing, trigger distance, photo count, route length, and flight time compared with the design's endurance estimate. It previews the lawnmower route and generates a QGC WPL 110 mission with speed and distance-based camera triggering per line. **Use as mission route** hands the survey to the Mission panel for upload, and the panel flags a selected route that no longer matches the plan. Survey settings are saved with the workspace.

The SITL panel's **Geofence** option adds a home-centred circle (plus an altitude ceiling for Copter and Plane) to the parameter exports as `FENCE_*` starters, using each vehicle's own breach-action values. Validation flags out-of-range values, a ceiling below the mission altitude, and GPS-denied tests that ArduPilot would refuse to arm; the Survey panel warns when a route crosses the fence. See [survey planner and geofence](docs/SURVEY_AND_GEOFENCE.md). With the app running, `npm run test:survey` checks the survey metrics, mission hand-off, stale-route notice, fence warning, and `FENCE_*` parameter explanation in the browser.

Recent logic and reliability changes, verification commands, and remaining simulator integration work are recorded in [the logic update notes](docs/LOGIC_AND_RELIABILITY.md).

The October 16 maintenance review corrects manufacturer component specifications, DroneCAN wiring and hardware parameter exports, MAVLink packet recovery and target selection, and launcher process ownership. See [maintenance changes and verification](docs/MAINTENANCE_2026-10-16.md) and the dated [component research](docs/COMPONENT_RESEARCH.md).

Integration rules modelled on the DIYFPV builder's wiring assistant check the supply voltage at every input, serial-port use against the selected board, propeller tip clearance on the wheelbase, motor/ESC ratings, harness wire and fuse sizing, and closed power loops. A wire that would put battery voltage on a 5 V input is refused, and Auto-Wire never proposes one. See [integration rules and sources](docs/INTEGRATION_RULES_2026-10-17.md).

## Your first 10 minutes

1. Start the app with the launcher for your operating system below.
2. Select **New** and complete the Mission → Airframe → Systems wizard. The lab creates the required engineering baseline automatically.
3. Connect power, signal, control, propulsion, and mechanical interfaces on the visual canvas.
4. Work through the seven domain tabs; select **Review / resolve** on a failed check. Results update automatically after each repair.
5. Save a design snapshot, review the verification report, export the starter artifacts, and run a mission scenario or SITL plan.

The guided runbook follows six stages: **Define mission**, **Choose airframe**, **Add systems**, **Integrate systems**, **Verify design**, and **Run simulation**.

## Seven engineering domains

- **Electrical & Power** - storage, conversion, protection, sensing, and load distribution.
- **Wiring & Buses** - harnesses, connector direction, signal compatibility, and digital/analog buses.
- **Mechanical & Mounting** - structure, retention, landing interfaces, clearances, and payload mounting.
- **Propulsion** - motors, ESCs, command paths, frame coverage, and thrust-producing hardware.
- **Avionics & Sensors** - flight computing, navigation, environment sensing, and onboard perception.
- **Communications** - RC, telemetry, MAVLink, traffic-awareness, and regulatory broadcast links.
- **Safety** - fault protection, failsafes, alerts, containment, and recovery hardware.

Each domain presents an objective, acceptance checks, affected components or paths, recommended next actions, an **Auto-fix safe connections** action, and a re-check control. Auto-fix adds only compatible missing wires; component selection, ratings, and safety settings remain explicit engineering decisions.

**Validate → Review / resolve** explains what is wrong and lists the exact components, ports, or connections to inspect. Choose a listed connection repair, use the contextual **Auto-fix** action when a deterministic repair is available, open the inspector or settings, or select **Not now** to leave the issue pending. Missing required power inputs and invalid wires remain errors until corrected; fixed issues clear from both validation and acceptance. Multiple sensors are checked individually, including data paths routed through harnesses. Auto-Wire preserves occupied power inputs and existing alternative wiring. The wiring-rating repair fills catalog baseline values or adds a rated harness with a power feed; review those values before flight use.

The validation summary reports validation errors separately from acceptance progress. Verification advances only when both are complete. Scenario results belong to the design configuration that was checked; changing connections, component properties, or settings asks for a new scenario run. With the app running, `npm run test:validation` exercises issue review, repair, deferral, acceptance refresh, and undo/redo in the browser.

With the app running, `npm run test:improvements` checks free-form component add/remove, the optional guide disclosure, live-to-concept 3D dynamics fallback, and acceptance auto-fix.

## Components and capabilities

Windows Mission Planner TCP/UDP connection steps, optional companion GPIO wiring, Linux VM installation, and application exit behavior are documented in [Windows connections and companion VM](docs/WINDOWS_CONNECTIONS_AND_COMPANION.md).

- Build with airframes, flight controllers, batteries, power modules, ESCs, motors, navigation sensors, rangefinders, airspeed sensors, optical flow, telemetry, companion computers, ADS-B/Remote ID, cameras, gimbals, parachutes, and alerts.
- Switch between the existing 2D system graph and a procedural **3D Lab** with synchronized selection, styled signal paths, camera controls, deterministic legacy-workspace layout, optional saved transforms, and live attitude/aero cues from received telemetry. When no vehicle is connected, the view clearly falls back to the configured concept wind/gust estimate.
- The 3D Lab starts with a LayaAir 3.x renderer bridge when an official compiled browser runtime is supplied as `window.Laya`. Without that optional runtime, it reports the reason and uses the built-in Three.js renderer so the lab remains usable. The bridge exposes the same nodes, selection callback, saved layout, and telemetry-driven pose to LayaAir.
- Use the Component library in any order. The design guide is a checklist and suggestion, while every catalog, custom template, and product preset remains directly addable; the library also exposes removal of the selected component.
- Upload `.apj`, `.bin`, `.hex`, or `.elf` files to the local **Firmware Lab** for bounded metadata inspection and SHA-256 hashing, then run an explicitly labeled visual erase/flash/verify/boot simulation. Uploaded firmware is never executed.
- Inspect the existing MAVLink listener through a bounded RX/TX **Packet Trace** with filters, details, capped hex previews, pause, clear, statistics, timeline stepping, and `.mavtrace.json` or CSV export.
- Model electrical and mechanical integration with **fuses**, **power distribution boards (PDBs)**, **rated wiring harnesses**, **RC receivers**, **landing gear**, and **payload mounts**.
- Validate port direction, signal type, battery-to-load power paths, overcurrent protection, wire ratings, motor/ESC coverage, mounting paths, control links, sensor wiring, recovery outputs, and battery failsafe order.
- Estimate mass, energy, endurance, range, payload and mission reserve, wind penalty, and current margin from the selected components and recorded specifications.
- Save/load `.saq` workspaces, export JSON designs and ArduPilot `.param` starters, and maintain reusable custom component templates under `data/library/`.
- Prepare native and JSON-backend SITL commands, multi-vehicle layouts, QGC waypoint missions, pre-arm checklists, Gazebo assets, and ZIP simulator bundles.
- Export a standalone `.mjs` JSON bridge with ArduPilot packet framing and separate instance ports/clocks. It supplies a stationary bench model; vehicle dynamics and sensor fault injection require a physics adapter.
- Read MAVLink UDP telemetry and issue arm, disarm, takeoff, mode, RTL, land, and custom `COMMAND_LONG` actions.
- Add a **Virtual MAVLink Telemetry** component to a design. SITL exposes it through the lab's loopback relay (TCP `5762` or configured UDP outputs) so Mission Planner can connect without physical telemetry hardware. Warning, critical, and informational `STATUSTEXT` messages plus low-battery readings open an operator alert with explainable troubleshooting steps and an explicit RTL/Land recommendation.
- Use the in-app terminal, lifecycle logs, Gazebo helper tooling, and conservative Git-based software updater.

## Evidence and verification

The workspace keeps the engineering record connected:

`Design snapshot` -> `Domain verification report` -> `Simulation result`

A design is ready for final verification only when all domain checks are complete and no design-validation errors remain. Save the current revision before exporting or simulating so the evidence refers to the same configuration.

> **Safety:** Performance estimates and automated checks are engineering aids. They do not replace manufacturer datasheets, current/voltage/thermal derating, mechanical inspection, continuity and insulation checks, bench testing, propeller-off tests, or a controlled flight-test plan.

## Launchers

Windows:

```powershell
.\Launch-Windows.bat
```

macOS:

```bash
chmod +x ./Launch-macOS.command
./Launch-macOS.command
```

Ubuntu:

```bash
chmod +x ./Launch-Ubuntu.sh
./Launch-Ubuntu.sh
```

The launchers require Node.js 22 or newer and npm, install Node.js through `winget` on Windows or Homebrew on macOS when available, create the local `data/` and `backups/` folders, install missing npm packages, and start the app. Node.js 24 LTS is recommended for new installations. The Windows launcher opens a fullscreen ArduPilot UAV Lab browser app; move the cursor to the upper-right edge to reveal Minimize and Close. The Ubuntu launcher reports installation guidance if Node.js or npm is missing. All launchers honor the configured ports; existing processes remain under their owner's control when a port is occupied.

The API server watches the launcher process. Closing the launcher command window shuts down the server and any SITL or telemetry reader processes started by the app.

They install the files needed for this web app. ArduPilot SITL itself is still detected separately through `sim_vehicle.py`, `ARDUPILOT_HOME`, `ARDUPILOT_ROOT`, or `PATH`.

## Manual Run

```powershell
npm install
npm run dev
```

Fullscreen browser app:

```powershell
npm run app
```

Open `http://127.0.0.1:5173`.

Phase-1 browser smoke check (run while `npm run dev` is active):

```powershell
npx playwright install chromium
npm run test:smoke
```

The smoke check covers 2D/3D selection, transform editing and `.saq` round trips, a temporary firmware upload/attachment/visual boot/stop/removal, and packet controls using an isolated synthetic buffer. It leaves live telemetry untouched and saves screenshots under the ignored `test-results/` folder.

Architecture and limitations are documented in `docs/3D_LAB_ARCHITECTURE.md`, `docs/LAYA_AIR_RENDERER.md`, `docs/FIRMWARE_LAB.md`, and `docs/MAVLINK_TRACE.md`.

## Software update button

Open **Inspect** and select **Check for software updates** in the inspector toolbar when the app folder was cloned from Git. The backend runs `git pull --ff-only`, refreshes npm packages with `npm install`, and compiles the app with `npm run build`.

If the app was copied as a ZIP or upload package without a `.git` folder, the button will show a message that a Git checkout is required.

## Workspace files

Use the workspace toolbar in either 2D or 3D to start a new mission, reset to the starter workspace, save the current workspace, or load a saved workspace. **New** opens a three-step wizard and does not replace the current workspace until **Create workspace** is selected. In the 3D inspector, Enter or leaving a field saves an edit; Escape cancels it. Rotation and scale controls expand below the position fields.

The generated mission workspace includes a protected battery → fuse → PDB → power-module path, a documented wiring harness, airframe and landing interfaces, ArduPilot flight control, navigation, telemetry, status/failsafe hardware, frame-matched propulsion, and the mission systems selected in the wizard.

Saved workspace files use the `.saq` extension. The file is JSON with a small format header and the current design payload, including components, links, settings, and product specifications. Browse also opens legacy design JSON with component and connection lists. A workspace retains the same ID in exported files and the local library. The saved indicator follows the revision you saved, including when you undo edits back to that revision.

## Upload rules

Source packages use the local-only `github uploading/` staging folder and the ZIP backup workflow below. Keep existing recovery archives when preparing a new package.

Create a source package from the current working files, including new and uncommitted source:

```powershell
npm test
npm run build
npm run github:upload
```

The command creates a fresh versioned staging folder and ZIP in `github uploading/`, plus an identical recovery ZIP in `backups/`. It includes documentation, launchers, CI, and a generated `SOURCE_MANIFEST.json` with SHA-256 hashes for that package. It excludes dependencies, build output, runtime data, firmware binaries, environment files, keys, and local workspace reports. It works without Git and never overwrites an existing package. An optional `-- --version v0.1.0-my-release` sets a custom version.

Extract the ZIP and upload the source files at the repository root, including `.gitignore` and `.github/`. Keep the generated manifest with its package for integrity checks. See [the upgrade notes](docs/PHASE_1_UPGRADE.md) for the changes and validation scope.

## ArduPilot SITL setup

The backend searches for `sim_vehicle.py` in this order:

- A location entered in the Simulation panel
- `%ARDUPILOT_HOME%\Tools\autotest\sim_vehicle.py`
- `%ARDUPILOT_ROOT%\Tools\autotest\sim_vehicle.py`
- `sim_vehicle.py` on `PATH`
- Common native ArduPilot checkout folders
- Cygwin installations and user home folders
- User WSL distributions such as Ubuntu

Accepted manual locations include a Windows file or checkout folder, `wsl://Ubuntu/home/user/ardupilot`, `Ubuntu:/home/user/ardupilot`, a `\\wsl$\Ubuntu\...` path, or `cygwin:/home/user/ardupilot`. If every automatic source fails, the app opens a location request with these examples.

The Simulation action is **Build & Launch**: `sim_vehicle.py` builds the selected ArduPilot firmware when needed and then starts SITL. WSL builds run through `wsl.exe` in the detected ArduPilot checkout, and generated Windows parameter-file paths are translated with `wslpath`. Cygwin builds run through its Bash environment and translate paths with `cygpath`.

ArduPilot's docs describe `sim_vehicle.py` as the standard SITL startup tool and show `-v` for vehicle selection, `-f` for frame selection, `--console`, `--map`, `-L` for locations, and `--add-param-file` for loading parameter files:

https://ardupilot.org/dev/docs/using-sitl-for-ardupilot-testing.html

For external physics, this app generates `-f JSON:<host>`, matching ArduPilot's JSON interface guidance:

https://ardupilot.org/dev/docs/sitl-with-JSON.html

On Windows, ArduPilot SITL is commonly run under Linux or WSL2. If SITL is not installed, the app still generates the full plan and asks the user to locate `sim_vehicle.py` before Build & Launch.

## Project layout

```text
server/
  index.js       Express API
  sitl.js        SITL detection, command generation, param export
  telemetry.js   MAVLink telemetry parsing and command dispatch
  artifacts.js   Scenario files, Gazebo plugin helpers, bundle export
  gazebo.js      Gazebo install detection and plugin compilation
  zip.js         No-dependency ZIP archive writer
  designStore.js
src/
  App.tsx        Main design environment
  domain/        Component catalog, starter design, validation rules
  lib/api.ts     Frontend API client
```

## Remaining simulator integration

Gazebo failure helpers currently report scenario configuration. Live sensor-topic adapters still need real vehicle/sensor models, topic bindings, and verification against an installed Classic or gz-sim toolchain. Configuration logs are not evidence that sensor failure or wind physics were injected.
