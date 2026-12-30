import {
  DEFAULT_HARDWARE_SELECTION,
  getEffectivePadLabel,
  PAD_BY_ID,
} from '../sim/hardwareCatalog';
import type { HardwareSelection, SimulationReport, Wire } from '../sim/types';

/* Game — Guided next-wire hint calculator
   Dynamically prints the currently selected FC & GPS silkscreen pad labels
   (e.g. T2/R2/4V5 on SpeedyBee F405 V4, TX1/RX1 on F405 WING APP, TX6/RX6 on TBS Lucid H7). */

export interface WireHint {
  padIds: string[];
  message: string;
}

interface TargetPair {
  a: string;
  b: string;
  reason: string;
  levelIds: string[];
}

const ALL_POWER_LVLS = ['lvl-1-power', 'lvl-6-master', 'lvl-11-pro-rig', 'sandbox'];
const ALL_MOTOR_LVLS = ['lvl-2-motors', 'lvl-6-master', 'lvl-11-pro-rig', 'sandbox'];
const ALL_ELRS_LVLS = [
  'lvl-3-elrs',
  'lvl-tx-bind',
  'lvl-5-rescue',
  'lvl-tx-control',
  'lvl-9-long-range',
  'lvl-6-master',
  'lvl-11-pro-rig',
  'lvl-12-cert',
  'sandbox',
];
const ALL_GPS_LVLS = ['lvl-4-gps', 'lvl-5-rescue', 'lvl-9-long-range', 'lvl-6-master', 'lvl-11-pro-rig', 'lvl-12-cert', 'sandbox'];
const ALL_FPV_LVLS = ['lvl-5-fpv', 'lvl-8-fpv-rescue', 'lvl-tx-control', 'lvl-9-long-range', 'lvl-11-pro-rig', 'lvl-12-cert', 'sandbox'];
const ALL_SERVO_LVLS = ['lvl-6-servo', 'lvl-8-fpv-rescue', 'lvl-tx-control', 'lvl-9-long-range', 'lvl-11-pro-rig', 'lvl-12-cert', 'sandbox'];

const ORDERED_GUIDE_PAIRS: TargetPair[] = [
  { a: 'battery:pos', b: 'esc:bat_pos', reason: 'Solder LIPO+ (Red) to ESC BAT+', levelIds: ALL_POWER_LVLS },
  { a: 'battery:neg', b: 'esc:bat_neg', reason: 'Solder LIPO- (Black) to ESC BAT-', levelIds: ALL_POWER_LVLS },
  { a: 'esc:vbat_out', b: 'fc:vbat', reason: 'Route ESC + (Red) to FC V power pad', levelIds: ALL_POWER_LVLS },
  { a: 'esc:gnd_out', b: 'fc:gnd', reason: 'Route ESC - (Black) to FC G ground pad', levelIds: ALL_POWER_LVLS },
  // ESC -> FC motor signals
  { a: 'esc:sig_m1', b: 'fc:m1', reason: 'Connect ESC S1 to FC motor output 1', levelIds: ALL_MOTOR_LVLS },
  { a: 'esc:sig_m2', b: 'fc:m2', reason: 'Connect ESC S2 to FC motor output 2', levelIds: ALL_MOTOR_LVLS },
  { a: 'esc:sig_m3', b: 'fc:m3', reason: 'Connect ESC S3 to FC motor output 3', levelIds: ALL_MOTOR_LVLS },
  { a: 'esc:sig_m4', b: 'fc:m4', reason: 'Connect ESC S4 to FC motor output 4', levelIds: ALL_MOTOR_LVLS },
  // Motors 1..4 3-phase
  { a: 'motor1:a', b: 'esc:m1_a', reason: 'Wire Motor 1 Phase A to ESC M1A', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor1:b', b: 'esc:m1_b', reason: 'Wire Motor 1 Phase B to ESC M1B', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor1:c', b: 'esc:m1_c', reason: 'Wire Motor 1 Phase C to ESC M1C', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor2:a', b: 'esc:m2_a', reason: 'Wire Motor 2 Phase A to ESC M2A', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor2:b', b: 'esc:m2_b', reason: 'Wire Motor 2 Phase B to ESC M2B', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor2:c', b: 'esc:m2_c', reason: 'Wire Motor 2 Phase C to ESC M2C', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor3:a', b: 'esc:m3_a', reason: 'Wire Motor 3 Phase A to ESC M3A', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor3:b', b: 'esc:m3_b', reason: 'Wire Motor 3 Phase B to ESC M3B', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor3:c', b: 'esc:m3_c', reason: 'Wire Motor 3 Phase C to ESC M3C', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor4:a', b: 'esc:m4_a', reason: 'Wire Motor 4 Phase A to ESC M4A', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor4:b', b: 'esc:m4_b', reason: 'Wire Motor 4 Phase B to ESC M4B', levelIds: ALL_MOTOR_LVLS },
  { a: 'motor4:c', b: 'esc:m4_c', reason: 'Wire Motor 4 Phase C to ESC M4C', levelIds: ALL_MOTOR_LVLS },
  // ELRS RX
  { a: 'fc:5v_u1', b: 'elrs:5v', reason: 'Power ELRS 5V from FC 4V5/5V rail (never 9V or VBAT!)', levelIds: ALL_ELRS_LVLS },
  { a: 'fc:gnd_u1', b: 'elrs:gnd', reason: 'Connect FC GND to ELRS GND', levelIds: ALL_ELRS_LVLS },
  { a: 'fc:tx1', b: 'elrs:rx', reason: 'Cross UART: FC TX → ELRS RX', levelIds: ALL_ELRS_LVLS },
  { a: 'fc:rx1', b: 'elrs:tx', reason: 'Cross UART: FC RX → ELRS TX', levelIds: ALL_ELRS_LVLS },
  // GPS + I2C Compass
  { a: 'fc:5v_u2', b: 'gps:5v', reason: 'Power M10 GPS 5V from FC 4V5/5V pad (never 9V!)', levelIds: ALL_GPS_LVLS },
  { a: 'fc:gnd_u2', b: 'gps:gnd', reason: 'Connect FC GND to GPS GND', levelIds: ALL_GPS_LVLS },
  { a: 'fc:tx2', b: 'gps:rx', reason: 'Cross GPS UART: FC TX → GPS RX', levelIds: ALL_GPS_LVLS },
  { a: 'fc:rx2', b: 'gps:tx', reason: 'Cross GPS UART: FC RX → GPS TX', levelIds: ALL_GPS_LVLS },
  { a: 'fc:sda', b: 'gps:sda', reason: 'Wire I2C straight-through: FC SDA → GPS SDA', levelIds: ALL_GPS_LVLS },
  { a: 'fc:scl', b: 'gps:scl', reason: 'Wire I2C straight-through: FC SCL → GPS SCL', levelIds: ALL_GPS_LVLS },
  // Analog FPV Camera + 5.8GHz VTX + SmartAudio
  { a: 'fc:5v_cam', b: 'camera:5v', reason: 'Power Analog Camera from regulated 5V pad (never 9V!)', levelIds: ALL_FPV_LVLS },
  { a: 'fc:gnd_cam', b: 'camera:gnd', reason: 'Connect FC G to Camera GND', levelIds: ALL_FPV_LVLS },
  { a: 'fc:cam', b: 'camera:vid', reason: 'Route Analog Camera VID (Yellow) to FC CAM OSD input', levelIds: ALL_FPV_LVLS },
  { a: 'fc:9v', b: 'vtx:vcc', reason: 'Power 5.8G VTX from filtered FC 9V BEC pad', levelIds: ALL_FPV_LVLS },
  { a: 'fc:gnd_vtx', b: 'vtx:gnd', reason: 'Connect FC G to VTX GND', levelIds: ALL_FPV_LVLS },
  { a: 'fc:vtx', b: 'vtx:vid', reason: 'Route FC VTX OSD output (Yellow) to VTX VID input', levelIds: ALL_FPV_LVLS },
  { a: 'fc:tx_vtx', b: 'vtx:sa', reason: 'Wire VTX SmartAudio SA (Green) to FC TX pad (T1)', levelIds: ALL_FPV_LVLS },
  // 9g PWM Micro Servo
  { a: 'fc:5v_cam', b: 'servo:5v', reason: 'Power 9g Servo from any FC 5V/4V5 pad (never 9V/VBAT!)', levelIds: ALL_SERVO_LVLS },
  { a: 'fc:gnd_cam', b: 'servo:gnd', reason: 'Connect any FC G pad to Servo GND', levelIds: ALL_SERVO_LVLS },
  { a: 'fc:s9', b: 'servo:pwm', reason: 'Connect Servo PWM lead (Orange) to FC S9 (or M5–M8)', levelIds: ALL_SERVO_LVLS },
];

