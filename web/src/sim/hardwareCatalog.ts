import type {
  ComponentDef,
  ComponentId,
  FcBoardId,
  FcBoardProfile,
  GpsModuleId,
  GpsModuleProfile,
  HardwareSelection,
  PadDef,
  Vec3,
  WireColor,
} from './types';

/* Sim — Electrical safety thresholds
   Nominal 4S LiPo full charge (16.8V), VTX 9V BEC rail, and regulated 5V/4V5 rail.
   Adjusting these constants updates overvoltage fault thresholds across all boards. */
export const BATTERY_FULL_VOLTS = 16.8;
export const BEC_9V_VOLTS = 9.0;
export const BEC_5V_VOLTS = 5.0;
export const LOGIC_MAX_VOLTS = 5.5;

export const DEFAULT_HARDWARE_SELECTION: HardwareSelection = {
  fcBoardId: 'speedybee_f405_v4',
  gpsModuleId: 'hglrc_m100',
};

/* UI — Wire silicone insulation palette
   Standard FPV wiring colors (22AWG–12AWG). Keep red (+V) and black (GND) unambiguous. */
export const WIRE_COLOR_HEX: Record<WireColor, string> = {
  red: '#ef4444',
  black: '#1f242c',
  yellow: '#facc15',
  green: '#22c55e',
  blue: '#3b82f6',
  white: '#e2e8f0',
  orange: '#f97316',
};

export const WIRE_COLOR_LABELS: Record<WireColor, string> = {
  red: 'Red (+V)',
  black: 'Black (GND)',
  yellow: 'Yellow (TX / Sig)',
  green: 'Green (RX / Sig)',
  blue: 'Blue (SDA)',
  white: 'White (SCL)',
  orange: 'Orange (Phase)',
};

/* Hardware — Real-world Flight Controller board profiles & exact physical pad maps
   Every silkscreen label and physical pad coordinate matches official board layouts:
   - SpeedyBee F405 V4 (30.5×30.5mm):
       Top-right edge (ELRS/RX UART2): GND · 4V5 · T2 · R2
       Bottom-front row (GPS UART6 + I2C + VTX 9V): SDA · SCL · G · 4V5 · T6 · R6 · 9V
       Bottom-rear ESC direct-solder bus: GND · BAT · M1 · M2 · M3 · M4
   - SpeedyBee F405 WING APP (52×32mm tall vertical wing PCB):
       Top edge (DJI 9V + GPS UART3/I2C): 9V · SCL · 4V5 · T3 · R3 · GND · SDA
       Lower-center ELRS header row: T1 · R1 · 4V5 · GND
       Bottom PDB + PWM header row: G · BAT+ · S1 · S2 · S3 · S4
   - TBS Lucid H743 Wing (54×36mm):
       Top edge (GPS UART2/I2C): 5V · GND · TX2 · RX2 · SDA · SCL
       Right edge (ELRS/CRSF UART6): 5V · GND · TX6 · RX6 | Left edge: 9V
       Bottom edge (Power + PWM): GND · VBAT · M1 · M2 · M3 · M4 */
