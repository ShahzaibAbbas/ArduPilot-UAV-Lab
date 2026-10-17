# Stitch redesign: Aerospace Avionics Workbench — October 17, 2026

The main workspace was redesigned in the live Google Stitch editor ([project 17566442716444773687](https://stitch.withgoogle.com/projects/17566442716444773687), "ArduPilot UAV Lab Workbench"). The prompt described the app's real layout and content: the tool groups, the seven engineering domains and their check counts, the component graph, the Electrical & Power review, the evidence cards, and the status bar. It asked for a calm, dense engineering-tool look: light surfaces, a graphite top bar, one accent colour, and semantic status colours. Stitch produced the **Aerospace Avionics Workbench** design system and a 1440 × 900 desktop screen.

The generated HTML was read from the Stitch editor session; its clipboard export is blocked in the embedded browser. The app adapts its tokens and layout. The screen's sample hardware (CubeOrange+, NEO-M9N, 12 AWG recommendation), sample firmware versions, timestamps, and bus rates are reference content and were not copied into the app. Stitch's duplicate outer "Avionics Modules" sidebar was a generation artefact and was not implemented.

![Stitch canvas: design system and generated workbench screen](stitch/redesign-2026-10-17/stitch-canvas.jpg)

## Design system

| Role | Value |
| --- | --- |
| Chrome (top bar, status bar) | Graphite `#18191d`, raised `#27272a`, text zinc `#e4e4e7` / `#a1a1aa` |
| Accent | Blue `#2563eb` (buttons, active stage), `#004ac6` (text, active nav, re-run) |
| Surfaces | `#f8f9ff` page, `#ffffff` panels, tonal `#eff4ff` / `#e5eeff` / `#dce9ff`, canvas `#f4f7fb` with a 20px dot grid |
| Text | `#0b1c30` primary, `#434655` variant, `#5d5e63` secondary |
| Needs action | Amber tint `rgb(245 158 11 / 10%)` with a 30% ring; action button `#b45309` (white text, AA) |
| Passed | Emerald `#059669` icons, `#10b981` progress |
| Buses | Power `#e11d48`, PWM `#d97706`, UART `#0891b2`, I²C `#059669`, CAN `#4f46e5`, mount `#64748b`; analog, GPIO, video and telemetry keep distinct hues |
| Type | Inter for UI, JetBrains Mono for labels, counts and ports (local fonts, unchanged) |
| Shape | 4px radius, 2px for tags; elevation and tonal fills instead of 1px borders |

## Implementation

- `src/stitch-avionics.css` is the new final layer, loaded after `stitch-hci.css`. It owns the 48px graphite top bar, the 240 / flexible / 360px columns, the tonal tool sidebar, the canvas toolbar and domain ribbon, node cards, the inspector, the evidence row and the 24px status bar. Compact and phone layouts keep their pane model and only take the new tokens.
- The previous palette was swapped consistently: teal → blue and navy → graphite in `stitch-workbench.css` and `stitch-hci.css`, and accent teals in `styles.css` / `workbench.css`. The root `--teal`, `--blue` and `--signal-*` tokens now carry the Stitch values. The 3D HUD and transform panel use graphite instead of navy.
- `LabWorkspaceChrome.tsx`: the header shows a six-step workflow stepper (Mission › Airframe › Systems › Integrate › Verify › Simulate) in place of the progress dashes. Below 1680px only the active stage is labelled; titles stay available on hover. Domain chips get `has-issue` / `is-complete` states and show compact `5/6` counts; the word "checks" is still read by screen readers. The remaining-checks label is tagged `pending` / `complete`.
- `App.tsx`: wire colours follow the Stitch bus palette. A "Bus protocol" legend on the canvas lists only the buses present in the design. Zoom controls are horizontal, the dot grid is 20px, and nodes expose `data-category` for category tags. Core components get a blue accent. Warning and error wires are dashed, so they stay distinguishable from power and PWM wires.
- From 1560px the canvas title and the view toolbar merge into one 44px row, as in the Stitch screen. Narrower desktops keep two rows. The domain ribbon fades at its right edge when it scrolls.
- The inspector follows the Stitch order: eyebrow and "Inspect components" link, title, objective, progress card with a green/amber two-segment bar, acceptance checks with one expanded amber issue card, and a sticky footer with "Review next issue" and the blue re-run action.

## Verification

- `npm run build`: TypeScript and the production build pass (existing Three.js chunk-size advisory).
- `npm test`: 299 tests, 295 passed, 4 platform-specific skips, 0 failures.
- Browser smokes run in Edge against the dev server all pass: phase 1, workbench improvements, validation, airframes, companion, mission, battery, survey. `companion-smoke.mjs` now expects the new 48px top bar, 64px evidence row and 30px domain chips.
- Captured at 1920 × 1080, 1440 × 900, 1280 × 984, 1150 × 900, 900 × 900, 390 × 844 and 320 × 700. No page-level horizontal overflow and no page errors. The canvas measures 1320 × 856 at 1920 and 840 × 636 at 1440. Also checked: the SITL tool panel, the component library drawer, the 3D Lab, and the phone Inspector pane.

| Desktop 1920 × 1080 | Desktop 1440 × 900 | Phone 390 × 844 |
| --- | --- | --- |
| ![1920](stitch/redesign-2026-10-17/desktop-1920.png) | ![1440](stitch/redesign-2026-10-17/desktop-1440.png) | ![390](stitch/redesign-2026-10-17/phone-390.png) |

No physical vehicle, SITL launch, firmware flash or flight command was used. While the editor was open, Stitch also generated a follow-up "Configure Power Harness Wire Gauge" dialog screen from one of its own suggestions; it stays in the Stitch project and is not implemented. A further unrequested generation was cancelled.
