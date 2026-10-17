import type { ComponentDefinition, ComponentPort, ComponentPropertyDefinition, DesignNode } from "./design";
import { airframeValues } from "./airframes";

const powerIn: ComponentPort = { id: "power-in", label: "PWR", kind: "power", direction: "input", required: true };
const powerOut: ComponentPort = { id: "power-out", label: "PWR", kind: "power", direction: "output" };
const mountIn: ComponentPort = { id: "mount-in", label: "MNT", kind: "mount", direction: "input" };
const mountOut: ComponentPort = { id: "mount-out", label: "MNT", kind: "mount", direction: "output" };

export const productSpecProperties: ComponentPropertyDefinition[] = [
  { key: "specManufacturer", label: "Manufacturer", type: "text", defaultValue: "" },
  { key: "specModel", label: "Model / SKU", type: "text", defaultValue: "" },
  { key: "specPartNumber", label: "Part number", type: "text", defaultValue: "" },
  { key: "specDatasheetUrl", label: "Datasheet URL", type: "text", defaultValue: "" },
  { key: "specCheckedDate", label: "Source checked (YYYY-MM-DD)", type: "text", defaultValue: "" },
  { key: "specMassG", label: "Unit mass", type: "number", defaultValue: 0, min: 0, max: 100000, unit: "g" },
  { key: "specUnitCostUsd", label: "Unit cost", type: "number", defaultValue: 0, min: 0, max: 1000000, unit: "USD" },
  { key: "specInputMinV", label: "Input voltage minimum (0 = catalog default)", type: "number", defaultValue: 0, min: 0, max: 1000, unit: "V" },
  { key: "specInputMaxV", label: "Input voltage maximum (0 = catalog default)", type: "number", defaultValue: 0, min: 0, max: 1000, unit: "V" },
  { key: "specNotes", label: "Spec notes", type: "text", defaultValue: "" }
];