export const FC_BOARD_PROFILES: Record<FcBoardId, FcBoardProfile> = {
  speedybee_f405_v4: {
    id: 'speedybee_f405_v4',
    name: 'SpeedyBee F405 V4',
    shortName: 'SB F405 V4',
    mcu: 'STM32F405 · ICM42688P · BLE',
    firmware: 'Betaflight / INAV (SPEEDYBEEF405V4)',
    pcbSilkscreen: 'SPEEDYBEE F405 V4',
    pcbColorHex: '#151920',
    accentColorHex: '#f59e0b',
    size: { x: 4.3, y: 0.26, z: 3.9 },
    elrsUartLabel: 'Top-Right UART2 (GND·4V5·T2·R2)',
    gpsUartLabel: 'Bottom-Left UART6 (SDA·SCL·G·4V5·T6·R6)',
    description:
      '30.5×30.5mm freestyle stack FC. Exact pads: Top-right ELRS (GND·4V5·T2·R2), bottom GPS (SDA·SCL·G·4V5·T6·R6) + 9V VTX, and bottom ESC bus (GND·BAT·M1–M4).',
    padLabels: {
      'fc:gnd': 'GND',
      'fc:vbat': 'BAT',
      'fc:m1': 'M1',
      'fc:m2': 'M2',
      'fc:m3': 'M3',
      'fc:m4': 'M4',
      'fc:gnd_u1': 'GND',
      'fc:5v_u1': '4V5',
      'fc:tx1': 'T2',
      'fc:rx1': 'R2',
      'fc:sda': 'SDA',
      'fc:scl': 'SCL',
      'fc:gnd_u2': 'G',
      'fc:5v_u2': '4V5',
      'fc:tx2': 'T6',
      'fc:rx2': 'R6',
      'fc:9v': '9V',
    },
    padPositions: {
      // Top-right edge — ELRS/Receiver UART2 (exact SpeedyBee F405 V4 diagram)
      'fc:gnd_u1': { x: 0.02, y: 0.17, z: -1.62 },
      'fc:5v_u1': { x: 0.58, y: 0.17, z: -1.62 },
      'fc:tx1': { x: 1.14, y: 0.17, z: -1.62 },
      'fc:rx1': { x: 1.70, y: 0.17, z: -1.62 },
      // Bottom-front row — GPS UART6 + I2C + 9V VTX BEC (exact SpeedyBee F405 V4 bottom edge)
      'fc:sda': { x: -1.80, y: 0.17, z: 0.92 },
      'fc:scl': { x: -1.24, y: 0.17, z: 0.92 },
      'fc:gnd_u2': { x: -0.68, y: 0.17, z: 0.92 },
      'fc:5v_u2': { x: -0.12, y: 0.17, z: 0.92 },
      'fc:tx2': { x: 0.44, y: 0.17, z: 0.92 },
      'fc:rx2': { x: 1.00, y: 0.17, z: 0.92 },
      'fc:9v': { x: 1.72, y: 0.17, z: 0.92 },
      // Bottom-rear ESC direct-solder bus (aligned straight above 4-in-1 ESC!)
      'fc:gnd': { x: -1.45, y: 0.17, z: 1.66 },
      'fc:vbat': { x: -0.87, y: 0.17, z: 1.66 },
      'fc:m1': { x: -0.29, y: 0.17, z: 1.66 },
      'fc:m2': { x: 0.29, y: 0.17, z: 1.66 },
      'fc:m3': { x: 0.87, y: 0.17, z: 1.66 },
      'fc:m4': { x: 1.45, y: 0.17, z: 1.66 },
    },
  },
  speedybee_f405_wing_app: {
    id: 'speedybee_f405_wing_app',
    name: 'SpeedyBee F405 WING APP',
    shortName: 'SB F405 Wing',
    mcu: 'STM32F405 · 3× BEC · BLE/Wi-Fi',
    firmware: 'INAV / ArduPilot (SPEEDYBEEF405WING)',
    pcbSilkscreen: 'F405-WING APP',
    pcbColorHex: '#141a21',
    accentColorHex: '#eab308',
    size: { x: 3.9, y: 0.3, z: 4.4 },
    elrsUartLabel: 'Lower-Center UART1 (T1·R1·4V5·GND)',
    gpsUartLabel: 'Top Edge UART3 (SCL·4V5·T3·R3·GND·SDA)',
    description:
      '52×32mm tall vertical Wing/VTOL FC. Exact pads: Top GPS row (9V · SCL·4V5·T3·R3·GND·SDA), lower-center ELRS header (T1·R1·4V5·GND), and bottom PDB+PWM row (G·BAT+·S1–S4).',
    padLabels: {
      'fc:gnd': 'G',
      'fc:vbat': 'BAT+',
      'fc:m1': 'S1',
      'fc:m2': 'S2',
      'fc:m3': 'S3',
      'fc:m4': 'S4',
      'fc:tx1': 'T1',
      'fc:rx1': 'R1',
      'fc:5v_u1': '4V5',
      'fc:gnd_u1': 'GND',
      'fc:9v': '9V',
      'fc:scl': 'SCL',
      'fc:5v_u2': '4V5',
      'fc:tx2': 'T3',
      'fc:rx2': 'R3',
      'fc:gnd_u2': 'GND',
      'fc:sda': 'SDA',
    },
    padPositions: {
      // Top edge — exact SpeedyBee F405 WING APP front board order (9V | SCL 4V5 T3 R3 GND SDA)
      'fc:9v': { x: -1.62, y: 0.19, z: -1.92 },
      'fc:scl': { x: -1.06, y: 0.19, z: -1.92 },
      'fc:5v_u2': { x: -0.52, y: 0.19, z: -1.92 },
      'fc:tx2': { x: 0.02, y: 0.19, z: -1.92 },
      'fc:rx2': { x: 0.56, y: 0.19, z: -1.92 },
      'fc:gnd_u2': { x: 1.10, y: 0.19, z: -1.92 },
      'fc:sda': { x: 1.64, y: 0.19, z: -1.92 },
      // Lower-center ELRS / Crossfire pin header right above PWM outputs (exact: T1 R1 4V5 GND)
      'fc:tx1': { x: -0.88, y: 0.19, z: 1.15 },
      'fc:rx1': { x: -0.29, y: 0.19, z: 1.15 },
      'fc:5v_u1': { x: 0.30, y: 0.19, z: 1.15 },
      'fc:gnd_u1': { x: 0.89, y: 0.19, z: 1.15 },
      // Bottom PDB Power + PWM S1–S4 header row
      'fc:gnd': { x: -1.45, y: 0.19, z: 1.92 },
      'fc:vbat': { x: -0.87, y: 0.19, z: 1.92 },
      'fc:m1': { x: -0.29, y: 0.19, z: 1.92 },
      'fc:m2': { x: 0.29, y: 0.19, z: 1.92 },
      'fc:m3': { x: 0.87, y: 0.19, z: 1.92 },
      'fc:m4': { x: 1.45, y: 0.19, z: 1.92 },
    },
  },
  tbs_lucid_h7_wing: {
    id: 'tbs_lucid_h7_wing',
    name: 'TBS Lucid H743 Wing',
    shortName: 'TBS H7 Wing',
    mcu: 'STM32H743 480MHz · Dual ICM42688',
    firmware: 'ArduPilot / INAV (TBS_LUCID_H7_WING)',
    pcbSilkscreen: 'TBS LUCID H743 WING',
    pcbColorHex: '#17171c',
    accentColorHex: '#ef4444',
    size: { x: 4.5, y: 0.32, z: 3.6 },
    elrsUartLabel: 'Right Edge UART6 (5V·GND·TX6·RX6)',
    gpsUartLabel: 'Top Edge UART2 (5V·GND·TX2·RX2·SDA·SCL)',
    description:
      'STM32H743 wing/VTOL autopilot (3–12S). Uses UART6 (TX6/RX6) for RC/ELRS/CRSF, DMA UART2 (TX2/RX2) + 5V + SDA/SCL for GPS, M1–M4 outputs, and 9V VTX BEC.',
    padLabels: {
      'fc:gnd': 'GND',
      'fc:vbat': 'VBAT',
      'fc:m1': 'M1',
      'fc:m2': 'M2',
      'fc:m3': 'M3',
      'fc:m4': 'M4',
      'fc:5v_u1': '5V',
      'fc:gnd_u1': 'GND',
      'fc:tx1': 'TX6',
      'fc:rx1': 'RX6',
      'fc:5v_u2': '5V',
      'fc:gnd_u2': 'GND',
      'fc:tx2': 'TX2',
      'fc:rx2': 'RX2',
      'fc:sda': 'SDA',
      'fc:scl': 'SCL',
      'fc:9v': '9V',
    },
    padPositions: {
      // Top edge — GPS DMA UART2 + I2C
      'fc:5v_u2': { x: -1.45, y: 0.2, z: -1.48 },
      'fc:gnd_u2': { x: -0.87, y: 0.2, z: -1.48 },
      'fc:tx2': { x: -0.29, y: 0.2, z: -1.48 },
      'fc:rx2': { x: 0.29, y: 0.2, z: -1.48 },
      'fc:sda': { x: 0.87, y: 0.2, z: -1.48 },
      'fc:scl': { x: 1.45, y: 0.2, z: -1.48 },
      // Right edge — ELRS/CRSF UART6
      'fc:5v_u1': { x: 1.95, y: 0.2, z: -0.92 },
      'fc:gnd_u1': { x: 1.95, y: 0.2, z: -0.31 },
      'fc:tx1': { x: 1.95, y: 0.2, z: 0.31 },
      'fc:rx1': { x: 1.95, y: 0.2, z: 0.92 },
      // Left edge — 9V/12V VTX BEC
      'fc:9v': { x: -1.95, y: 0.2, z: -0.55 },
      // Bottom edge — Power + PWM M1–M4 (aligned above ESC)
      'fc:gnd': { x: -1.45, y: 0.2, z: 1.48 },
      'fc:vbat': { x: -0.87, y: 0.2, z: 1.48 },
      'fc:m1': { x: -0.29, y: 0.2, z: 1.48 },
      'fc:m2': { x: 0.29, y: 0.2, z: 1.48 },
      'fc:m3': { x: 0.87, y: 0.2, z: 1.48 },
      'fc:m4': { x: 1.45, y: 0.2, z: 1.48 },
    },
  },
};

