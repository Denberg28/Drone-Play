/* Sim — Core circuit, component, wire, and diagnostic types
   Authoritative type definitions shared by the pure electrical simulator,
   level evaluator, and 3D Three.js workbench renderer. */

export type ComponentId =
  | 'battery'
  | 'esc'
  | 'fc'
  | 'motor1'
  | 'motor2'
  | 'motor3'
  | 'motor4'
  | 'elrs'
  | 'gps';

export type PadRole =
  | 'BAT_POS'
  | 'BAT_NEG'
  | 'VBAT_IN'
  | 'VBAT_OUT'
  | 'GND'
  | 'PWR_5V_OUT'
  | 'PWR_5V_IN'
  | 'UART_TX'
  | 'UART_RX'
  | 'I2C_SDA'
  | 'I2C_SCL'
  | 'MOTOR_SIG_OUT'
  | 'MOTOR_SIG_IN'
  | 'MOTOR_PHASE_ESC'
  | 'MOTOR_PHASE_MOTOR';

export type WireColor =
  | 'red'
  | 'black'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'white'
  | 'orange';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PadDef {
  id: string;
  componentId: ComponentId;
  label: string;
  role: PadRole;
  maxVoltage: number;
  /** Optional channel metadata (e.g. motor index 1..4, UART index 1..2, phase A/B/C) */
  motorIndex?: 1 | 2 | 3 | 4;
  uartIndex?: 1 | 2;
  phase?: 'A' | 'B' | 'C';
  /** Local 3D offset relative to the parent component center (in scene units, 1 unit = 10mm) */
  localPos: Vec3;
  /** Default recommended wire color when the user starts wiring from this pad */
  recommendedColor: WireColor;
}

export interface ComponentDef {
  id: ComponentId;
  name: string;
  shortName: string;
  description: string;
  /** Center position in ergonomic Spread Bench View (easy thumb access) */
  spreadPos: Vec3;
  /** Center position in Stacked Quadcopter View (realistic assembled 5" quad) */
  stackPos: Vec3;
  /** Dimensions (width x height x depth) in scene units */
  size: Vec3;
  pads: PadDef[];
}

export interface Wire {
  id: string;
  fromPadId: string;
  toPadId: string;
  color: WireColor;
  /** Pre-placed wires in Fault Finder levels can still be cut/replaced by the player */
  preplaced?: boolean;
}

export type FaultCode =
  | 'SHORT_CIRCUIT'
  | 'REVERSE_POLARITY'
  | 'OVERVOLTAGE'
  | 'UART_CROSSOVER_ERROR'
  | 'I2C_SWAP_ERROR'
  | 'MOTOR_PHASE_ERROR'
  | 'SIGNAL_MISMATCH'
  | 'MISSING_GROUND';

export type FaultSeverity = 'critical' | 'warning';

export interface DiagnosticFault {
  id: string;
  code: FaultCode;
  severity: FaultSeverity;
  title: string;
  detail: string;
  fixHint: string;
  affectedPadIds: string[];
  affectedWireIds: string[];
  affectedComponents: ComponentId[];
}

export interface ContinuityResult {
  passed: boolean;
  resistanceLabel: string;
  beepAlarm: boolean;
  summary: string;
  shortedPadIds: string[];
}

export interface MotorStatus {
  motorIndex: 1 | 2 | 3 | 4;
  componentId: ComponentId;
  phasesConnected: number;
  signalConnected: boolean;
  /** Betaflight default props-in rotation: M1 CW, M2 CCW, M3 CCW, M4 CW */
  expectedDirection: 'CW' | 'CCW';
  spinning: boolean;
  faulted: boolean;
}

export interface SubsystemStatus {
  batteryAttached: boolean;
  escPowered: boolean;
  fcPowered: boolean;
  bec5vActive: boolean;
  escSignalsReady: boolean;
  motorsReadyCount: number;
  motors: MotorStatus[];
  elrsPowered: boolean;
  elrsLinked: boolean;
  gpsPowered: boolean;
  gpsUartLinked: boolean;
  compassLinked: boolean;
  readyForBenchHover: boolean;
}

export interface SimulationReport {
  powered: boolean;
  smokeStopperEnabled: boolean;
  smokeStopperTripped: boolean;
  magicSmoke: boolean;
  batteryVoltage: number;
  estimatedCurrentAmps: number;
  faults: DiagnosticFault[];
  subsystems: SubsystemStatus;
  damagedComponents: ComponentId[];
  faultWireIds: string[];
  faultPadIds: string[];
}
