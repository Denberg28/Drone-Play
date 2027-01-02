import type {
  BetaflightConfig,
  ComponentDef,
  ComponentId,
  FcBoardId,
  FcBoardProfile,
  GpsModuleId,
  GpsModuleProfile,
  HardwareSelection,
  PackCells,
  PadDef,
  Vec3,
  WireColor,
  WireGauge,
} from './types';

/* Sim — Electrical safety thresholds
   Nominal 4S (16.8V) & 6S (25.2V) LiPo full charge, VTX 9V BEC rail, and regulated 5V/4V5 rail.
   Adjusting these constants updates overvoltage fault thresholds across all boards. */
export const BATTERY_FULL_VOLTS = 16.8;
export const BATTERY_6S_VOLTS = 25.2;
export const BEC_9V_VOLTS = 9.0;
export const BEC_5V_VOLTS = 5.0;
export const LOGIC_MAX_VOLTS = 5.5;

export function getPackFullVoltage(cells: PackCells = 4): number {
  return cells === 6 ? BATTERY_6S_VOLTS : BATTERY_FULL_VOLTS;
}

/* Sim — Wire gauge ampacity & physical 3D radius table (Real-world FPV silicone wire) */
export const WIRE_GAUGE_META: Record<
  WireGauge,
  { label: string; shortLabel: string; maxAmps: number; radius: number; purpose: string }
> = {
  12: {
    label: '12 AWG (90A XT60)',
    shortLabel: '12 AWG',
    maxAmps: 90,
    radius: 0.095,
    purpose: 'Main LiPo XT60 & Low-ESR Capacitor power leads',
  },
  18: {
    label: '18 AWG (35A Motor)',
    shortLabel: '18 AWG',
    maxAmps: 35,
    radius: 0.068,
    purpose: '3-Phase brushless motor stator leads',
  },
  28: {
    label: '28 AWG (2A Signal)',
    shortLabel: '28 AWG',
    maxAmps: 2,
    radius: 0.044,
    purpose: 'UART, I2C, DShot, Video, Servo & 5V/9V peripheral wires',
  },
};