export const componentCatalog: ComponentDefinition[] = [
  {
    type: "frame",
    name: "Airframe",
    category: "Core",
    summary: "Airframe or ground chassis with its physical layout.",
    icon: "Frame",
    ports: [mountOut],
    properties: [
      { key: "layout", label: "Layout", type: "select", defaultValue: "quad-x", options: airframeValues },
      { key: "wheelbaseMm", label: "Wheelbase", type: "number", defaultValue: 450, min: 120, max: 3000, unit: "mm" },
      { key: "spanMm", label: "Span / track width", type: "number", defaultValue: 450, min: 100, max: 20000, unit: "mm" },
      { key: "lengthMm", label: "Body length", type: "number", defaultValue: 450, min: 100, max: 20000, unit: "mm" },
      { key: "heightMm", label: "Body height", type: "number", defaultValue: 160, min: 20, max: 5000, unit: "mm" },
      { key: "massKg", label: "Dry mass", type: "number", defaultValue: 1.35, min: 0.1, max: 100, unit: "kg" }
    ]
  },
  {
    type: "landing-gear",
    name: "Landing Gear",
    category: "Core",
    summary: "Skid, leg, wheel, or retractable ground-contact assembly.",
    icon: "Anchor",
    ports: [mountIn],
    properties: [
      { key: "style", label: "Style", type: "select", defaultValue: "Skids", options: ["Skids", "Fixed legs", "Wheels", "Retractable"] },
      { key: "groundClearanceMm", label: "Ground clearance", type: "number", defaultValue: 120, min: 10, max: 2000, unit: "mm" },
      { key: "ratedMassKg", label: "Rated aircraft mass", type: "number", defaultValue: 5, min: 0.1, max: 500, unit: "kg" },
      { key: "massG", label: "Assembly mass", type: "number", defaultValue: 180, min: 1, max: 50000, unit: "g" }
    ]
  },
  {
    type: "flight-controller",
    name: "ArduPilot FC",
    category: "Core",
    summary: "Autopilot board running ArduPilot firmware.",
    icon: "Cpu",
    ports: [
      powerIn,
      { id: "analog-in", label: "ADC", kind: "analog", direction: "input" },
      { id: "uart-in", label: "UART", kind: "uart", direction: "input" },
      { id: "gpio-in", label: "GPIO", kind: "gpio", direction: "input" },
      { id: "i2c-in", label: "I2C", kind: "i2c", direction: "input" },
      { id: "can-in", label: "CAN", kind: "can", direction: "input" },
      { id: "pwm-out", label: "PWM", kind: "pwm", direction: "output" },
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" },
      { id: "gpio-out", label: "GPIO", kind: "gpio", direction: "output" },
      { id: "i2c-out", label: "I2C", kind: "i2c", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "board", label: "Board", type: "select", defaultValue: "Cube Orange+", options: ["Cube Orange+", "Pixhawk 6C", "Pixhawk 4", "Pixhawk 6X", "Matek H743", "SITL-only"] },
      { key: "firmware", label: "Firmware", type: "select", defaultValue: "ArduCopter", options: ["ArduCopter", "ArduPlane", "Rover"] },
      { key: "imuRateHz", label: "IMU rate", type: "number", defaultValue: 400, min: 50, max: 1000, unit: "Hz" },
      { key: "serialPorts", label: "Usable serial ports (0 = board default)", type: "number", defaultValue: 0, min: 0, max: 16 }
    ]
  },
  {
    type: "battery",
    name: "Battery",
    category: "Power",
    summary: "LiPo, LiHV, or Li-ion pack with voltage, discharge, connector, and installation data.",
    icon: "Battery",
    ports: [powerOut],
    properties: [
      { key: "chemistry", label: "Chemistry", type: "select", defaultValue: "LiPo", options: ["LiPo", "LiHV", "Li-ion"] },
      { key: "cells", label: "Series cells", type: "number", defaultValue: 4, min: 1, max: 24, unit: "S" },
      { key: "parallelCells", label: "Parallel cells", type: "number", defaultValue: 1, min: 1, max: 20, unit: "P" },
      { key: "capacityMah", label: "Total pack capacity", type: "number", defaultValue: 5200, min: 50, max: 100000, unit: "mAh" },
      { key: "cRating", label: "Continuous discharge (0 = unknown)", type: "number", defaultValue: 35, min: 0, max: 250, unit: "C" },
      { key: "burstCRating", label: "Burst discharge (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 500, unit: "C" },
      { key: "continuousCurrentA", label: "Pack current limit (0 = unspecified)", type: "number", defaultValue: 0, min: 0, max: 2000, unit: "A" },
      { key: "connectorCurrentA", label: "Connector/wiring limit (0 = unspecified)", type: "number", defaultValue: 0, min: 0, max: 2000, unit: "A" },
      { key: "nominalCellVoltageV", label: "Nominal cell voltage (0 = chemistry)", type: "number", defaultValue: 0, min: 0, max: 4.5, unit: "V" },
      { key: "maxCellVoltageV", label: "Full cell voltage (0 = chemistry)", type: "number", defaultValue: 0, min: 0, max: 4.5, unit: "V" },
      { key: "lowCellVoltageV", label: "Low cell voltage (0 = lab default)", type: "number", defaultValue: 0, min: 0, max: 4.5, unit: "V" },
      { key: "criticalCellVoltageV", label: "Critical cell voltage (0 = lab default)", type: "number", defaultValue: 0, min: 0, max: 4.5, unit: "V" },
      { key: "chargeRateC", label: "Charge rate (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 20, unit: "C" },
      { key: "dischargeConnector", label: "Discharge connector", type: "text", defaultValue: "" },
      { key: "balanceConnector", label: "Balance connector", type: "text", defaultValue: "" },
      { key: "packLengthMm", label: "Pack length (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 2000, unit: "mm" },
      { key: "packWidthMm", label: "Pack width (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 2000, unit: "mm" },
      { key: "packHeightMm", label: "Pack height (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 2000, unit: "mm" }
    ]
  },
  {
    type: "power-module",
    name: "Power Module",
    category: "Power",
    summary: "Voltage/current sensing and regulated FC power.",
    icon: "Gauge",
    ports: [
      powerIn,
      powerOut,
      { id: "analog-out", label: "ADC", kind: "analog", direction: "output" }
    ],
    properties: [
      { key: "maxAmps", label: "Continuous current", type: "number", defaultValue: 90, min: 5, max: 300, unit: "A" },
      { key: "peakAmps", label: "Burst current", type: "number", defaultValue: 140, min: 5, max: 500, unit: "A" },
      { key: "inputCellsMax", label: "Maximum battery cells", type: "number", defaultValue: 14, min: 2, max: 24, unit: "S" },
      { key: "regulatedVoltage", label: "Regulator", type: "number", defaultValue: 5.2, min: 4.8, max: 12, unit: "V" },
      { key: "regulatedMaxAmps", label: "Regulator maximum (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 100, unit: "A" }
    ]
  },
  {
    type: "fuse",
    name: "Fuse / Circuit Breaker",
    category: "Power",
    summary: "Replaceable or resettable overcurrent protection for a power branch.",
    icon: "Shield",
    ports: [
      powerIn,
      { id: "power-out", label: "PWR", kind: "power", direction: "output", required: true }
    ],
    properties: [
      { key: "ratingAmps", label: "Trip rating", type: "number", defaultValue: 80, min: 0.5, max: 1000, unit: "A" },
      { key: "voltageRating", label: "Voltage rating", type: "number", defaultValue: 60, min: 5, max: 1000, unit: "V" },
      { key: "protectionType", label: "Protection", type: "select", defaultValue: "Blade fuse", options: ["Blade fuse", "Cartridge fuse", "Resettable breaker", "Electronic fuse"] },
      { key: "spareCarried", label: "Spare carried", type: "boolean", defaultValue: true }
    ]
  },
  {
    type: "power-distribution-board",
    name: "Power Distribution Board",
    category: "Power",
    summary: "High-current distribution, branch protection, and optional auxiliary regulation.",
    icon: "CircuitBoard",
    ports: [powerIn, powerOut],
    properties: [
      { key: "branchCount", label: "Power branches", type: "number", defaultValue: 8, min: 2, max: 64 },
      { key: "continuousCurrentA", label: "Continuous current", type: "number", defaultValue: 120, min: 5, max: 1000, unit: "A" },
      { key: "peakCurrentA", label: "Peak current", type: "number", defaultValue: 180, min: 5, max: 1500, unit: "A" },
      { key: "protectedOutputs", label: "Protected outputs", type: "boolean", defaultValue: false },
      { key: "auxVoltage", label: "Auxiliary rail", type: "select", defaultValue: "5 V", options: ["None", "5 V", "12 V", "5 V + 12 V"] },
      { key: "auxCurrentA", label: "Auxiliary maximum (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 100, unit: "A" }
    ]
  },
  {
    type: "wiring-harness",
    name: "Wiring Harness",
    category: "Core",
    summary: "Documented power and signal loom with connector, gauge, shielding, and service-loop data.",
    icon: "Cable",
    ports: [
      powerIn,
      powerOut,
      { id: "pwm-in", label: "PWM", kind: "pwm", direction: "input" },
      { id: "pwm-out", label: "PWM", kind: "pwm", direction: "output" },
      { id: "uart-in", label: "UART", kind: "uart", direction: "input" },
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" },
      { id: "i2c-in", label: "I2C", kind: "i2c", direction: "input" },
      { id: "i2c-out", label: "I2C", kind: "i2c", direction: "output" },
      { id: "can-in", label: "CAN", kind: "can", direction: "input" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "powerWireAwg", label: "Power wire gauge", type: "number", defaultValue: 12, min: 2, max: 30, unit: "AWG" },
      { key: "signalWireAwg", label: "Signal wire gauge", type: "number", defaultValue: 24, min: 16, max: 32, unit: "AWG" },
      { key: "maxCurrentA", label: "Harness current", type: "number", defaultValue: 40, min: 0.5, max: 500, unit: "A" },
      { key: "connectorFamily", label: "Connector family", type: "text", defaultValue: "JST-GH / XT60" },
      { key: "shieldedDataPairs", label: "Shielded data pairs", type: "boolean", defaultValue: true },
      { key: "serviceLoopMm", label: "Service loop", type: "number", defaultValue: 30, min: 0, max: 500, unit: "mm" }
    ]
  },
  {
    type: "esc",
    name: "ESC",
    category: "Propulsion",
    summary: "Electronic speed controller.",
    icon: "Zap",
    ports: [
      powerIn,
      { id: "pwm-in", label: "PWM", kind: "pwm", direction: "input", required: true },
      powerOut
    ],
    properties: [
      { key: "protocol", label: "Protocol", type: "select", defaultValue: "PWM", options: ["PWM", "OneShot", "DShot150", "DShot300", "DShot600", "DroneCAN"] },
      { key: "maxAmps", label: "Continuous current", type: "number", defaultValue: 35, min: 5, max: 200, unit: "A" },
      { key: "peakAmps", label: "Peak current (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 300, unit: "A" },
      { key: "maxCells", label: "Maximum battery cells", type: "number", defaultValue: 6, min: 1, max: 24, unit: "S" },
      { key: "becVoltage", label: "BEC voltage (0 = none)", type: "number", defaultValue: 0, min: 0, max: 12, unit: "V" }
    ]
  },
  {
    type: "motor",
    name: "Motor",
    category: "Propulsion",
    summary: "Lift, cruise, or ground-drive propulsion motor.",
    icon: "CircleDot",
    ports: [
      powerIn,
      mountIn
    ],
    properties: [
      { key: "propulsionRole", label: "Role", type: "select", defaultValue: "Lift", options: ["Lift", "Cruise", "Ground drive"] },
      { key: "kv", label: "KV", type: "number", defaultValue: 920, min: 100, max: 4000 },
      { key: "propSize", label: "Prop size", type: "text", defaultValue: "10x4.5" },
      { key: "driveTorqueNm", label: "Ground drive torque", type: "number", defaultValue: 0, min: 0, max: 1000, unit: "Nm" },
      { key: "thrustGrams", label: "Thrust", type: "number", defaultValue: 950, min: 0, max: 20000, unit: "g" },
      { key: "maxCurrentA", label: "Maximum current (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 300, unit: "A" },
      { key: "maxCells", label: "Maximum battery cells (0 = unknown)", type: "number", defaultValue: 0, min: 0, max: 24, unit: "S" }
    ]
  },
  {
    type: "servo",
    name: "Control Servo",
    category: "Propulsion",
    summary: "Actuates a control surface or Rover steering linkage.",
    icon: "Settings2",
    ports: [powerIn, mountIn, { id: "pwm-in", label: "PWM", kind: "pwm", direction: "input", required: true }],
    properties: [
      { key: "function", label: "Control function", type: "text", defaultValue: "Control surface" },
      { key: "voltage", label: "Supply voltage", type: "number", defaultValue: 5, min: 3, max: 12, unit: "V" },
      { key: "torqueKgCm", label: "Rated torque", type: "number", defaultValue: 3, min: 0.1, max: 200, unit: "kg cm" }
    ]
  },
  {
    type: "gps",
    name: "GPS",
    category: "Sensors",
    summary: "Position and velocity source.",
    icon: "MapPin",
    ports: [
      powerIn,
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "select", defaultValue: "u-blox M10", options: ["u-blox M10", "u-blox F9P RTK", "H-RTK F9P RTK", "Here3 DroneCAN", "Here3+ DroneCAN", "SITL GPS"] },
      { key: "interface", label: "Interface", type: "select", defaultValue: "UART", options: ["UART", "DroneCAN"] },
      { key: "rateHz", label: "Rate", type: "number", defaultValue: 5, min: 1, max: 25, unit: "Hz" }
    ]
  },
  {
    type: "compass",
    name: "Compass",
    category: "Sensors",
    summary: "Magnetometer.",
    icon: "Compass",
    ports: [
      powerIn,
      { id: "i2c-out", label: "I2C", kind: "i2c", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "select", defaultValue: "RM3100", options: ["RM3100", "DroneCAN RM3100", "IST8310", "HMC5883", "SITL Compass"] },
      { key: "interface", label: "Interface", type: "select", defaultValue: "I2C", options: ["I2C", "DroneCAN"] },
      { key: "external", label: "External", type: "boolean", defaultValue: true }
    ]
  },
  {
    type: "rangefinder",
    name: "Rangefinder",
    category: "Sensors",
    summary: "Altitude or obstacle range sensor.",
    icon: "ScanLine",
    ports: [
      powerIn,
      mountIn,
      { id: "i2c-out", label: "I2C", kind: "i2c", direction: "output" },
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "select", defaultValue: "Benewake TFmini", options: ["Benewake TFmini", "Benewake TFmini-S", "LightWare SF11", "SITL Rangefinder"] },
      { key: "rangeMeters", label: "Range", type: "number", defaultValue: 12, min: 1, max: 120, unit: "m" }
    ]
  },
  {
    type: "airspeed-sensor",
    name: "Airspeed Sensor",
    category: "Sensors",
    summary: "Pitot/static source for fixed-wing wind and speed control.",
    icon: "Wind",
    ports: [
      powerIn,
      mountIn,
      { id: "analog-out", label: "ADC", kind: "analog", direction: "output" },
      { id: "i2c-out", label: "I2C", kind: "i2c", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "select", defaultValue: "MS4525DO", options: ["MS4525DO", "MS5525", "Analog MPXV7002", "DroneCAN Airspeed"] },
      { key: "interface", label: "Interface", type: "select", defaultValue: "I2C MS4525", options: ["I2C MS4525", "I2C MS5525", "Analog", "DroneCAN"] },
      { key: "pitotTubeMm", label: "Pitot tube", type: "number", defaultValue: 80, min: 20, max: 500, unit: "mm" },
      { key: "ratio", label: "Ratio", type: "number", defaultValue: 2, min: 0.5, max: 5 }
    ]
  },
  {
    type: "optical-flow",
    name: "Optical Flow",
    category: "Sensors",
    summary: "Ground-velocity sensor for indoor or GPS-denied hold.",
    icon: "Radar",
    ports: [
      powerIn,
      mountIn,
      { id: "i2c-out", label: "I2C", kind: "i2c", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" },
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "select", defaultValue: "PX4Flow", options: ["PX4Flow", "HereFlow", "ARK Flow", "UPixels T201", "SITL Optical Flow"] },
      { key: "interface", label: "Interface", type: "select", defaultValue: "I2C", options: ["I2C", "DroneCAN", "UART"] },
      { key: "fovDeg", label: "Field of view", type: "number", defaultValue: 42, min: 20, max: 160, unit: "deg" },
      { key: "requiresRangefinder", label: "Needs rangefinder", type: "boolean", defaultValue: true }
    ]
  },
  {
    type: "telemetry-radio",
    name: "Telemetry Radio",
    category: "Comms",
    summary: "MAVLink radio link.",
    icon: "Radio",
    ports: [
      powerIn,
      { id: "uart-in", label: "UART", kind: "uart", direction: "input" }
    ],
    properties: [
      { key: "band", label: "Band", type: "select", defaultValue: "915 MHz", options: ["433 MHz", "868 MHz", "915 MHz", "Wi-Fi UDP"] },
      { key: "baud", label: "Baud", type: "number", defaultValue: 57600, min: 9600, max: 921600 }
    ]
  },
  {
    type: "virtual-telemetry",
    name: "Virtual MAVLink Telemetry",
    category: "Comms",
    summary: "Software telemetry endpoint for SITL and Mission Planner relay connections.",
    icon: "Radio",
    ports: [
      powerIn,
      { id: "uart-in", label: "MAVLink", kind: "uart", direction: "input" }
    ],
    properties: [
      { key: "transport", label: "Transport", type: "select", defaultValue: "SITL bridge", options: ["SITL bridge", "UDP", "TCP"] },
      { key: "host", label: "Bind / destination host", type: "text", defaultValue: "127.0.0.1" },
      { key: "udpPort", label: "UDP port", type: "number", defaultValue: 14551, min: 1024, max: 65535 },
      { key: "tcpPort", label: "TCP relay port", type: "number", defaultValue: 5762, min: 1024, max: 65535 },
      { key: "missionPlannerReady", label: "Mission Planner relay", type: "boolean", defaultValue: true }
    ]
  },
  {
    type: "rc-receiver",
    name: "RC Receiver",
    category: "Comms",
    summary: "Primary or backup pilot command and receiver-link telemetry interface.",
    icon: "RadioTower",
    ports: [
      powerIn,
      { id: "uart-out", label: "RC", kind: "uart", direction: "output", required: true },
      { id: "telemetry-in", label: "TLM", kind: "telemetry", direction: "input" }
    ],
    properties: [
      { key: "protocol", label: "Protocol", type: "select", defaultValue: "CRSF", options: ["CRSF", "ELRS/CRSF", "SBUS", "FPort", "DSM/SRXL2", "IBUS"] },
      { key: "band", label: "Band", type: "select", defaultValue: "2.4 GHz", options: ["433 MHz", "868 MHz", "915 MHz", "2.4 GHz"] },
      { key: "diversity", label: "Antenna diversity", type: "boolean", defaultValue: true },
      { key: "failsafe", label: "Receiver failsafe", type: "select", defaultValue: "No pulses", options: ["No pulses", "Hold", "Preset channels"] }
    ]
  },
  {
    type: "companion-computer",
    name: "Companion Computer",
    category: "Comms",
    summary: "Onboard compute for MAVLink, perception, and autonomy workloads.",
    icon: "Cpu",
    ports: [
      powerIn,
      { id: "uart-in", label: "UART", kind: "uart", direction: "input" },
      { id: "gpio-in", label: "GPIO", kind: "gpio", direction: "input" },
      { id: "video-in", label: "VID", kind: "video", direction: "input" },
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" },
      { id: "gpio-out", label: "GPIO", kind: "gpio", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "select", defaultValue: "Raspberry Pi 5", options: ["Raspberry Pi 5", "Jetson Orin Nano", "Orange Pi 5", "SITL companion"] },
      { key: "powerWatts", label: "Power draw", type: "number", defaultValue: 8, min: 1, max: 80, unit: "W" },
      { key: "mavlinkBaud", label: "MAVLink baud", type: "number", defaultValue: 921600, min: 57600, max: 1500000 }
    ]
  },
  {
    type: "adsb-remote-id",
    name: "ADSB / Remote ID",
    category: "Comms",
    summary: "Traffic awareness or broadcast compliance module.",
    icon: "Radio",
    ports: [
      powerIn,
      { id: "uart-out", label: "UART", kind: "uart", direction: "output" },
      { id: "can-out", label: "CAN", kind: "can", direction: "output" }
    ],
    properties: [
      { key: "mode", label: "Mode", type: "select", defaultValue: "ADSB In", options: ["ADSB In", "Remote ID", "ADSB In + Remote ID"] },
      { key: "band", label: "Band", type: "select", defaultValue: "978 MHz", options: ["978 MHz", "1090 MHz", "2.4 GHz BLE/Wi-Fi"] }
    ]
  },
  {
    type: "parachute",
    name: "Recovery Parachute",
    category: "Safety",
    summary: "Emergency recovery system triggered by ArduPilot failsafe logic.",
    icon: "ShieldCheck",
    ports: [
      powerIn,
      mountIn,
      { id: "pwm-in", label: "PWM", kind: "pwm", direction: "input", required: true }
    ],
    properties: [
      { key: "trigger", label: "Trigger", type: "select", defaultValue: "Servo release", options: ["Servo release", "Pyro cutter", "Spring deployment"] },
      { key: "minAltitudeM", label: "Min altitude", type: "number", defaultValue: 30, min: 5, max: 500, unit: "m" },
      { key: "criticalSinkMps", label: "Critical sink", type: "number", defaultValue: 10, min: 1, max: 50, unit: "m/s" }
    ]
  },
  {
    type: "buzzer",
    name: "Buzzer / Status LED",
    category: "Safety",
    summary: "Local status, arming, and failsafe alert hardware.",
    icon: "Siren",
    ports: [
      powerIn,
      { id: "pwm-in", label: "AUX", kind: "pwm", direction: "input" }
    ],
    properties: [
      { key: "alertType", label: "Alert type", type: "select", defaultValue: "Buzzer + LED", options: ["Buzzer", "LED", "Buzzer + LED"] },
      { key: "loudnessDb", label: "Loudness", type: "number", defaultValue: 85, min: 40, max: 130, unit: "dB" }
    ]
  },
  {
    type: "camera",
    name: "Camera",
    category: "Payload",
    summary: "Video or perception payload.",
    icon: "Camera",
    ports: [
      powerIn,
      mountIn,
      { id: "video-out", label: "VID", kind: "video", direction: "output" }
    ],
    properties: [
      { key: "model", label: "Model", type: "text", defaultValue: "Global shutter cam" },
      { key: "resolution", label: "Resolution", type: "select", defaultValue: "1080p", options: ["720p", "1080p", "4K"] },
      { key: "massG", label: "Mass", type: "number", defaultValue: 45, min: 5, max: 5000, unit: "g" }
    ]
  },
  {
    type: "payload-mount",
    name: "Payload Mount",
    category: "Payload",
    summary: "Fixed, isolated, or quick-release mechanical interface for mission equipment.",
    icon: "PanelsTopLeft",
    ports: [mountIn, mountOut],
    properties: [
      { key: "mountType", label: "Mount type", type: "select", defaultValue: "Vibration isolated", options: ["Rigid", "Vibration isolated", "Quick release", "Rail"] },
      { key: "ratedPayloadG", label: "Rated payload", type: "number", defaultValue: 1000, min: 10, max: 100000, unit: "g" },
      { key: "isolationFrequencyHz", label: "Isolation frequency", type: "number", defaultValue: 30, min: 1, max: 500, unit: "Hz" },
      { key: "retention", label: "Secondary retention", type: "boolean", defaultValue: true }
    ]
  },
  {
    type: "gimbal",
    name: "Gimbal",
    category: "Payload",
    summary: "Stabilized payload mount.",
    icon: "Rotate3D",
    ports: [
      powerIn,
      mountIn,
      { id: "pwm-in", label: "PWM", kind: "pwm", direction: "input" },
      mountOut
    ],
    properties: [
      { key: "axes", label: "Axes", type: "select", defaultValue: "3-axis", options: ["1-axis", "2-axis", "3-axis"] },
      { key: "maxPayloadG", label: "Payload", type: "number", defaultValue: 250, min: 20, max: 10000, unit: "g" }
    ]
  }
];

export function getComponentDefinition(type: string): ComponentDefinition {
  const definition = componentCatalog.find((component) => component.type === type);
  if (!definition) {
    throw new Error(`Unknown component type: ${type}`);
  }
  return definition;
}

export function getPort(componentType: string, handleId?: string | null): ComponentPort | undefined {
  if (!handleId) {
    return undefined;
  }
  return componentCatalog.find((component) => component.type === componentType)?.ports.find((port) => port.id === handleId);
}

export function defaultPropertiesForComponent(componentType: string) {
  const definition = getComponentDefinition(componentType);
  return Object.fromEntries(
    [...definition.properties, ...productSpecProperties].map((property) => [property.key, property.defaultValue])
  ) as Record<string, string | number | boolean>;
}

export function createComponentNode(componentType: string, index: number): DesignNode {
  const definition = getComponentDefinition(componentType);

  return {
    id: `${componentType}-${crypto.randomUUID()}`,
    type: "componentNode",
    position: {
      x: 220 + (index % 4) * 110,
      y: 120 + Math.floor(index / 4) * 120
    },
    data: {
      componentType,
      label: definition.name,
      properties: defaultPropertiesForComponent(componentType)
    }
  };
}
