# Integration rules from the DIYFPV builder review

Checked **2026-10-17** against the signed-in [DIYFPV Drone Builder](https://www.diyfpv.com/builder) and its published interface text. The rules below are implemented in `src/domain/integrationRules.ts`, run inside `validateDesign`, and feed the engineering-domain acceptance checks.

## What the DIYFPV builder does

- Parts carry **pad definitions**. A pad's role comes from the part builder, a connector pin list, or is "guessed from the pad label".
- The **wiring assistant** has three modes: *None*, *Default* (lights up compatible pads and flags mistakes) and *Assisted* (won't let a bad wire land).
- Findings are **Alert** or **Danger**, cite a numbered rule with *Explain* and *Dismiss*, and include a dedicated *Short circuit* danger for power wired to ground.
- Its exercises teach the integration basics: motor phases A/B/C, camera video to the CAM pad, and GPS on a **free UART** (TX→RX, RX→TX) with 5 V and ground.
- Part specs are typed per category, for example flight controller UART count and maximum cells, ESC continuous current and maximum cells, motor stator and KV, and receiver protocol. Wires carry an AWG gauge.

## Rules adopted

| Rule | Severity | Check | Basis |
| --- | --- | --- | --- |
| Supply voltage | Error above the input maximum; warning below the minimum | Traces each load's feed through fuses and harnesses. A power module or auxiliary rail regulates for the loads wired to it; past a distribution board's main bus, battery voltage at full charge reaches the load. | Board windows below; 5 V peripherals use a lab window of 4.5–5.5 V; a servo uses −20 %/+25 % of its rated voltage |
| Recorded input range | Same as above | `Input voltage minimum/maximum` product-spec fields override the catalog window for any part. | Manufacturer datasheet entered by the user |
| Serial ports | Error | Devices reached over UART, including through a harness, each need one controller serial port. A SITL bridge doesn't count. A receiver whose protocol the board's dedicated RC input decodes uses that input instead. | Board table below; `Usable serial ports` overrides it |
| Propeller clearance | Error on overlap; warning under a 10 % tip gap | Adjacent rotors on a symmetric N-rotor frame sit `wheelbase × sin(π/N)` apart. ArduCopter only; QuadPlane boom geometry is excluded. | Geometry; the 10 % gap is a lab design margin |
| Motor/ESC match | Warning | A motor's recorded `Maximum current` is compared with its driving ESC, and its `Maximum battery cells` with the pack. | User-entered datasheet values (0 = unknown, no check) |
| Wire ampacity | Warning | A harness rating above the chassis-wiring ampacity of its power-wire gauge. | [PowerStream wire-size table](https://www.powerstream.com/Wire_Size.htm), chassis-wiring column |
| Fuse coordination | Warning (validation review only) | The nearest upstream fuse must trip at or below the harness rating. Protected distribution outputs count as branch protection. | Standard protection practice |
| Power loop | Error | A closed loop of power feeds has no energy source, even though every input in it looks connected. This is the graph-level analogue of DIYFPV's short-circuit danger. | Graph topology |

Error-level supply findings carry the exact feed path, so the workspace refuses to draw a wire that would overvolt an input, as DIYFPV's *Assisted* mode does. Auto-wire applies the same guard and never proposes such a supply.

### Flight controller data

| Board | Serial ports | Dedicated RC input decodes | Supply window | Source |
| --- | --- | --- | --- | --- |
| Cube Orange+ | 5 | S.Bus (also CPPM, DSM) | 4.75–6 V (lab window for a 5 V brick input) | [ArduPilot Cube Orange](https://ardupilot.org/copter/docs/common-thecubeorange-overview.html); [CubeOrange hwdef](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_HAL_ChibiOS/hwdef/CubeOrange/hwdef.inc) |
| Pixhawk 6C | 6 | S.Bus, FPort (RC only), iBus | 4.75–6 V (Holybro: 6 V maximum) | [ArduPilot Pixhawk 6C](https://ardupilot.org/copter/docs/common-holybro-pixhawk6C.html); [Holybro specification](https://docs.holybro.com/autopilot/pixhawk-6c/technical-specification) |
| Pixhawk 6X | 7 | S.Bus, FPort (RC only), iBus | 4.75–6 V (Holybro: 6 V maximum) | [ArduPilot Pixhawk 6X](https://ardupilot.org/copter/docs/common-holybro-pixhawk6X.html); [Holybro specification](https://docs.holybro.com/autopilot/pixhawk-6x/technical-specification) |
| Pixhawk 4 | 6 | S.Bus | 4.75–6 V (lab window) | [fmuv5 hwdef](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_HAL_ChibiOS/hwdef/fmuv5/hwdef.dat) |
| Matek H743 | 7 | None; the RC pad is UART6 RX | 9–36 V (H743-WING) | [ArduPilot Matek H743](https://ardupilot.org/copter/docs/common-matekh743-wing.html) |
| SITL-only | Unlimited | — | Not checked | Simulation |

Serial counts exclude USB SERIAL0. CRSF/ELRS and SRXL2 always need a full UART. The catalog's combined "DSM/SRXL2" option is counted as a UART. Matek SLIM and MINI variants differ; record their port count and input range on the part.

## Workbench changes

- New part fields: flight controller `Usable serial ports (0 = board default)`; motor `Maximum current` and `Maximum battery cells`; product-spec `Input voltage minimum/maximum` on every part.
- New acceptance checks: **Wiring & Buses → Serial ports allocated** lists each controller's port use; the starter design reports "2 of 5 serial ports used (GPS, Telemetry)". **Mechanical & Mounting → Propellers clear** fails only on overlap.
- Existing checks now include the new findings: supply overvoltage under *Electrical ratings recorded*, power loops under *Power path distributed*, wire ampacity under *Power wiring rated*, and motor/ESC matching under *Propulsion ratings defined*. Warning-only reviews (fuse coordination, tight tip gap) stay in validation, like the existing module current review, so the harness auto-fix still completes its check.
- New-mission templates size multirotor wheelbases for their 10-inch default propellers (hexa 560 mm, octa 740 mm, up to 2860 mm for 32 rotors). Previously every multirotor used 450 mm, so propellers overlapped from Hexa X upward. The template's "Protected Power Distribution" board now sets `Protected outputs`, matching its name.

## Not adopted

- **Pin-level pads** (separate TX/RX, 5 V and ground pins): the workbench models grouped buses per port, so there is no ground net and no TX/RX swap to check. The serial-port count covers the "free UART" part of that rule.
- **Mounting patterns** (20×20, 30.5×30.5, motor bolt circles): FPV stack patterns rarely describe Cube or Pixhawk carriers.
- **Assistant modes as a setting**: error-level wires are always refused, and warnings stay visible in review.
- **Prices and stock**: the workbench keeps unit cost on each part; live store data is out of scope.

Like DIYFPV's own disclaimer, these checks help find likely mistakes. They are not proof of a safe build: confirm ratings against the exact part's manual, and use a smoke stopper on first power-up.