export function createDefaultBetaflightConfig(
  fcBoardId: FcBoardId = 'speedybee_f405_v4',
  preconfigured = true,
): BetaflightConfig {
  const profile = FC_BOARD_PROFILES[fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
  if (!preconfigured) {
    return {
      serialRxUart: null,
      gpsUart: null,
      vtxSaUart: null,
      rxProtocol: 'SBUS',
      propsOut: false,
      motorReversed: { 1: false, 2: false, 3: false, 4: false },
      armAuxEnabled: false,
      beeperAuxEnabled: false,
      gpsRescueEnabled: false,
    };
  }
  return {
    serialRxUart: profile.elrsUartNum,
    gpsUart: profile.gpsUartNum,
    vtxSaUart: profile.vtxUartNum,
    rxProtocol: 'CRSF',
    propsOut: false,
    motorReversed: { 1: false, 2: false, 3: false, 4: false },
    armAuxEnabled: true,
    beeperAuxEnabled: true,
    gpsRescueEnabled: true,
  };
}

/* 3D — Authoritative 30.5×30.5mm M3 Stack Mounting Hole Offset (1 unit = 10mm)
   Shared identically by the Carbon Frame standoffs, BLS 55A ESC, and SpeedyBee F405 V4
   so all 4 M3 bolts pass dead-center through every yellow silicone grommet in Stack view. */
export const STACK_HOLE_OFFSET = 1.65;

export const DEFAULT_HARDWARE_SELECTION: HardwareSelection = {
  fcBoardId: 'speedybee_f405_v4',
  gpsModuleId: 'hglrc_m100',
};

/* UI — Wire silicone insulation palette
   Standard FPV wiring colors (28AWG–12AWG). Keep red (+V) and black (GND) unambiguous. */
export const WIRE_COLOR_HEX: Record<WireColor, string> = {
  red: '#dc2626',
  black: '#1f2937',
  yellow: '#eab308',
  green: '#16a34a',
  blue: '#2563eb',
  white: '#f8fafc',
  orange: '#ea580c',
};

export const WIRE_COLOR_LABELS: Record<WireColor, string> = {
  red: 'Red (+V)',
  black: 'Black (GND)',
  yellow: 'Yellow (TX / Video)',
  green: 'Green (RX / SmartAudio)',
  blue: 'Blue (SDA)',
  white: 'White (SCL / PWM)',
  orange: 'Orange (Motor / Servo)',
};

/* Hardware — Real-world Flight Controller board profiles (Photo-Audited)
   Every edge, row, left-to-right pad sequence, and flush PCB pad height matches the
   actual SpeedyBee / Oscar Liang hardware photos verbatim:
   - SpeedyBee F405 V4 (30.5×30.5mm M3 stack @ ±1.65, USB-C RIGHT, corner LED pads D1–D4):
       Top outer row (10 pads):     [5V · G · CAM] · CC · R5 · 3V3 · [G · 4V5 · R2 · T2]
       Top inner row (10 pads):     R3 · T3 · G · M5 · M6 · M7 · M8 · TEL · [S9] · SBUS
       Bottom inner row (11 pads):  [SDA · SCL] · 5V · G · LED · 5V · BAT · G · 5V · BZ+ · BZ-
       Bottom outer row (10 pads):  [4V5 · G · T6 · R6 · 9V · G · VTX · T1] · R1 · SBUS
       Rear 8-pin ESC header:       T · C · [M4 · M3 · M2 · M1 · V · G] (matches BLS 55A 1:1)
   - SpeedyBee F405 WING APP (52×32mm tall vertical Wing FC + PDB):
       Top edge (DJI 9V + GPS):     9V · SCL · 4V5 · T3 · R3 · GND · SDA
       Mid-left / right Analog FPV: 5V · G · CAM (left) | G · VTX · T2 (right) | S9 Servo
       Lower-left ELRS header:      T1 · R1 · 4V5 · GND
       Bottom PWM + PDB bus:        S1 · S2 · S3 · S4 (left) | BAT+ · GND (PDB right)
   - TBS Lucid H743 Wing (54×36mm):
       Top edge (GPS DMA UART2):    5V · GND · TX2 · RX2 · SDA · SCL
       Right edge (ELRS UART6):     5V · GND · TX6 · RX6 | Left edge: 5V · G · CAM · 9V · VTX · T1 · S9
       Bottom edge (PWM + Power):   M4 · M3 · M2 · M1 · VBAT · GND */
export const FC_BOARD_PROFILES: Record<FcBoardId, FcBoardProfile> = {
  speedybee_f405_v4: {
    id: 'speedybee_f405_v4',
    name: 'SpeedyBee F405 V4',
    shortName: 'SB F405 V4',
    mcu: 'STM32F405 · ICM42688P · BLE',
    firmware: 'Betaflight / INAV (SPEEDYBEEF405V4)',
    pcbSilkscreen: 'SPEEDYBEE F405 V4',
    pcbColorHex: '#181c22',
    accentColorHex: '#f59e0b',
    size: { x: 4.6, y: 0.22, z: 4.5 },
    elrsUartLabel: 'Top-Right UART2 (G·4V5·R2·T2)',
    gpsUartLabel: 'Bottom-Left UART6 (SDA·SCL / 4V5·G·T6·R6)',
    elrsUartNum: 2,
    gpsUartNum: 6,
    vtxUartNum: 1,
    description:
      '30.5×30.5mm stack FC (USB-C right, all 61 pads interactive incl. all 4 corner G·5V·D1–D4 LED triplets, S9/M5–M8, 5V/G/BAT, BZ+/BZ-, T/C).',
    padLabels: {
      // Rear 8-pin ESC header
      'fc:tel': 'T',
      'fc:curr': 'C',
      'fc:m4': 'M4',
      'fc:m3': 'M3',
      'fc:m2': 'M2',
      'fc:m1': 'M1',
      'fc:vbat': 'V',
      'fc:gnd': 'G',
      // Top outer row (10 pads)
      'fc:5v_cam': '5V',
      'fc:gnd_cam': 'G',
      'fc:cam': 'CAM',
      'fc:cc': 'CC',
      'fc:r5': 'R5',
      'fc:3v3': '3V3',
      'fc:gnd_u1': 'G',
      'fc:5v_u1': '4V5',
      'fc:rx1': 'R2',
      'fc:tx1': 'T2',
      // Top inner row (10 pads)
      'fc:r3': 'R3',
      'fc:t3': 'T3',
      'fc:gnd_top': 'G',
      'fc:m5': 'M5',
      'fc:m6': 'M6',
      'fc:m7': 'M7',
      'fc:m8': 'M8',
      'fc:tel_top': 'TEL',
      'fc:s9': 'S9',
      'fc:sbus_top': 'SBUS',
      // Bottom inner row (11 pads)
      'fc:sda': 'SDA',
      'fc:scl': 'SCL',
      'fc:5v_bot1': '5V',
      'fc:gnd_bot1': 'G',
      'fc:led': 'LED',
      'fc:5v_bot2': '5V',
      'fc:bat_bot': 'BAT',
      'fc:gnd_bot2': 'G',
      'fc:5v_bot3': '5V',
      'fc:bz_pos': 'BZ+',
      'fc:bz_neg': 'BZ-',
      // Bottom outer row (10 pads)
      'fc:5v_u2': '4V5',
      'fc:gnd_u2': 'G',
      'fc:tx2': 'T6',
      'fc:rx2': 'R6',
      'fc:9v': '9V',
      'fc:gnd_vtx': 'G',
      'fc:vtx': 'VTX',
      'fc:tx_vtx': 'T1',
      'fc:rx_vtx': 'R1',
      'fc:sbus_bot': 'SBUS',
      // 4 Corner RGB LED Strip Triplets beside M3 screw holes (G · 5V · D4/D2/D3/D1 — exact hardware photo)
      'fc:gnd_c4': 'G',
      'fc:5v_c4': '5V',
      'fc:led_d4': 'D4',
      'fc:gnd_c2': 'G',
      'fc:5v_c2': '5V',
      'fc:led_d2': 'D2',
      'fc:led_d3': 'D3',
      'fc:5v_c3': '5V',
      'fc:gnd_c3': 'G',
      'fc:led_d1': 'D1',
      'fc:5v_c1': '5V',
      'fc:gnd_c1': 'G',
    },
    padPositions: {
      // Top outer row (10 cols @ -1.26..+1.26 pitch 0.28): 5V G CAM CC R5 3V3 G 4V5 R2 T2
      'fc:5v_cam': { x: -1.26, y: 0.116, z: -1.86 },
      'fc:gnd_cam': { x: -0.98, y: 0.116, z: -1.86 },
      'fc:cam': { x: -0.7, y: 0.116, z: -1.86 },
      'fc:cc': { x: -0.42, y: 0.116, z: -1.86 },
      'fc:r5': { x: -0.14, y: 0.116, z: -1.86 },
      'fc:3v3': { x: 0.14, y: 0.116, z: -1.86 },
      'fc:gnd_u1': { x: 0.42, y: 0.116, z: -1.86 },
      'fc:5v_u1': { x: 0.7, y: 0.116, z: -1.86 },
      'fc:rx1': { x: 0.98, y: 0.116, z: -1.86 },
      'fc:tx1': { x: 1.26, y: 0.116, z: -1.86 },
      // Top inner row (10 cols @ -1.26..+1.26 pitch 0.28): R3 T3 G M5 M6 M7 M8 TEL S9 SBUS
      'fc:r3': { x: -1.26, y: 0.116, z: -1.38 },
      'fc:t3': { x: -0.98, y: 0.116, z: -1.38 },
      'fc:gnd_top': { x: -0.7, y: 0.116, z: -1.38 },
      'fc:m5': { x: -0.42, y: 0.116, z: -1.38 },
      'fc:m6': { x: -0.14, y: 0.116, z: -1.38 },
      'fc:m7': { x: 0.14, y: 0.116, z: -1.38 },
      'fc:m8': { x: 0.42, y: 0.116, z: -1.38 },
      'fc:tel_top': { x: 0.7, y: 0.116, z: -1.38 },
      'fc:s9': { x: 0.98, y: 0.116, z: -1.38 },
      'fc:sbus_top': { x: 1.26, y: 0.116, z: -1.38 },
      // Bottom inner row (11 cols @ -1.30..+1.30 pitch 0.26): SDA SCL 5V G LED 5V BAT G 5V BZ+ BZ-
      'fc:sda': { x: -1.3, y: 0.116, z: 0.84 },
      'fc:scl': { x: -1.04, y: 0.116, z: 0.84 },
      'fc:5v_bot1': { x: -0.78, y: 0.116, z: 0.84 },
      'fc:gnd_bot1': { x: -0.52, y: 0.116, z: 0.84 },
      'fc:led': { x: -0.26, y: 0.116, z: 0.84 },
      'fc:5v_bot2': { x: 0, y: 0.116, z: 0.84 },
      'fc:bat_bot': { x: 0.26, y: 0.116, z: 0.84 },
      'fc:gnd_bot2': { x: 0.52, y: 0.116, z: 0.84 },
      'fc:5v_bot3': { x: 0.78, y: 0.116, z: 0.84 },
      'fc:bz_pos': { x: 1.04, y: 0.116, z: 0.84 },
      'fc:bz_neg': { x: 1.3, y: 0.116, z: 0.84 },
      // Bottom outer row (10 cols @ -1.26..+1.26 pitch 0.28): 4V5 G T6 R6 9V G VTX T1 R1 SBUS
      'fc:5v_u2': { x: -1.26, y: 0.116, z: 1.34 },
      'fc:gnd_u2': { x: -0.98, y: 0.116, z: 1.34 },
      'fc:tx2': { x: -0.7, y: 0.116, z: 1.34 },
      'fc:rx2': { x: -0.42, y: 0.116, z: 1.34 },
      'fc:9v': { x: -0.14, y: 0.116, z: 1.34 },
      'fc:gnd_vtx': { x: 0.14, y: 0.116, z: 1.34 },
      'fc:vtx': { x: 0.42, y: 0.116, z: 1.34 },
      'fc:tx_vtx': { x: 0.7, y: 0.116, z: 1.34 },
      'fc:rx_vtx': { x: 0.98, y: 0.116, z: 1.34 },
      'fc:sbus_bot': { x: 1.26, y: 0.116, z: 1.34 },
      // Rear 8-pin ESC header (8 cols @ -0.98..+0.98 pitch 0.28): T C M4 M3 M2 M1 V G, 1:1 with BLS 55A ESC
      'fc:tel': { x: -0.98, y: 0.116, z: 1.92 },
      'fc:curr': { x: -0.7, y: 0.116, z: 1.92 },
      'fc:m4': { x: -0.42, y: 0.116, z: 1.92 },
      'fc:m3': { x: -0.14, y: 0.116, z: 1.92 },
      'fc:m2': { x: 0.14, y: 0.116, z: 1.92 },
      'fc:m1': { x: 0.42, y: 0.116, z: 1.92 },
      'fc:vbat': { x: 0.7, y: 0.116, z: 1.92 },
      'fc:gnd': { x: 0.98, y: 0.116, z: 1.92 },
      // 4 Corner RGB LED Strip Triplets beside M3 screw holes (exact outer arc of SpeedyBee F405 V4 photo)
      // Top-Left corner: G (left) · 5V (corner) · D4 (top)
      'fc:gnd_c4': { x: -2.14, y: 0.116, z: -1.65 },
      'fc:5v_c4': { x: -2.08, y: 0.116, z: -2.04 },
      'fc:led_d4': { x: -1.65, y: 0.116, z: -2.1 },
      // Top-Right corner: G (top) · 5V (corner) · D2 (right)
      'fc:gnd_c2': { x: 1.65, y: 0.116, z: -2.1 },
      'fc:5v_c2': { x: 2.08, y: 0.116, z: -2.04 },
      'fc:led_d2': { x: 2.14, y: 0.116, z: -1.65 },
      // Bottom-Left corner: D3 (left) · 5V (corner) · G (bottom)
      'fc:led_d3': { x: -2.14, y: 0.116, z: 1.65 },
      'fc:5v_c3': { x: -2.08, y: 0.116, z: 2.04 },
      'fc:gnd_c3': { x: -1.65, y: 0.116, z: 2.1 },
      // Bottom-Right corner: D1 (bottom) · 5V (corner) · G (right)
      'fc:led_d1': { x: 1.65, y: 0.116, z: 2.1 },
      'fc:5v_c1': { x: 2.08, y: 0.116, z: 2.04 },
      'fc:gnd_c1': { x: 2.14, y: 0.116, z: 1.65 },
    },
  },
  speedybee_f405_wing_app: {
    id: 'speedybee_f405_wing_app',
    name: 'SpeedyBee F405 WING APP',
    shortName: 'SB F405 Wing',
    mcu: 'STM32F405 · 3× BEC · BLE/Wi-Fi',
    firmware: 'INAV / ArduPilot (SPEEDYBEEF405WING)',
    pcbSilkscreen: 'F405-WING APP',
    pcbColorHex: '#181d23',
    accentColorHex: '#eab308',
    size: { x: 4.0, y: 0.24, z: 4.5 },
    elrsUartLabel: 'Lower-Left UART1 (T1·R1·4V5·GND)',
    gpsUartLabel: 'Top Edge UART3 (SCL·4V5·T3·R3·GND·SDA)',
    elrsUartNum: 1,
    gpsUartNum: 3,
    vtxUartNum: 2,
    description:
      '52×32mm vertical Wing FC + PDB. Top: 9V · SCL·4V5·T3·R3·GND·SDA; mid: CAM/VTX/S9 servo + TEL/CUR; lower-left ELRS: T1·R1·4V5·GND; bottom S1–S4 + BAT+/GND.',
    padLabels: {
      'fc:tel': 'TEL',
      'fc:curr': 'CUR',
      'fc:m1': 'S1',
      'fc:m2': 'S2',
      'fc:m3': 'S3',
      'fc:m4': 'S4',
      'fc:vbat': 'BAT+',
      'fc:gnd': 'GND',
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
      'fc:5v_cam': '5V',
      'fc:gnd_cam': 'G',
      'fc:cam': 'CAM',
      'fc:gnd_vtx': 'G',
      'fc:vtx': 'VTX',
      'fc:tx_vtx': 'T2',
      'fc:s9': 'S9',
    },
    padPositions: {
      // Top edge — exact SpeedyBee F405 WING APP front board order: 9V | SCL · 4V5 · T3 · R3 · GND · SDA
      'fc:9v': { x: -1.66, y: 0.126, z: -1.96 },
      'fc:scl': { x: -1.1, y: 0.126, z: -1.96 },
      'fc:5v_u2': { x: -0.54, y: 0.126, z: -1.96 },
      'fc:tx2': { x: 0.02, y: 0.126, z: -1.96 },
      'fc:rx2': { x: 0.58, y: 0.126, z: -1.96 },
      'fc:gnd_u2': { x: 1.14, y: 0.126, z: -1.96 },
      'fc:sda': { x: 1.68, y: 0.126, z: -1.96 },
      // Left edge analog camera + servo outputs
      'fc:5v_cam': { x: -1.72, y: 0.126, z: -0.78 },
      'fc:gnd_cam': { x: -1.72, y: 0.126, z: -0.34 },
      'fc:cam': { x: -1.72, y: 0.126, z: 0.1 },
      'fc:s9': { x: -1.72, y: 0.126, z: 0.56 },
      // Right edge analog VTX + SmartAudio + TEL/CUR
      'fc:gnd_vtx': { x: 1.72, y: 0.126, z: -0.82 },
      'fc:vtx': { x: 1.72, y: 0.126, z: -0.38 },
      'fc:tx_vtx': { x: 1.72, y: 0.126, z: 0.06 },
      'fc:tel': { x: 1.72, y: 0.126, z: 0.5 },
      'fc:curr': { x: 1.72, y: 0.126, z: 0.94 },
      // Lower-left ELRS / Crossfire pin header: T1 · R1 · 4V5 · GND
      'fc:tx1': { x: -1.06, y: 0.126, z: 1.18 },
      'fc:rx1': { x: -0.48, y: 0.126, z: 1.18 },
      'fc:5v_u1': { x: 0.1, y: 0.126, z: 1.18 },
      'fc:gnd_u1': { x: 0.68, y: 0.126, z: 1.18 },
      // Bottom PWM header (exact left-to-right S1 · S2 · S3 · S4) + PDB power pads (BAT+ · GND)
      'fc:m1': { x: -1.45, y: 0.126, z: 1.94 },
      'fc:m2': { x: -0.87, y: 0.126, z: 1.94 },
      'fc:m3': { x: -0.29, y: 0.126, z: 1.94 },
      'fc:m4': { x: 0.29, y: 0.126, z: 1.94 },
      'fc:vbat': { x: 0.87, y: 0.126, z: 1.94 },
      'fc:gnd': { x: 1.45, y: 0.126, z: 1.94 },
    },
  },
  tbs_lucid_h7_wing: {
    id: 'tbs_lucid_h7_wing',
    name: 'TBS Lucid H743 Wing',
    shortName: 'TBS H7 Wing',
    mcu: 'STM32H743 480MHz · Dual ICM42688',
    firmware: 'ArduPilot / INAV (TBS_LUCID_H7_WING)',
    pcbSilkscreen: 'TBS LUCID H743 WING',
    pcbColorHex: '#18181d',
    accentColorHex: '#dc2626',
    size: { x: 4.5, y: 0.24, z: 3.7 },
    elrsUartLabel: 'Right Edge UART6 (5V·GND·TX6·RX6)',
    gpsUartLabel: 'Top Edge UART2 (5V·GND·TX2·RX2·SDA·SCL)',
    elrsUartNum: 6,
    gpsUartNum: 2,
    vtxUartNum: 1,
    description:
      'STM32H743 wing/VTOL autopilot (3–12S). UART6 for ELRS, UART2 + I2C for GPS, left-edge Analog Cam/VTX/9V, S9 servo + TEL/CUR, and bottom M1–M4 + power.',
    padLabels: {
      'fc:tel': 'TEL',
      'fc:curr': 'CUR',
      'fc:m4': 'M4',
      'fc:m3': 'M3',
      'fc:m2': 'M2',
      'fc:m1': 'M1',
      'fc:vbat': 'VBAT',
      'fc:gnd': 'GND',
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
      'fc:5v_cam': '5V',
      'fc:gnd_cam': 'G',
      'fc:cam': 'CAM',
      'fc:gnd_vtx': 'G',
      'fc:vtx': 'VTX',
      'fc:tx_vtx': 'T1',
      'fc:s9': 'S9',
    },
    padPositions: {
      'fc:5v_u2': { x: -1.45, y: 0.126, z: -1.52 },
      'fc:gnd_u2': { x: -0.87, y: 0.126, z: -1.52 },
      'fc:tx2': { x: -0.29, y: 0.126, z: -1.52 },
      'fc:rx2': { x: 0.29, y: 0.126, z: -1.52 },
      'fc:sda': { x: 0.87, y: 0.126, z: -1.52 },
      'fc:scl': { x: 1.45, y: 0.126, z: -1.52 },
      'fc:5v_u1': { x: 1.95, y: 0.126, z: -0.92 },
      'fc:gnd_u1': { x: 1.95, y: 0.126, z: -0.31 },
      'fc:tx1': { x: 1.95, y: 0.126, z: 0.31 },
      'fc:rx1': { x: 1.95, y: 0.126, z: 0.92 },
      'fc:5v_cam': { x: -1.95, y: 0.126, z: -0.96 },
      'fc:gnd_cam': { x: -1.95, y: 0.126, z: -0.62 },
      'fc:cam': { x: -1.95, y: 0.126, z: -0.28 },
      'fc:9v': { x: -1.95, y: 0.126, z: 0.06 },
      'fc:gnd_vtx': { x: -1.95, y: 0.126, z: 0.4 },
      'fc:vtx': { x: -1.95, y: 0.126, z: 0.74 },
      'fc:tx_vtx': { x: -1.95, y: 0.126, z: 1.06 },
      'fc:tel': { x: -0.85, y: 0.126, z: 0.92 },
      'fc:curr': { x: -0.25, y: 0.126, z: 0.92 },
      'fc:s9': { x: 1.25, y: 0.126, z: 0.92 },
      'fc:m4': { x: -1.45, y: 0.126, z: 1.52 },
      'fc:m3': { x: -0.87, y: 0.126, z: 1.52 },
      'fc:m2': { x: -0.29, y: 0.126, z: 1.52 },
      'fc:m1': { x: 0.29, y: 0.126, z: 1.52 },
      'fc:vbat': { x: 0.87, y: 0.126, z: 1.52 },
      'fc:gnd': { x: 1.45, y: 0.126, z: 1.52 },
    },
  },
};

export const FC_BOARD_LIST: FcBoardProfile[] = Object.values(FC_BOARD_PROFILES);

/* Hardware — Real-world GPS + Compass module profiles */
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
   - TOP:    GPS (north of FC), FC (center-top), ELRS (east of FC)
   - MID:    SpeedyBee BLS 55A 4-in-1 ESC (S4·S3·S2·S1·VBAT·GND top; BAT- left / BAT+ right bottom)
             Left Motors: M4 FL & M3 RL | Right Motors: M2 FR & M1 RR
   - BOTTOM: 4S LiPo directly below ESC (LIPO- left, LIPO+ right) */
export const HARDWARE_CATALOG: ComponentDef[] = [
  {
    id: 'battery',
    name: '4S LiPo Battery (1500mAh 16.8V)',
    shortName: '4S LiPo',
    description:
      'Main 4S flight pack with XT60 leads (LIPO- left, LIPO+ right matching SpeedyBee BLS 55A ESC). Always verify continuity first.',
    spreadPos: { x: 0, y: 0.45, z: 6.7 },
    stackPos: { x: 0, y: 0.55, z: 6.2 },
    size: { x: 3.4, y: 0.9, z: 1.7 },
    pads: [
      {
        id: 'battery:neg',
        componentId: 'battery',
        label: 'LIPO-',
        role: 'BAT_NEG',
        maxVoltage: 25.2,
        localPos: { x: -0.6, y: 0.456, z: -0.78 },
        recommendedColor: 'black',
      },
      {
        id: 'battery:pos',
        componentId: 'battery',
        label: 'LIPO+',
        role: 'BAT_POS',
        maxVoltage: 25.2,
        localPos: { x: 0.6, y: 0.456, z: -0.78 },
        recommendedColor: 'red',
      },
    ],
  },
  {
    id: 'cap',
    name: '1000µF 35V Low-ESR Capacitor',
    shortName: '1000µF Cap',
    description:
      'Polarized Low-ESR electrolytic filter capacitor wired across ESC BAT+/BAT- to absorb 4S/6S active-braking EMF voltage spikes. White stripe = CAP- (GND); reversing polarity pops the capacitor!',
    spreadPos: { x: 2.55, y: 0.36, z: 5.15 },
    stackPos: { x: 2.05, y: 0.4, z: 3.15 },
    size: { x: 1.5, y: 0.72, z: 0.78 },
    pads: [
      {
        id: 'cap:neg',
        componentId: 'cap',
        label: 'CAP-',
        role: 'CAP_NEG',
        maxVoltage: 35.0,
        functionNote: 'Capacitor Negative (−) cathode marked by the white stripe — wire strictly to ESC BAT- / GND.',
        localPos: { x: -0.82, y: 0.08, z: -0.22 },
        recommendedColor: 'black',
      },
      {
        id: 'cap:pos',
        componentId: 'cap',
        label: 'CAP+',
        role: 'CAP_POS',
        maxVoltage: 35.0,
        functionNote: 'Capacitor Positive (+) anode lead — wire strictly to ESC BAT+ / VBAT (never reverse!).',
        localPos: { x: -0.82, y: 0.08, z: 0.22 },
        recommendedColor: 'red',
      },
    ],
  },
  {
    id: 'esc',
    name: 'SpeedyBee BLS 55A 4-in-1 ESC',
    shortName: '55A ESC',
    description:
      'Mid-bench 55A 4-in-1 ESC: BAT- (left) & BAT+ (right) on bottom, 2 Left motors (M4/M3), 2 Right motors (M2/M1), and top 8-pin harness T·C·S4·S3·S2·S1·+·-.',
    spreadPos: { x: 0, y: 0.22, z: 2.35 },
    stackPos: { x: 0, y: 0.3, z: 0 },
    size: { x: 4.2, y: 0.22, z: 4.1 },
    pads: [
      // Battery XT60 pads (south edge — exact SpeedyBee BLS 55A: BAT- left, BAT+ right, flush at y = 0.116)
      {
        id: 'esc:bat_neg',
        componentId: 'esc',
        label: 'BAT-',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: -0.58, y: 0.116, z: 1.76 },
        recommendedColor: 'black',
      },
      {
        id: 'esc:bat_pos',
        componentId: 'esc',
        label: 'BAT+',
        role: 'VBAT_IN',
        maxVoltage: 25.2,
        localPos: { x: 0.58, y: 0.116, z: 1.76 },
        recommendedColor: 'red',
      },
      // ESC-to-FC top 8-pin JST-SH header — aligned 1:1 (-0.98..+0.98) with SpeedyBee F405 V4!
      {
        id: 'esc:tel',
        componentId: 'esc',
        label: 'T',
        role: 'ESC_TELEM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'ESC Telemetry TX output (RPM, voltage, temp) — wire to FC T / TEL / R5.',
        localPos: { x: -0.98, y: 0.116, z: -1.8 },
        recommendedColor: 'blue',
      },
      {
        id: 'esc:curr',
        componentId: 'esc',
        label: 'C',
        role: 'CURRENT_SENS_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'ESC Analog Current Sensor output (0–3.3V) — wire to FC C (CURR) ADC pad.',
        localPos: { x: -0.7, y: 0.116, z: -1.8 },
        recommendedColor: 'white',
      },
      {
        id: 'esc:sig_m4',
        componentId: 'esc',
        label: 'S4',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 4,
        localPos: { x: -0.42, y: 0.116, z: -1.8 },
        recommendedColor: 'white',
      },
      {
        id: 'esc:sig_m3',
        componentId: 'esc',
        label: 'S3',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 3,
        localPos: { x: -0.14, y: 0.116, z: -1.8 },
        recommendedColor: 'blue',
      },
      {
        id: 'esc:sig_m2',
        componentId: 'esc',
        label: 'S2',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 2,
        localPos: { x: 0.14, y: 0.116, z: -1.8 },
        recommendedColor: 'green',
      },
      {
        id: 'esc:sig_m1',
        componentId: 'esc',
        label: 'S1',
        role: 'MOTOR_SIG_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 1,
        localPos: { x: 0.42, y: 0.116, z: -1.8 },
        recommendedColor: 'yellow',
      },
      {
        id: 'esc:vbat_out',
        componentId: 'esc',
        label: '+',
        role: 'VBAT_OUT',
        maxVoltage: 25.2,
        localPos: { x: 0.7, y: 0.116, z: -1.8 },
        recommendedColor: 'red',
      },
      {
        id: 'esc:gnd_out',
        componentId: 'esc',
        label: '-',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: 0.98, y: 0.116, z: -1.8 },
        recommendedColor: 'black',
      },
      // Motor 1 edge pads (Rear-Right edge: +x, +z, between center and bottom-right yellow grommet)
      {
        id: 'esc:m1_a',
        componentId: 'esc',
        label: 'M1A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 1,
        phase: 'A',
        localPos: { x: 1.94, y: 0.116, z: 0.26 },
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
        localPos: { x: 1.94, y: 0.116, z: 0.68 },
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
        localPos: { x: 1.94, y: 0.116, z: 1.1 },
        recommendedColor: 'orange',
      },
      // Motor 2 edge pads (Front-Right edge: +x, -z)
      {
        id: 'esc:m2_a',
        componentId: 'esc',
        label: 'M2A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 2,
        phase: 'A',
        localPos: { x: 1.94, y: 0.116, z: -1.1 },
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
        localPos: { x: 1.94, y: 0.116, z: -0.68 },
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
        localPos: { x: 1.94, y: 0.116, z: -0.26 },
        recommendedColor: 'orange',
      },
      // Motor 3 edge pads (Rear-Left edge: -x, +z)
      {
        id: 'esc:m3_a',
        componentId: 'esc',
        label: 'M3A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 3,
        phase: 'A',
        localPos: { x: -1.94, y: 0.116, z: 0.26 },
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
        localPos: { x: -1.94, y: 0.116, z: 0.68 },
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
        localPos: { x: -1.94, y: 0.116, z: 1.1 },
        recommendedColor: 'orange',
      },
      // Motor 4 edge pads (Front-Left edge: -x, -z)
      {
        id: 'esc:m4_a',
        componentId: 'esc',
        label: 'M4A',
        role: 'MOTOR_PHASE_ESC',
        maxVoltage: 25.2,
        motorIndex: 4,
        phase: 'A',
        localPos: { x: -1.94, y: 0.116, z: -1.1 },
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
        localPos: { x: -1.94, y: 0.116, z: -0.68 },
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
        localPos: { x: -1.94, y: 0.116, z: -0.26 },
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
    spreadPos: { x: 0, y: 0.22, z: -2.65 },
    stackPos: { x: 0, y: 1.45, z: 0 },
    size: { x: 4.6, y: 0.22, z: 4.5 },
    pads: [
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
        id: 'fc:vbat',
        componentId: 'fc',
        label: 'V',
        role: 'VBAT_IN',
        maxVoltage: 25.2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:vbat'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:gnd',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:gnd_u1',
        componentId: 'fc',
        label: 'G',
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
      {
        id: 'fc:5v_cam',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_cam'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:gnd_cam',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_cam'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:cam',
        componentId: 'fc',
        label: 'CAM',
        role: 'VIDEO_CAM_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:cam'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:gnd_vtx',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_vtx'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:vtx',
        componentId: 'fc',
        label: 'VTX',
        role: 'VIDEO_VTX_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:vtx'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:tx_vtx',
        componentId: 'fc',
        label: 'T1',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 3,
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:tx_vtx'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:s9',
        componentId: 'fc',
        label: 'S9',
        role: 'SERVO_PWM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Dedicated 50Hz PWM Servo output (Betaflight SERVO 1 / pan-drop actuator).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:s9'],
        recommendedColor: 'orange',
      },
      {
        id: 'fc:tel',
        componentId: 'fc',
        label: 'T',
        role: 'ESC_TELEM_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 5,
        functionNote: 'ESC Telemetry RX input (UART5 RX) — connect to 4-in-1 ESC T pad, NOT a servo.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:tel'],
        recommendedColor: 'blue',
      },
      {
        id: 'fc:curr',
        componentId: 'fc',
        label: 'C',
        role: 'CURRENT_SENS_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Current Sensor analog ADC input — connect to 4-in-1 ESC C pad, NOT a servo.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:curr'],
        recommendedColor: 'white',
      },
      {
        id: 'fc:cc',
        componentId: 'fc',
        label: 'CC',
        role: 'CAM_CTRL',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Analog Camera OSD joystick control pad (not a 50Hz PWM servo output).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:cc'],
        recommendedColor: 'white',
      },
      {
        id: 'fc:r5',
        componentId: 'fc',
        label: 'R5',
        role: 'ESC_TELEM_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 5,
        functionNote: 'UART5 RX pad (shared with ESC Telemetry T/TEL).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:r5'],
        recommendedColor: 'blue',
      },
      {
        id: 'fc:3v3',
        componentId: 'fc',
        label: '3V3',
        role: 'PWR_3V3_OUT',
        maxVoltage: 3.6,
        functionNote: '3.3V MCU logic rail (max 3.6V, 300mA). NEVER wire 5V/9V/VBAT here or power 5V servos!',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:3v3'],
        recommendedColor: 'orange',
      },
      {
        id: 'fc:r3',
        componentId: 'fc',
        label: 'R3',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 4,
        functionNote: 'Spare UART3 RX pad (5V logic) for secondary telemetry/peripheral.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:r3'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:t3',
        componentId: 'fc',
        label: 'T3',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 4,
        functionNote: 'Spare UART3 TX pad (5V logic) for SmartAudio or peripheral.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:t3'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:gnd_top',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Common FC Ground plane — safe GND return for Servo, Camera, ELRS, GPS, or VTX.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_top'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:m5',
        componentId: 'fc',
        label: 'M5',
        role: 'AUX_PWM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 5,
        functionNote: 'Auxiliary Motor 5 / remappable Betaflight PWM Servo timer output.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m5'],
        recommendedColor: 'orange',
      },
      {
        id: 'fc:m6',
        componentId: 'fc',
        label: 'M6',
        role: 'AUX_PWM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 6,
        functionNote: 'Auxiliary Motor 6 / remappable Betaflight PWM Servo timer output.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m6'],
        recommendedColor: 'orange',
      },
      {
        id: 'fc:m7',
        componentId: 'fc',
        label: 'M7',
        role: 'AUX_PWM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 7,
        functionNote: 'Auxiliary Motor 7 / remappable Betaflight PWM Servo timer output.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m7'],
        recommendedColor: 'orange',
      },
      {
        id: 'fc:m8',
        componentId: 'fc',
        label: 'M8',
        role: 'AUX_PWM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        motorIndex: 8,
        functionNote: 'Auxiliary Motor 8 / remappable Betaflight PWM Servo timer output.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:m8'],
        recommendedColor: 'orange',
      },
      {
        id: 'fc:tel_top',
        componentId: 'fc',
        label: 'TEL',
        role: 'ESC_TELEM_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 5,
        functionNote: 'ESC Telemetry solder pad (bridged to rear T & R5 / UART5 RX).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:tel_top'],
        recommendedColor: 'blue',
      },
      {
        id: 'fc:sbus_top',
        componentId: 'fc',
        label: 'SBUS',
        role: 'SBUS_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Inverted SBUS receiver input (FrSky / DJI O3 / Futaba). ELRS uses CRSF on R2/T2, not SBUS.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:sbus_top'],
        recommendedColor: 'yellow',
      },
      {
        id: 'fc:5v_bot1',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Regulated 5V BEC rail (up to 3A shared) — safe power for Servo, Camera, LEDs, ELRS, GPS.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_bot1'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:gnd_bot1',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Common FC Ground plane — safe GND return for any peripheral.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_bot1'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:led',
        componentId: 'fc',
        label: 'LED',
        role: 'LED_STRIP',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Programmable WS2812B RGB LED strip data output (800kHz — NOT a 50Hz PWM servo pad).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:led'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:5v_bot2',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Regulated 5V BEC rail — safe power for 9g Servo, Camera, ELRS, or GPS.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_bot2'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:bat_bot',
        componentId: 'fc',
        label: 'BAT',
        role: 'VBAT_OUT',
        maxVoltage: 25.2,
        functionNote: 'Direct 4S Battery Voltage (16.8V VBAT!). NEVER wire 5V Servo/Camera/ELRS/GPS here!',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:bat_bot'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:gnd_bot2',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Common FC Ground plane — safe GND return for any peripheral.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_bot2'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:5v_bot3',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Regulated 5V BEC rail — safe power for 9g Servo, Buzzer, Camera, or ELRS.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_bot3'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:bz_pos',
        componentId: 'fc',
        label: 'BZ+',
        role: 'BUZZER_POS',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Active 5V Piezo Buzzer positive (+) output (not a PWM servo pad).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:bz_pos'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:bz_neg',
        componentId: 'fc',
        label: 'BZ-',
        role: 'BUZZER_NEG',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Active Piezo Buzzer switched low-side negative (-) pin (not a PWM servo pad).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:bz_neg'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:rx_vtx',
        componentId: 'fc',
        label: 'R1',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 3,
        functionNote: 'UART1 RX pad (paired with T1; SmartAudio uses T1 TX, never R1 RX).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:rx_vtx'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:sbus_bot',
        componentId: 'fc',
        label: 'SBUS',
        role: 'SBUS_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'DJI Air Unit / inverted SBUS receiver input (bridged to top SBUS).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:sbus_bot'],
        recommendedColor: 'yellow',
      },
      // Four M3 corner LED-strip pad triplets (G · 5V · D1–D4) wrapping around each screw hole
      {
        id: 'fc:gnd_c4',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Front-Left M3 corner Ground pad (LED strip triplet G·5V·D4) — safe GND return.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_c4'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:5v_c4',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Front-Left M3 corner regulated 5V BEC pad (LED strip triplet G·5V·D4) — safe 5V power.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_c4'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:led_d4',
        componentId: 'fc',
        label: 'D4',
        role: 'LED_STRIP',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Front-Left Corner RGB LED Strip Data (WS2812B 800kHz — NOT a PWM servo pad!).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:led_d4'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:gnd_c2',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Front-Right M3 corner Ground pad (LED strip triplet G·5V·D2) — safe GND return.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_c2'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:5v_c2',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Front-Right M3 corner regulated 5V BEC pad (LED strip triplet G·5V·D2) — safe 5V power.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_c2'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:led_d2',
        componentId: 'fc',
        label: 'D2',
        role: 'LED_STRIP',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Front-Right Corner RGB LED Strip Data (WS2812B 800kHz — NOT a PWM servo pad!).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:led_d2'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:led_d3',
        componentId: 'fc',
        label: 'D3',
        role: 'LED_STRIP',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Rear-Left Corner RGB LED Strip Data (WS2812B 800kHz — NOT a PWM servo pad!).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:led_d3'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:5v_c3',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Rear-Left M3 corner regulated 5V BEC pad (LED strip triplet D3·5V·G) — safe 5V power.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_c3'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:gnd_c3',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Rear-Left M3 corner Ground pad (LED strip triplet D3·5V·G) — safe GND return.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_c3'],
        recommendedColor: 'black',
      },
      {
        id: 'fc:led_d1',
        componentId: 'fc',
        label: 'D1',
        role: 'LED_STRIP',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Rear-Right Corner RGB LED Strip Data (WS2812B 800kHz — NOT a PWM servo pad!).',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:led_d1'],
        recommendedColor: 'green',
      },
      {
        id: 'fc:5v_c1',
        componentId: 'fc',
        label: '5V',
        role: 'PWR_5V_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        functionNote: 'Rear-Right M3 corner regulated 5V BEC pad (LED strip triplet D1·5V·G) — safe 5V power.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:5v_c1'],
        recommendedColor: 'red',
      },
      {
        id: 'fc:gnd_c1',
        componentId: 'fc',
        label: 'G',
        role: 'GND',
        maxVoltage: 25.2,
        functionNote: 'Rear-Right M3 corner Ground pad (LED strip triplet D1·5V·G) — safe GND return.',
        localPos: FC_BOARD_PROFILES.speedybee_f405_v4.padPositions['fc:gnd_c1'],
        recommendedColor: 'black',
      },
    ],
  },
  {
    id: 'elrs',
    name: 'ELRS 2.4GHz Nano Receiver',
    shortName: 'ELRS RX',
    description:
      'ExpressLRS 2.4GHz telemetry receiver. Requires regulated 4V5/5V, GND, and crossed UART (TX↔RX). Never wire to 9V or VBAT.',
    spreadPos: { x: 4.95, y: 0.22, z: -2.05 },
    stackPos: { x: 3.35, y: 0.82, z: 2.05 },
    size: { x: 1.7, y: 0.22, z: 2.4 },
    pads: [
      {
        id: 'elrs:5v',
        componentId: 'elrs',
        label: '5V',
        role: 'PWR_5V_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.116, z: -0.82 },
        recommendedColor: 'red',
      },
      {
        id: 'elrs:gnd',
        componentId: 'elrs',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.116, z: -0.27 },
        recommendedColor: 'black',
      },
      {
        id: 'elrs:tx',
        componentId: 'elrs',
        label: 'TX',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.116, z: 0.27 },
        recommendedColor: 'green',
      },
      {
        id: 'elrs:rx',
        componentId: 'elrs',
        label: 'RX',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 1,
        localPos: { x: -0.62, y: 0.116, z: 0.82 },
        recommendedColor: 'yellow',
      },
    ],
  },
  {
    id: 'gps',
    name: 'HGLRC M100-5883 / Walksnail WS-M181 GPS',
    shortName: 'M10 GPS',
    description:
      'M10 GNSS + Compass pod directly north of FC (stacks onto rear elevated TPU mast). Pin order changes dynamically between HGLRC M100 and Walksnail WS-M181!',
    spreadPos: { x: 0, y: 0.22, z: -6.9 },
    stackPos: { x: -2.05, y: 2.15, z: 3.55 },
    size: { x: 3.2, y: 0.2, z: 2.1 },
    pads: [
      {
        id: 'gps:scl',
        componentId: 'gps',
        label: 'SCL',
        role: 'I2C_SCL',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: -1.3, y: 0.106, z: 0.82 },
        recommendedColor: 'white',
      },
      {
        id: 'gps:sda',
        componentId: 'gps',
        label: 'SDA',
        role: 'I2C_SDA',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: -0.78, y: 0.106, z: 0.82 },
        recommendedColor: 'blue',
      },
      {
        id: 'gps:rx',
        componentId: 'gps',
        label: 'RX',
        role: 'UART_RX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: { x: -0.26, y: 0.106, z: 0.82 },
        recommendedColor: 'yellow',
      },
      {
        id: 'gps:tx',
        componentId: 'gps',
        label: 'TX',
        role: 'UART_TX',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: { x: 0.26, y: 0.106, z: 0.82 },
        recommendedColor: 'green',
      },
      {
        id: 'gps:5v',
        componentId: 'gps',
        label: '5V',
        role: 'PWR_5V_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        uartIndex: 2,
        localPos: { x: 0.78, y: 0.106, z: 0.82 },
        recommendedColor: 'red',
      },
      {
        id: 'gps:gnd',
        componentId: 'gps',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        uartIndex: 2,
        localPos: { x: 1.3, y: 0.106, z: 0.82 },
        recommendedColor: 'black',
      },
    ],
  },
  {
    id: 'camera',
    name: 'Analog FPV Camera (1200TVL Micro)',
    shortName: 'FPV CAM',
    description:
      'Low-latency analog FPV camera. Power from regulated 5V & GND (never 9V/VBAT!) and route VID to FC CAM pad for Betaflight OSD.',
    spreadPos: { x: -4.95, y: 0.36, z: -4.85 },
    stackPos: { x: 0, y: 1.65, z: -3.45 },
    size: { x: 1.85, y: 0.68, z: 1.65 },
    pads: [
      {
        id: 'camera:5v',
        componentId: 'camera',
        label: '5V',
        role: 'PWR_5V_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: 0.68, y: 0.346, z: -0.45 },
        recommendedColor: 'red',
      },
      {
        id: 'camera:gnd',
        componentId: 'camera',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: 0.68, y: 0.346, z: 0 },
        recommendedColor: 'black',
      },
      {
        id: 'camera:vid',
        componentId: 'camera',
        label: 'VID',
        role: 'VIDEO_CAM_OUT',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: 0.68, y: 0.346, z: 0.45 },
        recommendedColor: 'yellow',
      },
    ],
  },
  {
    id: 'vtx',
    name: '5.8GHz Analog VTX Transmitter (TX800)',
    shortName: '5.8G VTX',
    description:
      '800mW 5.8GHz analog video transmitter with SmartAudio. Power from FC 9V BEC & GND, route VID to FC VTX, and SA to FC TX (T1).',
    spreadPos: { x: 4.95, y: 0.22, z: -5.25 },
    stackPos: { x: 0.75, y: 1.25, z: 3.35 },
    size: { x: 1.9, y: 0.22, z: 2.35 },
    pads: [
      {
        id: 'vtx:vcc',
        componentId: 'vtx',
        label: '9V',
        role: 'PWR_9V_IN',
        maxVoltage: 25.2,
        localPos: { x: -0.72, y: 0.116, z: -0.78 },
        recommendedColor: 'red',
      },
      {
        id: 'vtx:gnd',
        componentId: 'vtx',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: -0.72, y: 0.116, z: -0.26 },
        recommendedColor: 'black',
      },
      {
        id: 'vtx:vid',
        componentId: 'vtx',
        label: 'VID',
        role: 'VIDEO_VTX_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: -0.72, y: 0.116, z: 0.26 },
        recommendedColor: 'yellow',
      },
      {
        id: 'vtx:sa',
        componentId: 'vtx',
        label: 'SA',
        role: 'VTX_CONTROL',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: -0.72, y: 0.116, z: 0.78 },
        recommendedColor: 'green',
      },
    ],
  },
  {
    id: 'servo',
    name: 'MG90S 9g PWM Micro Servo',
    shortName: '9g SERVO',
    description:
      'Metal-gear 9g PWM servo for camera pan or payload drop. Wire 5V & GND to FC BEC and PWM signal to FC S9 output (never 9V or VBAT!).',
    spreadPos: { x: -4.95, y: 0.36, z: -1.85 },
    stackPos: { x: -3.2, y: 0.72, z: -2.05 },
    size: { x: 1.9, y: 0.64, z: 1.45 },
    pads: [
      {
        id: 'servo:gnd',
        componentId: 'servo',
        label: 'GND',
        role: 'GND',
        maxVoltage: 25.2,
        localPos: { x: 0.68, y: 0.326, z: -0.4 },
        recommendedColor: 'black',
      },
      {
        id: 'servo:5v',
        componentId: 'servo',
        label: '5V',
        role: 'PWR_5V_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: 0.68, y: 0.326, z: 0 },
        recommendedColor: 'red',
      },
      {
        id: 'servo:pwm',
        componentId: 'servo',
        label: 'PWM',
        role: 'SERVO_PWM_IN',
        maxVoltage: LOGIC_MAX_VOLTS,
        localPos: { x: 0.68, y: 0.326, z: 0.4 },
        recommendedColor: 'orange',
      },
    ],
  },
  // 4× Brushless 2306 Motors flanking Mid ESC: 2 Left (M4 FL, M3 RL) & 2 Right (M2 FR, M1 RR)
  createMotorComponent('motor1', 1, 'Motor 1 (Rear-Right CW)', 'M1 RR', { x: 5.05, y: 0.65, z: 3.75 }, { x: 4.4, y: 0.72, z: 4.4 }, -1),
  createMotorComponent('motor2', 2, 'Motor 2 (Front-Right CCW)', 'M2 FR', { x: 5.05, y: 0.65, z: 1.0 }, { x: 4.4, y: 0.72, z: -4.4 }, -1),
  createMotorComponent('motor3', 3, 'Motor 3 (Rear-Left CCW)', 'M3 RL', { x: -5.05, y: 0.65, z: 3.75 }, { x: -4.4, y: 0.72, z: 4.4 }, 1),
  createMotorComponent('motor4', 4, 'Motor 4 (Front-Left CW)', 'M4 FL', { x: -5.05, y: 0.65, z: 1.0 }, { x: -4.4, y: 0.72, z: -4.4 }, 1),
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
        localPos: { x: leadSideX * 0.92, y: -0.52, z: -0.36 },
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
        localPos: { x: leadSideX * 0.92, y: -0.52, z: 0 },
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
        localPos: { x: leadSideX * 0.92, y: -0.52, z: 0.36 },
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

  if (pad.componentId === 'gps') {
    const gpsProfile =
      GPS_MODULE_PROFILES[hardware.gpsModuleId] ?? GPS_MODULE_PROFILES.hglrc_m100;
    const idx = gpsProfile.pinOrder.indexOf(padId as GpsModuleProfile['pinOrder'][number]);
    if (idx >= 0) {
      const xSlots = [-1.3, -0.78, -0.26, 0.26, 0.78, 1.3];
      return { x: xSlots[idx], y: 0.106, z: 0.82 };
    }
  }

  if (pad.componentId === 'fc') {
    const fcProfile = FC_BOARD_PROFILES[hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
    if (padId in fcProfile.padPositions) {
      return fcProfile.padPositions[padId];
    }
  }

  return pad.localPos;
}

