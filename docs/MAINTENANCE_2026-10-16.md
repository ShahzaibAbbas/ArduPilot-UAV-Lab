# Maintenance review — 2026-10-16

Reviewed the Git clone at `c78ae0d` and implemented reproducible fixes with regression coverage.

## Components and wiring

- Corrected Here3 from an M10 serial receiver to the manufacturer's M8P-2 DroneCAN model, including rate and mass.
- Added CAN ports and explicit interface selection for GPS and compass components. Auto-Wire, manual connection checks, and engineering acceptance now agree on the selected interface, including paths through harnesses. Legacy components without an interface retain their previous UART/I2C behavior.
- Corrected both PM07 preset aliases to the supplied XT60/12 AWG assembly's 30 A continuous / 60 A burst limit and 5.2 V regulator. The higher bare-board ratings remain in the notes.
- Added a design-review warning when a powered module's downstream ESC ratings exceed its continuous rating. The warning excludes spare modules and unrelated branches and explicitly distinguishes ESC ratings from measured draw. PM07's regulator maximum is recorded as 3 A; unknown regulator ratings remain unknown.
- Rejected PM07 analog telemetry connections to Pixhawk 5X/6X digital power-monitor inputs while retaining separate regulated power connections.
- Corrected standard XRotor 40A aliases to PWM, fixed the standalone RM3100 reference, and identified the Pixhawk 6C plastic-case mass explicitly.
- Added source dates and manufacturer links to corrected presets. [Component research](COMPONENT_RESEARCH.md) records exact models, source URLs, and revision limitations.

Saved workspaces retain their recorded values. Add a corrected preset to use the new specifications; the application does not silently replace engineering values in an existing design.

The reusable power-budget helper now accepts graph edges to apply module and regulator limits. It remains an aggregate estimate with heuristic loads, rather than a branch load-flow or converter-loss solution, and the main UI uses separate performance estimates. Multiple independent supplies require separate budgets and measured loads.

## Hardware parameter exports

- GPS exports use AUTO detection for serial receivers and type 9 for DroneCAN, with separate settings for up to two receivers. A larger receiver count produces an explicit unsupported-export error.
- Exports target ArduPilot 4.6+ parameter names `GPS1_TYPE` / `GPS2_TYPE`. Comments explain the legacy `GPS_TYPE` / `GPS_TYPE2` names for older firmware; the design has no firmware-version selector.
- DroneCAN components include a clearly labeled CAN1/driver-1 starter mapping. The graph does not identify the physical CAN connector, so the mapping remains an explicit assumption. See ArduPilot's [GPS example](https://ardupilot.org/dev/docs/common-ap-periph-usage-examples.html) and [CAN setup](https://ardupilot.org/copter/docs/common-canbus-setup-advanced.html).
- SITL parameters retain simulated serial GPS and exclude the hardware CAN mapping. DroneCAN optical flow uses `FLOW_TYPE=6`, matching the [current parameter reference](https://autotest.ardupilot.org/Parameters/Copter/Parameters.html).

## MAVLink and launchers

- System-only command and mission requests prefer an autopilot heartbeat over a camera/companion heartbeat with the same system ID. The [MAVLink heartbeat protocol](https://mavlink.io/en/services/heartbeat.html) defines the autopilot identity field.
- Invalid-checksum frames remain visible in the trace, but their length no longer hides a later valid frame in the datagram.
- A corrupt vehicle heartbeat cannot unregister a dynamically discovered ground station.
- Ubuntu and macOS launchers no longer terminate processes found on shared ports. Browser URLs follow `CLIENT_PORT` and invalid port settings fail through the shared runtime configuration.
- All launchers and the package metadata require Node.js 22+. [Node.js release information](https://github.com/nodejs/Release#release-schedule) supports Node.js 24 LTS for new installations.

## Dependency maintenance

Kept compatible release lines and refreshed the npm lockfile. Express moved from locked 5.2.1 to 5.3.0; Vite moved from 6.4.3 to 6.4.4. [Vite's support policy](https://vite.dev/releases) still includes security backports for 6.4, so this update does not require a Vite major migration.

The initial `npm audit` reported seven affected packages: two moderate, four high, and one critical. Compatible updates now report zero known vulnerabilities. Updated packages include `proxy-addr`, `qs`, `postcss`, `nanoid`, `source-map-js`, `browserslist`, and `baseline-browser-mapping`.

Relevant upstream advisories include [proxy-addr's IPv4-mapped IPv6 trust issue](https://github.com/jshttp/proxy-addr/security/advisories/GHSA-jqcg-44mw-7w3h) and [PostCSS source-map loading](https://github.com/postcss/postcss/security/advisories/GHSA-r28c-9q8g-f849). Audit severity describes package advisories; it does not establish that each issue was exploitable through this local application.

## Verification

The default `npm test` command includes the new product-catalog and Unix launcher regressions. Unix launcher tests use isolated mocks and were exercised through Git Bash on Windows.

CI now checks both Node.js 22 and 24 on Ubuntu and Windows. Remote CI has not been run as part of this local review.

The production build and browser checks were run with Node.js 24.19.0. Browser checks used installed Microsoft Edge through an ignored test-only Playwright preload because the matching Playwright Chromium download was absent. The application ran on isolated TCP ports 4420/5280.

| Check | Result |
| --- | --- |
| `npm test` | 286 tests: 282 passed, 4 platform-specific skips, 0 failures |
| `npm run build` | TypeScript and Vite production build passed |
| `npm audit` | 0 known vulnerabilities after compatible updates |
| `npm ci --dry-run --ignore-scripts --no-audit --no-fund` | Manifest/lockfile consistency passed |
| `test:smoke` | 2D/3D, save/load, firmware simulation, trace, ports, responsive navigation passed |
| `test:validation` | 7 interaction checks passed; rerun after final power changes |
| `test:airframes` | 13 presets and 2 saved-workspace round trips passed |
| `test:improvements` | Component add/remove, guide, dynamics fallback, acceptance repair passed |
| `test:battery` | Replacement, reserve/voltage alerts, recovery, and fault checks passed; rerun after final power changes |
| `test:mission` | Imports, transfers, polling, stale responses, and export checks passed |
| Windows launcher | `-NoNodeInstall -CheckOnly -SkipInstall` passed with the temporary npm runtime |
| Unix launcher syntax / Git diff whitespace | Passed (CRLF-aware Git check) |

Real flight hardware, live vehicle commands, and installed ArduPilot SITL were not exercised. Generated parameter files remain starter configurations that require review for the selected firmware and physical interfaces. The Three.js vendor bundle still produces Vite's existing large-chunk advisory.