export const FC_BOARD_LIST: FcBoardProfile[] = Object.values(FC_BOARD_PROFILES);

/* Hardware — Real-world GPS + Compass module profiles
   Notice the physically different pin orders between HGLRC M100 and Walksnail WS-M181! */
export const GPS_MODULE_PROFILES: Record<GpsModuleId, GpsModuleProfile> = {
  hglrc_m100: {
    id: 'hglrc_m100',
    name: 'HGLRC M100-5883 (M10)',
    shortName: 'HGLRC M10',
    chipset: 'u-blox M10 · QMC5883L Compass',
    pcbSilkscreen: 'HGLRC M100-5883',
    pcbColorHex: '#181c23',
    ceramicColorHex: '#d4be9b',
    description:
      '21×21mm M10 GNSS + QMC5883L magnetometer. Physical pin order: SCL · SDA · RX · TX · 5V · GND.',
    pinOrder: ['gps:scl', 'gps:sda', 'gps:rx', 'gps:tx', 'gps:5v', 'gps:gnd'],
  },
  walksnail_ws_m181: {
    id: 'walksnail_ws_m181',
    name: 'Walksnail WS-M181 (M10)',
    shortName: 'Walksnail M10',
    chipset: 'u-blox M10 · IST8310/QMC5883 Compass',
    pcbSilkscreen: 'WALKSNAIL WS-M181',
    pcbColorHex: '#1b2029',
    ceramicColorHex: '#c9a97d',
    description:
      'Compact 18×18mm Walksnail M10 GNSS + compass. Physical pin order: TX · RX · GND · 5V · SCL · SDA.',
    pinOrder: ['gps:tx', 'gps:rx', 'gps:gnd', 'gps:5v', 'gps:scl', 'gps:sda'],
  },
};