export function isPadPresentOnActiveBoard(
  padId: string,
  hardware: HardwareSelection = DEFAULT_HARDWARE_SELECTION,
): boolean {
  const pad = PAD_BY_ID[padId];
  if (!pad) return false;
  if (pad.componentId !== 'fc') return true;
  const fcProfile = FC_BOARD_PROFILES[hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
  return padId in fcProfile.padPositions;
}

export function getPadFunctionNote(
  padId: string,
  hardware: HardwareSelection = DEFAULT_HARDWARE_SELECTION,
): string {
  const pad = PAD_BY_ID[padId];
  if (!pad) return 'Unknown solder pad.';
  if (pad.functionNote) return pad.functionNote;
  const lbl = getEffectivePadLabel(padId, hardware);
  switch (pad.role) {
    case 'BAT_POS':
      return 'Main 4S LiPo positive (+16.8V) — wire strictly to ESC BAT+.';
    case 'BAT_NEG':
      return 'Main 4S LiPo negative (GND) — wire strictly to ESC BAT-.';
    case 'VBAT_IN':
    case 'VBAT_OUT':
      return `Direct Battery Voltage (${lbl}, 16.8V 4S) — NEVER wire 5V peripherals here!`;
    case 'GND':
      return 'Common Ground plane — safe negative return for power & signal reference.';
    case 'PWR_5V_OUT':
    case 'PWR_5V_IN':
      return `Regulated 5V/4V5 BEC rail (${lbl}) — safe for ELRS, GPS, Camera, and 9g Servo.`;
    case 'PWR_9V_OUT':
    case 'PWR_9V_IN':
      return 'Filtered 9V BEC rail — designed for 5.8GHz VTX / DJI Air Unit (never 5V parts!).';
    case 'UART_TX':
      return `UART Transmit (${lbl}) — cross to peripheral RX (or single-wire VTX SmartAudio).`;
    case 'UART_RX':
      return `UART Receive (${lbl}) — cross to peripheral TX (never SmartAudio).`;
    case 'I2C_SDA':
      return 'I2C Compass Data (SDA) — wire straight-through SDA → SDA.';
    case 'I2C_SCL':
      return 'I2C Compass Clock (SCL) — wire straight-through SCL → SCL.';
    case 'MOTOR_SIG_OUT':
    case 'MOTOR_SIG_IN':
      return `DShot motor signal channel (${lbl}) — match 1-to-1 between FC M1–M4 and ESC S1–S4.`;
    case 'MOTOR_PHASE_ESC':
    case 'MOTOR_PHASE_MOTOR':
      return `3-Phase brushless drive lead (${lbl}) — keep all 3 leads within matching motor bank.`;
    case 'VIDEO_CAM_IN':
    case 'VIDEO_CAM_OUT':
      return 'Analog composite camera video IN (Camera VID → FC CAM OSD chip).';
    case 'VIDEO_VTX_OUT':
    case 'VIDEO_VTX_IN':
      return 'Analog composite OSD video OUT (FC VTX → 5.8GHz VTX VID).';
    case 'VTX_CONTROL':
      return 'SmartAudio / Tramp single-wire VTX control (wire to FC UART TX pad, e.g. T1).';
    case 'SERVO_PWM_OUT':
    case 'SERVO_PWM_IN':
      return '50Hz PWM Servo signal (wire Servo PWM to FC S9 or remapped M5–M8).';
    default:
      return `${pad.role} (max ${pad.maxVoltage}V).`;
  }
}

export function getRecommendedWireGauge(padId: string): WireGauge {
  const pad = PAD_BY_ID[padId];
  if (!pad) return 28;
  if (
    pad.role === 'BAT_POS' ||
    pad.role === 'BAT_NEG' ||
    pad.role === 'CAP_POS' ||
    pad.role === 'CAP_NEG' ||
    pad.id === 'esc:bat_pos' ||
    pad.id === 'esc:bat_neg'
  ) {
    return 12;
  }
  if (pad.role === 'MOTOR_PHASE_ESC' || pad.role === 'MOTOR_PHASE_MOTOR') {
    return 18;
  }
  return 28;
}

/* Sim — Internal PCB copper traces (shared ground plane, 5V BEC rail, VBAT, TEL & SBUS) */
export const INTERNAL_BOARD_BRIDGES: ReadonlyArray<[string, string]> = [
  ['esc:bat_pos', 'esc:vbat_out'],
  ['esc:bat_neg', 'esc:gnd_out'],
  // Shared FC Ground copper plane (all G/GND pads across top, bottom, corners, UARTs, CAM, VTX, ESC header)
  ['fc:gnd', 'fc:gnd_u1'],
  ['fc:gnd', 'fc:gnd_u2'],
  ['fc:gnd', 'fc:gnd_cam'],
  ['fc:gnd', 'fc:gnd_vtx'],
  ['fc:gnd', 'fc:gnd_top'],
  ['fc:gnd', 'fc:gnd_bot1'],
  ['fc:gnd', 'fc:gnd_bot2'],
  ['fc:gnd', 'fc:gnd_c1'],
  ['fc:gnd', 'fc:gnd_c2'],
  ['fc:gnd', 'fc:gnd_c3'],
  ['fc:gnd', 'fc:gnd_c4'],
  // Shared FC regulated 5V / 4V5 BEC rail (any 5V/4V5 pad safely powers ELRS, GPS, Camera, Servo, LEDs)
  ['fc:5v_u1', 'fc:5v_u2'],
  ['fc:5v_u1', 'fc:5v_cam'],
  ['fc:5v_u1', 'fc:5v_bot1'],
  ['fc:5v_u1', 'fc:5v_bot2'],
  ['fc:5v_u1', 'fc:5v_bot3'],
  ['fc:5v_u1', 'fc:5v_c1'],
  ['fc:5v_u1', 'fc:5v_c2'],
  ['fc:5v_u1', 'fc:5v_c3'],
  ['fc:5v_u1', 'fc:5v_c4'],
  // Shared FC VBAT bus (rear V pad & bottom-inner BAT pad)
  ['fc:vbat', 'fc:bat_bot'],
  // Shared FC ESC Telemetry / UART5 RX trace (rear T, top-inner TEL, top-outer R5)
  ['fc:tel', 'fc:tel_top'],
  ['fc:tel', 'fc:r5'],
  // Shared FC inverted SBUS input
  ['fc:sbus_top', 'fc:sbus_bot'],
];
