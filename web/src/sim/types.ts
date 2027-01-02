/* Sim — Core circuit, component, hardware profile, wire, and diagnostic types
   Authoritative type definitions shared by the pure electrical simulator,
   level evaluator, and 3D Three.js workbench renderer. */

export type ComponentId =
  | 'battery'
  | 'cap'
  | 'esc'
  | 'fc'
  | 'motor1'
  | 'motor2'
  | 'motor3'
  | 'motor4'
  | 'elrs'
  | 'gps'
  | 'camera'
  | 'vtx'
  | 'servo';

export type FcBoardId =
  | 'speedybee_f405_v4'
  | 'speedybee_f405_wing_app'
  | 'tbs_lucid_h7_wing';

export type GpsModuleId = 'hglrc_m100' | 'walksnail_ws_m181';

export type PackCells = 4 | 6;
export type WireGauge = 12 | 18 | 28;
export type SmokeStopperMode = 'off' | '1a' | '2a';

export interface HardwareSelection {
  fcBoardId: FcBoardId;
  gpsModuleId: GpsModuleId;
}

export interface BetaflightConfig {
  serialRxUart: number | null;
  gpsUart: number | null;
  vtxSaUart: number | null;
  rxProtocol: 'CRSF' | 'SBUS' | 'IBUS';
  propsOut: boolean;
  motorReversed: Record<1 | 2 | 3 | 4, boolean>;
  armAuxEnabled: boolean;
  beeperAuxEnabled: boolean;
  gpsRescueEnabled: boolean;
  angleAuxEnabled?: boolean;
  dshotProtocol?: 'DSHOT600' | 'DSHOT300' | 'DSHOT150';
  craftName?: string;
  vtxBand?: number;
  vtxChannel?: number;
  vtxPowerMw?: 25 | 200 | 400 | 800;
}

export interface FcBoardProfile {
  id: FcBoardId;
  name: string;
  shortName: string;
  mcu: string;
  firmware: string;
  pcbSilkscreen: string;
  pcbColorHex: string;
  accentColorHex: string;
  size: Vec3;
  elrsUartLabel: string;
  gpsUartLabel: string;
  elrsUartNum: number;
  gpsUartNum: number;
  vtxUartNum: number;
  description: string;
  /** Real-world board silkscreen labels keyed by canonical FC pad ID */
  padLabels: Record<string, string>;
  /** Exact local 3D pad positions on this specific physical PCB (1 unit = 10mm) */
  padPositions: Record<string, Vec3>;
}

export interface GpsModuleProfile {
  id: GpsModuleId;
  name: string;
  shortName: string;
  chipset: string;
  pcbSilkscreen: string;
  pcbColorHex: string;
  ceramicColorHex: string;
  description: string;
  /** Exact left-to-right physical pin order on the real hardware connector/pads */
  pinOrder: ReadonlyArray<'gps:scl' | 'gps:sda' | 'gps:rx' | 'gps:tx' | 'gps:5v' | 'gps:gnd'>;
}

export type PadRole =
  | 'BAT_POS'
  | 'BAT_NEG'
  | 'CAP_POS'
  | 'CAP_NEG'
  | 'VBAT_IN'
  | 'VBAT_OUT'
  | 'GND'
  | 'PWR_5V_OUT'
  | 'PWR_5V_IN'
  | 'PWR_9V_OUT'
  | 'PWR_9V_IN'
  | 'PWR_3V3_OUT'
  | 'UART_TX'
  | 'UART_RX'
  | 'I2C_SDA'
  | 'I2C_SCL'
  | 'MOTOR_SIG_OUT'
  | 'MOTOR_SIG_IN'
  | 'MOTOR_PHASE_ESC'
  | 'MOTOR_PHASE_MOTOR'
  | 'AUX_PWM_OUT'
  | 'ESC_TELEM_OUT'
  | 'ESC_TELEM_IN'
  | 'CURRENT_SENS_OUT'
  | 'CURRENT_SENS_IN'
  | 'LED_STRIP'
  | 'BUZZER_POS'
  | 'BUZZER_NEG'
  | 'CAM_CTRL'
  | 'SBUS_IN'
  | 'VIDEO_CAM_IN'
  | 'VIDEO_CAM_OUT'
  | 'VIDEO_VTX_OUT'
  | 'VIDEO_VTX_IN'
  | 'VTX_CONTROL'
  | 'SERVO_PWM_OUT'
  | 'SERVO_PWM_IN';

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
  motorIndex?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  uartIndex?: 1 | 2 | 3 | 4 | 5;
  phase?: 'A' | 'B' | 'C';
  /** Concise real-world FPV function shown in Probe mode */
  functionNote?: string;
  /** Local 3D offset relative to the parent component center (1 unit = 10mm) */
  localPos: Vec3;
  /** Default recommended wire color when the user starts wiring from this pad */
  recommendedColor: WireColor;
}