export const GPS_MODULE_LIST: GpsModuleProfile[] = Object.values(GPS_MODULE_PROFILES);

/* 3D — Hardware component catalog and Vertical Spine layout
   Coordinates use 1 scene unit = 10mm.
   - spreadPos (Vertical Spine):
       TOP:    GPS (north of FC), FC (center-top), ELRS (east of FC)
       MID:    SpeedyBee BLS 55A 4-in-1 ESC (GND·VBAT·S1–S4 aligned straight under FC!)
               Left Motors: M4 FL & M3 RL | Right Motors: M2 FR & M1 RR
       BOTTOM: 4S LiPo directly below ESC (LIPO- left, LIPO+ right matching BLS 55A ESC!) */
export const HARDWARE_CATALOG: ComponentDef[] = [
  {
    id: 'battery',
    name: '4S LiPo Battery (1500mAh 16.8V)',
    shortName: '4S LiPo',
    description:
      'Main 4S flight pack with XT60 leads (LIPO- left, LIPO+ right matching SpeedyBee BLS 55A ESC). Always verify continuity first.',
    spreadPos: { x: 0, y: 0.45, z: 6.4 },
    stackPos: { x: 0, y: 0.55, z: 6.2 },
    size: { x: 3.4, y: 0.9, z: 1.7 },
    pads: [
      {
        id: 'battery:neg',
        componentId: 'battery',
        label: 'LIPO-',
        role: 'BAT_NEG',
        maxVoltage: 25.2,
        localPos: { x: -0.65, y: 0.48, z: -0.85 },
        recommendedColor: 'black',
      },
      {
        id: 'battery:pos',
        componentId: 'battery',
        label: 'LIPO+',
        role: 'BAT_POS',
        maxVoltage: 25.2,
        localPos: { x: 0.65, y: 0.48, z: -0.85 },
        recommendedColor: 'red',
      },
    ],
  },
  {
    id: 'esc',
    name: 'SpeedyBee BLS 55A 4-in-1 ESC',
    shortName: '4-in-1 ESC',
    description:
      'Mid-bench 55A 4-in-1 ESC: BAT- (left) & BAT+ (right) on bottom, 2 Left motors (M4/M3), 2 Right motors (M2/M1), and straight GND·VBAT·S1–S4 harness on top.',
    spreadPos: { x: 0, y: 0.25, z: 2.1 },
    stackPos: { x: 0, y: 0.3, z: 0 },
    size: { x: 3.9, y: 0.3, z: 3.6 },
    pads: [
      // Battery XT60 pads (south edge — matches SpeedyBee BLS 55A ESC: BAT- left, BAT+ right)
      {
        id: 'esc:bat_neg',
        componentId: 'esc',
        label: 'BAT-',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: -0.65, y: 0.19, z: 1.5 },
        recommendedColor: 'black',
      },
      {
        id: 'esc:bat_pos',
        componentId: 'esc',
        label: 'BAT+',
        role: 'VBAT_IN',
        maxVoltage: 25.2,
        localPos: { x: 0.65, y: 0.19, z: 1.5 },
        recommendedColor: 'red',
      },
      // ESC-to-FC 6-pad harness (north edge — aligned 1-to-1 vertically with FC GND·BAT·M1–M4!)
      {
        id: 'esc:gnd_out',
        componentId: 'esc',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: -1.45, y: 0.19, z: -1.48 },
        recommendedColor: 'black',
      },
      {
        id: 'esc:vbat_out',
        componentId: 'esc',
        label: 'VBAT',
        role: 'VBAT_OUT',
        maxVoltage: 25.2,
        localPos: { x: -0.87, y: 0.19, z: -1.48 },
        recommendedColor: 'red',
      },
      {
        id: 'esc:sig_m1',
        componentId: 'esc',
        label: 'S1',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 1,
        localPos: { x: -0.29, y: 0.19, z: -1.48 },
        recommendedColor: 'yellow',
      },
      {
        id: 'esc:sig_m2',
        componentId: 'esc',
        label: 'S2',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 2,
        localPos: { x: 0.29, y: 0.19, z: -1.48 },
        recommendedColor: 'green',
      },
      {
        id: 'esc:sig_m3',
        componentId: 'esc',
        label: 'S3',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 3,
        localPos: { x: 0.87, y: 0.19, z: -1.48 },
        recommendedColor: 'blue',
      },
      {
        id: 'esc:sig_m4',
        componentId: 'esc',
        label: 'S4',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 4,
        localPos: { x: 1.45, y: 0.19, z: -1.48 },
        recommendedColor: 'white',
      },
      // Motor 1 pads (Rear-Right edge: +x, +z)
      {
        id: 'esc:m1_a',
        componentId: 'esc',
        label: 'M1A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 1,
        phase: 'A',
        localPos: { x: 1.66, y: 0.19, z: 0.42 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m1_b',
        componentId: 'esc',
        label: 'M1B',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 1,
        phase: 'B',
        localPos: { x: 1.66, y: 0.19, z: 0.85 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m1_c',
        componentId: 'esc',
        label: 'M1C',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 1,
        phase: 'C',
        localPos: { x: 1.66, y: 0.19, z: 1.28 },
        recommendedColor: 'orange',
      },
      // Motor 2 pads (Front-Right edge: +x, -z)
      {
        id: 'esc:m2_a',
        componentId: 'esc',
        label: 'M2A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 2,
        phase: 'A',
        localPos: { x: 1.66, y: 0.19, z: -1.12 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m2_b',
        componentId: 'esc',
        label: 'M2B',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 2,
        phase: 'B',
        localPos: { x: 1.66, y: 0.19, z: -0.69 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m2_c',
        componentId: 'esc',
        label: 'M2C',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 2,
        phase: 'C',
        localPos: { x: 1.66, y: 0.19, z: -0.26 },
        recommendedColor: 'orange',
      },
      // Motor 3 pads (Rear-Left edge: -x, +z)
      {
        id: 'esc:m3_a',
        componentId: 'esc',
        label: 'M3A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 3,
        phase: 'A',
        localPos: { x: -1.66, y: 0.19, z: 0.42 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m3_b',
        componentId: 'esc',
        label: 'M3B',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 3,
        phase: 'B',
        localPos: { x: -1.66, y: 0.19, z: 0.85 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m3_c',
        componentId: 'esc',
        label: 'M3C',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 3,
        phase: 'C',
        localPos: { x: -1.66, y: 0.19, z: 1.28 },
        recommendedColor: 'orange',
      },
      // Motor 4 pads (Front-Left edge: -x, -z)
      {
        id: 'esc:m4_a',
        componentId: 'esc',
        label: 'M4A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 4,
        phase: 'A',
        localPos: { x: -1.66, y: 0.19, z: -1.12 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m4_b',
        componentId: 'esc',
        label: 'M4B',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 4,
        phase: 'B',
        localPos: { x: -1.66, y: 0.19, z: -0.69 },
        recommendedColor: 'orange',
      },
      {
        id: 'esc:m4_c',
        componentId: 'esc',
        label: 'M4C',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 4,
        phase: 'C',
        localPos: { x: -1.66, y: 0.19, z: -0.26 },
        recommendedColor: 'orange',
      },
    ],
  },
  {
    id: 'fc',
    name: 'SpeedyBee F405 V4 Flight Controller',
    shortName: 'FC',
    description:
      'Top-bench Flight Controller directly above ESC. Switch between SpeedyBee F405 V4, SpeedyBee F405 WING APP, and TBS Lucid H743 Wing.',
    spreadPos: { x: 0, y: 0.25, z: -2.65 },
    stackPos: { x: 0, y: 1.45, z: 0 },
    size: { x: 4.3, y: 0.26, z: 3.9 },
    pads: [
      {
        id: 'fc:gnd',
        componentId: 'fc',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:vbat',
        componentId: 'fc',
        label: 'BAT',
        role: 'VBAT_IN',
        maxVoltage: 25.2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:vbat'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:m1',
        componentId: 'fc',
        label: 'M1',
        role: 'MOTOR_SIG_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 1,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m1'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:m2',
        componentId: 'fc',
        label: 'M2',
        role: 'MOTOR_SIG_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m2'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:m3',
        componentId: 'fc',
        label: 'M3',
        role: 'MOTOR_SIG_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 3,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m3'],
        recommendedColor: 'blue',
      },
      {
        id: 'fc:m4',
        componentId: 'fc',
        label: 'M4',
        role: 'MOTOR_SIG_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 4,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m4'],
        recommendedColor: 'white',
      },
      {
        id: 'fc:gnd_u1',
        componentId: 'fc',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        uartIndex: 1,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_u1'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:5v_u1',
        componentId: 'fc',
        label: '4V5',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_u1'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:tx1',
        componentId: 'fc',
        label: 'T2',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:tx1'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:rx1',
        componentId: 'fc',
        label: 'R2',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:rx1'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:sda',
        componentId: 'fc',
        label: 'SDA',
        role: 'I2C_SDA',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:sda'],
        recommendedColor: 'blue',
      },
      {
        id: 'fc:scl',
        componentId: 'fc',
        label: 'SCL',
        role: 'I2C_SCL',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:scl'],
        recommendedColor: 'white',
      },
      {
        id: 'fc:gnd_u2',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        uartIndex: 2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_u2'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:5v_u2',
        componentId: 'fc',
        label: '4V5',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_u2'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:tx2',
        componentId: 'fc',
        label: 'T6',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:tx2'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:rx2',
        componentId: 'fc',
        label: 'R6',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:rx2'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:9v',
        componentId: 'fc',
        label: '9V',
        role: 'PWR_9V_OUT',
        maxVoltage: 12.6,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:9v'],
        recommendedColor: 'red',
      },
    ],
  },
  {
    id: 'elrs',
    name: 'ELRS 2.4GHz Nano Receiver',
    shortName: 'ELRS RX',
    description:
      'ExpressLRS 2.4GHz telemetry receiver. Requires regulated 4V5/5V, GND, and crossed UART (TX↔RX). Never wire to 9V or VBAT.',
    spreadPos: { x: 4.75, y: 0.24, z: -2.65 },
    stackPos: { x: 3.5, y: 0.7, z: 2.2 },
    size: { x: 1.7, y: 0.22, z: 2.4 },
    pads: [
      {
        id: 'elrs:5v',
        componentId: 'elrs',
        label: '5V',
        role: 'PWR_5V_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.15, z: -0.82 },
        recommendedColor: 'red',
      },
      {
        id: 'elrs:gnd',
        componentId: 'elrs',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.15, z: -0.27 },
        recommendedColor: 'black',
      },
      {
        id: 'elrs:tx',
        componentId: 'elrs',
        label: 'TX',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.15, z: 0.27 },
        recommendedColor: 'green',
      },
      {
        id: 'elrs:rx',
        componentId: 'elrs',
        label: 'RX',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.15, z: 0.82 },
        recommendedColor: 'yellow',
      },
    ],
  },
  {
    id: 'gps',
    name: 'HGLRC M100-5883 / Walksnail WS-M181 GPS',
    shortName: 'M10 GPS',
    description:
      'M10 GNSS + Compass pod directly north of FC. Pin order changes dynamically between HGLRC M100 and Walksnail WS-M181!',
    spreadPos: { x: 0, y: 0.34, z: -6.85 },
    stackPos: { x: 0, y: 1.5, z: -4.1 },
    size: { x: 3.2, y: 0.42, z: 2.1 },
    pads: [
      {
        id: 'gps:scl',
        componentId: 'gps',
        label: 'SCL',
        role: 'I2C_SCL',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: -1.3, y: 0.24, z: 0.82 },
        recommendedColor: 'white',
      },
      {
        id: 'gps:sda',
        componentId: 'gps',
        label: 'SDA',
        role: 'I2C_SDA',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: -0.78, y: 0.24, z: 0.82 },
        recommendedColor: 'blue',
      },
      {
        id: 'gps:rx',
        componentId: 'gps',
        label: 'RX',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: { x: -0.26, y: 0.24, z: 0.82 },
        recommendedColor: 'yellow',
      },
      {
        id: 'gps:tx',
        componentId: 'gps',
        label: 'TX',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: { x: 0.26, y: 0.24, z: 0.82 },
        recommendedColor: 'green',
      },
      {
        id: 'gps:5v',
        componentId: 'gps',
        label: '5V',
        role: 'PWR_5V_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: { x: 0.78, y: 0.24, z: 0.82 },
        recommendedColor: 'red',
      },
      {
        id: 'gps:gnd',
        componentId: 'gps',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        uartIndex: 2,
        localPos: { x: 1.3, y: 0.24, z: 0.82 },
        recommendedColor: 'black',
      },
    ],
  },
  // 4× Brushless 2306 Motors flanking Mid ESC: 2 Left (M4 FL, M3 RL) & 2 Right (M2 FR, M1 RR)
  createMotorComponent('motor1', 1, 'Motor 1 (Rear-Right CW)', 'M1 RR', { x: 4.8, y: 0.65, z: 3.55 }, { x: 4.4, y: 0.72, z: 4.4 }, -1),
  createMotorComponent('motor2', 2, 'Motor 2 (Front-Right CCW)', 'M2 FR', { x: 4.8, y: 0.65, z: 0.65 }, { x: 4.4, y: 0.72, z: -4.4 }, -1),
  createMotorComponent('motor3', 3, 'Motor 3 (Rear-Left CCW)', 'M3 RL', { x: -4.8, y: 0.65, z: 3.55 }, { x: -4.4, y: 0.72, z: 4.4 }, 1),
  createMotorComponent('motor4', 4, 'Motor 4 (Front-Left CW)', 'M4 FL', { x: -4.8, y: 0.65, z: 0.65 }, { x: -4.4, y: 0.72, z: -4.4 }, 1),
];