function hasWire(wires: Wire[], a: string, b: string): boolean {
  return wires.some(
    (w) => (w.fromPadId === a && w.toPadId === b) || (w.fromPadId === b && w.toPadId === a),
  );
}

export function getNextWireHint(
  levelId: string,
  wires: Wire[],
  report: SimulationReport,
  continuityChecked: boolean,
  hardware: HardwareSelection = DEFAULT_HARDWARE_SELECTION,
): WireHint {
  if (report.faults.length > 0) {
    const first = report.faults[0];
    return {
      padIds: first.affectedPadIds,
      message: `Fix fault first: ${first.title}. Switch to Cut mode to strip flashing red wires. ${first.fixHint}`,
    };
  }

  for (const pair of ORDERED_GUIDE_PAIRS) {
    if (!pair.levelIds.includes(levelId)) continue;
    if (!hasWire(wires, pair.a, pair.b)) {
      const pa = PAD_BY_ID[pair.a];
      const pb = PAD_BY_ID[pair.b];
      const la = getEffectivePadLabel(pair.a, hardware);
      const lb = getEffectivePadLabel(pair.b, hardware);
      return {
        padIds: [pair.a, pair.b],
        message: `${pair.reason} (${pa?.componentId.toUpperCase()} ${la} ↔ ${pb?.componentId.toUpperCase()} ${lb}). Tip: tap bench mat between pads to route neat bends!`,
      };
    }
  }

  if (!continuityChecked) {
    return {
      padIds: [],
      message: 'All wires look clean! Tap Continuity (Multimeter) before powering on for a 3-star safety rating.',
    };
  }

  if (levelId === 'lvl-tx-bind') {
    return {
      padIds: [],
      message: 'Power ON, tap BIND TX ↔ RX in the Radio Transmitter panel, toggle ARM, and slide Throttle >15%!',
    };
  }

  if (levelId === 'lvl-tx-control') {
    return {
      padIds: [],
      message: 'Power ON, tap BIND TX ↔ RX, cycle VTX SmartAudio Power, and slide the AUX2 Servo knob!',
    };
  }

  return {
    padIds: [],
    message: 'Continuity verified! Keep Smoke Stopper ON and tap POWER ON to hear the BLHeli motor startup beeps.',
  };
}
