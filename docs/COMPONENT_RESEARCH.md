# UAV component reference

Controller, power-module, ESC, GNSS, and compass corrections checked **2026-10-16** against the primary sources below. Rangefinder, telemetry, and battery references were initially recorded on **2026-10-09**. Corrected presets expose the source URL and checked date in the component inspector. Values are engineering inputs, not a substitute for the exact revision's datasheet, wiring, thermal, or regulatory review.

| Component | Source-backed option | Data carried into the preset | Source |
| --- | --- | --- | --- |
| Flight controller | Cube Orange+ | Cube interface source and carrier/revision notes; 400 Hz remains a lab starting setting | [CubePilot interface specifications](https://docs.cubepilot.org/autopilot/the-cube/introduction/interface-specifications) |
| Flight controller | Pixhawk 6C, plastic case | 34.6 g selected variant; notes distinguish the 59.3 g aluminum case and analog power inputs | [Holybro technical specification](https://docs.holybro.com/autopilot/pixhawk-6c/technical-specification) |
| Power module | PM07 14S, factory XT60 wiring | **30 A continuous / 60 A burst (<60 s) for the supplied wiring**, 2–14S, 5.2 V regulator, 43.8 g; PCB-only 90/140 A ratings retained in notes | [Holybro PM07](https://holybro.com/collections/power-modules-pdbs/products/pixhawk-4-power-module-pm07) |
| ESC | XRotor 40A 6S BLDC | PWM, 2–6S LiPo, 40 A continuous, 60 A peak, no BEC; the standard model is distinct from the Micro/BLHeli line | [Hobbywing XRotor 40A](https://www.hobbywing.com/en/index.php/products/xrotor-40a122.html) |
| GNSS | Here3 | M8P-2 (corrected from M10), DroneCAN, up to 8 Hz, 48.8 g; Here3+ revision distinguished in notes | [CubePilot Here 3 manual](https://docs.cubepilot.org/here-3/here-3-manual) |
| GNSS | H-RTK F9P DroneCAN Rover | ZED-F9P, DroneCAN 1 Mbit/s, RTK up to 8 Hz, 4.75–5.25 V, approximately 250 mA | [Holybro DroneCAN F9P specification](https://docs.holybro.com/gps-and-rtk-system/f9p-h-rtk-series/dronecan-f9p/specification) |
| Compass | Standalone DroneCAN RM3100 | Explicit DroneCAN interface and standalone model; corrected source previously described an integrated GNSS product | [Holybro RM3100 compass](https://docs.holybro.com/peripherals/rm3100-compass-dronecan) |
| Rangefinder | Benewake TFmini-S | 0.1–12 m, UART/I2C/I/O, 5 V, up to 1000 Hz, 5 g, 42 × 15 × 16 mm | [Benewake TFmini-S](https://ai.benewake.com/en/products/tfmini-s/) |
| Telemetry | RFDesign RFD900x | 902–928 MHz, diversity, up to 500 kbps, 5 V nominal, 14 g | [RFDesign RFD900x data sheet](https://files.rfdesign.com.au/Files/documents/RFD900x%20DataSheet%20V1.1.pdf) |
| Battery | Tattu and MaxAmps packs | Chemistry-aware voltage, total capacity, C/current limits, dimensions, connectors, and measured mass | [battery research](./BATTERY_RESEARCH.md) |

## Selection and validation rules

- Selecting a product copies its published values into the design, but the exact hardware revision and connector variant still need confirmation before assembly.
- GPS and compass components now expose both their conventional data port and a CAN port. Their selected interface determines the accepted wiring and Auto-Wire suggestions. Here3, H-RTK F9P DroneCAN, and the standalone DroneCAN RM3100 presets select DroneCAN rather than inheriting UART or I2C.
- ArduPilot's [CAN bus setup](https://ardupilot.org/copter/docs/common-canbus-setup-advanced.html) requires a driver assigned to the physical CAN port and the appropriate protocol. Lab graph wires represent data connectivity, not CAN termination, physical pinout, or live parameter configuration. Holybro's [RM3100 setup guide](https://docs.holybro.com/peripherals/rm3100-compass-dronecan/rm3100-setup-guide) covers driver setup and subsequent compass calibration.
- The older PM07 and X-Rotor preset IDs remain available with the same corrected specifications as their documented variants. Loading an existing saved workspace preserves its recorded engineering values; add or reselect the corrected preset to adopt current source data.
- PM07's PCB rating and its supplied assembly rating describe different limits. The preset uses the lower factory wiring limit. Higher ratings require a separately verified wiring/connector change. PM07 uses analog telemetry; Holybro explicitly excludes Pixhawk 5X/6X power inputs, which require an appropriate digital power module. See [Holybro's power-module comparison](https://docs.holybro.com/power-module-and-pdb/power-module-comparison).
- A connector name does not imply a current rating. Current is capped only when a pack, connector, wiring harness, or distribution device has an explicit current limit.
- A GPS update-rate field describes the configured output rate; it does not claim that every navigation mode (for example RTK) supports that rate.
- A rangefinder's maximum range is a sensor specification under stated reflectivity and lighting conditions. It does not establish terrain-following or obstacle-avoidance safety by itself.
- Regional radio frequency and transmit-power rules apply to telemetry and RC selections. The catalog intentionally does not infer legal operation from the selected band.