export interface ComponentDef {
  id: ComponentId;
  name: string;
  shortName: string;
  description: string;
  /** Center position in Vertical Spine Spread Bench View */
  spreadPos: Vec3;
  /** Center position in Stacked 5-inch Quadcopter View */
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
  /** Optional silicone wire gauge (12 AWG XT60 power, 18 AWG motors, 28 AWG signals) */
  awg?: WireGauge;
  /** Optional user-placed bench routing waypoints (in world XZ / height Y) for Tap-to-Route */
  waypoints?: Vec3[];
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
  | 'VIDEO_SIGNAL_ERROR'
  | 'VTX_CONTROL_ERROR'
  | 'WIRE_UNDERSIZED'
  | 'CAPACITOR_MISSING'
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

export type MultimeterDialMode = 'OFF' | 'VDC' | 'CONT' | 'OHM' | 'DIODE';

export interface MultimeterReading {
  dialMode: MultimeterDialMode;
  redPadId: string | null;
  blackPadId: string | null;
  lcdPrimary: string;
  lcdUnit: string;
  lcdModeTag: string;
  beep: 'none' | 'continuous' | 'cap_chirp' | 'warning';
  status: 'off' | 'open' | 'continuity' | 'ok' | 'warning' | 'danger';
  detail: string;
  verifiesSafePowerBus: boolean;
}

export interface RadioTxState {
  bound: boolean;
  armed: boolean;
  throttlePct: number;
  vtxPresetLabel: string;
  /** Optional AETR virtual transmitter channels (1000..2000 us, center 1500) */
  rollUs?: number;
  pitchUs?: number;
  yawUs?: number;
  aux1Us?: number;
  aux2Us?: number;
  aux3Us?: number;
  aux4Us?: number;
}

export interface MotorStatus {
  motorIndex: 1 | 2 | 3 | 4;
  componentId: ComponentId;
  phasesConnected: number;
  signalConnected: boolean;
  /** Target Betaflight rotation (respects Props-In vs Props-Out) */
  expectedDirection: 'CW' | 'CCW';
  /** Effective 3-phase spin direction combining physical wire permutation + Betaflight software reverse */
  actualDirection: 'CW' | 'CCW' | null;
  /** True when effective spin direction disagrees with expectedDirection */
  directionReversed: boolean;
  /** True when motor is software-reversed in Betaflight Motors tab */
  softwareReversed: boolean;
  spinning: boolean;
  /** Normalized per-motor spin speed (0..1) driven by armed throttle or Betaflight Motors slider */
  throttlePct?: number;
  faulted: boolean;
}

export interface SubsystemStatus {
  batteryAttached: boolean;
  capacitorFiltered: boolean;
  usbConnected: boolean;
  usbPoweredOnly: boolean;
  escPowered: boolean;
  fcPowered: boolean;
  bec5vActive: boolean;
  bec9vActive: boolean;
  escSignalsReady: boolean;
  escTelemetryLinked: boolean;
  currentSensorLinked: boolean;
  motorsReadyCount: number;
  motors: MotorStatus[];
  motorTestActive: boolean;
  elrsPowered: boolean;
  elrsLinked: boolean;
  txBound: boolean;
  txArmed: boolean;
  gpsPowered: boolean;
  gpsUartLinked: boolean;
  compassLinked: boolean;
  cameraPowered: boolean;
  cameraVideoLinked: boolean;
  vtxPowered: boolean;
  vtxVideoLinked: boolean;
  vtxSmartAudioLinked: boolean;
  analogFpvLive: boolean;
  servoPowered: boolean;
  servoSignalLinked: boolean;
  servoActive: boolean;
  bfPortsReady: boolean;
  bfReceiverReady: boolean;
  bfMotorsAligned: boolean;
  bfModesReady: boolean;
  bfConfigComplete: boolean;
  armingDisableFlags: string[];
  readyForBenchHover: boolean;
}

export interface SimulationReport {
  powered: boolean;
  usbConnected: boolean;
  packCells: PackCells;
  smokeStopperEnabled: boolean;
  smokeStopperMode: SmokeStopperMode;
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