function createMotorComponent(
  id: ComponentId,
  motorIndex: 1 | 2 | 3 | 4,
  name: string,
  shortName: string,
  spreadPos: Vec3,
  stackPos: Vec3,
  leadSideX: 1 | -1,
): ComponentDef {
  return {
    id,
    name,
    shortName,
    description: `2306 1950KV 3-phase brushless motor (${shortName}). Connect all 3 leads (A, B, C) to ESC M${motorIndex} pads.`,
    spreadPos,
    stackPos,
    size: { x: 1.5, y: 1.25, z: 1.5 },
    pads: [
      {
        id: `${id}:a`,
        componentId: id,
        label: `M${motorIndex}A`,
        role: 'MOTOR_PHASE_MOTOR',
        maxVoltage: 25.2,
        motorIndex,
        phase: 'A',
        localPos: { x: leadSideX * 0.92, y: -0.32, z: -0.36 },
        recommendedColor: 'orange',
      },
      {
        id: `${id}:b`,
        componentId: id,
        label: `M${motorIndex}B`,
        role: 'MOTOR_PHASE_MOTOR',
        maxVoltage: 25.2,
        motorIndex,
        phase: 'B',
        localPos: { x: leadSideX * 0.92, y: -0.32, z: 0 },
        recommendedColor: 'orange',
      },
      {
        id: `${id}:c`,
        componentId: id,
        label: `M${motorIndex}C`,
        role: 'MOTOR_PHASE_MOTOR',
        maxVoltage: 25.2,
        motorIndex,
        phase: 'C',
        localPos: { x: leadSideX * 0.92, y: -0.32, z: 0.36 },
        recommendedColor: 'orange',
      },
    ],
  };
}

export const COMPONENT_BY_ID: Record<ComponentId, ComponentDef> = Object.fromEntries(
  HARDWARE_CATALOG.map((c) => [c.id, c]),
) as Record<ComponentId, ComponentDef>;

export const ALL_PADS: PadDef[] = HARDWARE_CATALOG.flatMap((c) => c.pads);

export const PAD_BY_ID: Record<string, PadDef> = Object.fromEntries(
  ALL_PADS.map((p) => [p.id, p]),
);

/* Sim — Authoritative helpers for active FC/GPS silkscreen labels & physical pad positions */
export function getEffectivePadLabel(
  padId: string,
  hardware: HardwareSelection = DEFAULT_HARDWARE_SELECTION,
): string {
  const fcProfile = FC_BOARD_PROFILES[hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
  if (padId in fcProfile.padLabels) {
    return fcProfile.padLabels[padId];
  }
  return PAD_BY_ID[padId]?.label ?? padId;
}

export function getEffectivePadLocalPos(
  padId: string,
  hardware: HardwareSelection = DEFAULT_HARDWARE_SELECTION,
): Vec3 {
  const pad = PAD_BY_ID[padId];
  if (!pad) return { x: 0, y: 0, z: 0 };

  // Dynamic GPS physical pin order (HGLRC M100 vs Walksnail WS-M181)
  if (pad.componentId === 'gps') {
    const gpsProfile =
      GPS_MODULE_PROFILES[hardware.gpsModuleId] ?? GPS_MODULE_PROFILES.hglrc_m100;
    const idx = gpsProfile.pinOrder.indexOf(padId as GpsModuleProfile['pinOrder'][number]);
    if (idx >= 0) {
      const xSlots = [-1.3, -0.78, -0.26, 0.26, 0.78, 1.3];
      return { x: xSlots[idx], y: 0.24, z: 0.82 };
    }
  }

  // Exact real-world per-board FC pad positions (SpeedyBee F405 V4, F405 WING APP, TBS Lucid H7 Wing)
  if (pad.componentId === 'fc') {
    const fcProfile = FC_BOARD_PROFILES[hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
    if (padId in fcProfile.padPositions) {
      return fcProfile.padPositions[padId];
    }
  }

  return pad.localPos;
}

/* Sim — Internal PCB copper traces */
export const INTERNAL_BOARD_BRIDGES: ReadonlyArray<[string, string]> = [
  ['esc:bat_pos', 'esc:vbat_out'],
  ['esc:bat_neg', 'esc:gnd_out'],
  ['fc:gnd', 'fc:gnd_u1'],
  ['fc:gnd', 'fc:gnd_u2'],
  ['fc:5v_u1', 'fc:5v_u2'],
];
