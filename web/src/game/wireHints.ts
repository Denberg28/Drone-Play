import { PAD_BY_ID } from '../sim/hardwareCatalog';
import type { SimulationReport, Wire } from '../sim/types';

/* Game — Guided next-wire hint calculator
   Checks the active level's wiring progress and suggests the next pad pair
   (or faulty wire to cut) when the learner taps Hint. */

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

const ORDERED_GUIDE_PAIRS: TargetPair[] = [
  { a: 'battery:pos', b: 'esc:bat_pos', reason: 'Solder LIPO+ (Red) to ESC BAT+', levelIds: ['lvl-1-power', 'lvl-6-master', 'sandbox'] },
  { a: 'battery:neg', b: 'esc:bat_neg', reason: 'Solder LIPO- (Black) to ESC BAT-', levelIds: ['lvl-1-power', 'lvl-6-master', 'sandbox'] },
  { a: 'esc:vbat_out', b: 'fc:vbat', reason: 'Route ESC VBAT (Red) to FC VBAT', levelIds: ['lvl-1-power', 'lvl-6-master', 'sandbox'] },
  { a: 'esc:gnd_out', b: 'fc:gnd', reason: 'Route ESC GND (Black) to FC GND', levelIds: ['lvl-1-power', 'lvl-6-master', 'sandbox'] },
  // ESC -> FC motor signals
  { a: 'esc:sig_m1', b: 'fc:m1', reason: 'Connect ESC signal S1 to FC M1', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'esc:sig_m2', b: 'fc:m2', reason: 'Connect ESC signal S2 to FC M2', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'esc:sig_m3', b: 'fc:m3', reason: 'Connect ESC signal S3 to FC M3', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'esc:sig_m4', b: 'fc:m4', reason: 'Connect ESC signal S4 to FC M4', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  // Motors 1..4 3-phase
  { a: 'motor1:a', b: 'esc:m1_a', reason: 'Wire Motor 1 Phase A to ESC M1A', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor1:b', b: 'esc:m1_b', reason: 'Wire Motor 1 Phase B to ESC M1B', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor1:c', b: 'esc:m1_c', reason: 'Wire Motor 1 Phase C to ESC M1C', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor2:a', b: 'esc:m2_a', reason: 'Wire Motor 2 Phase A to ESC M2A', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor2:b', b: 'esc:m2_b', reason: 'Wire Motor 2 Phase B to ESC M2B', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor2:c', b: 'esc:m2_c', reason: 'Wire Motor 2 Phase C to ESC M2C', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor3:a', b: 'esc:m3_a', reason: 'Wire Motor 3 Phase A to ESC M3A', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor3:b', b: 'esc:m3_b', reason: 'Wire Motor 3 Phase B to ESC M3B', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor3:c', b: 'esc:m3_c', reason: 'Wire Motor 3 Phase C to ESC M3C', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor4:a', b: 'esc:m4_a', reason: 'Wire Motor 4 Phase A to ESC M4A', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor4:b', b: 'esc:m4_b', reason: 'Wire Motor 4 Phase B to ESC M4B', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  { a: 'motor4:c', b: 'esc:m4_c', reason: 'Wire Motor 4 Phase C to ESC M4C', levelIds: ['lvl-2-motors', 'lvl-6-master', 'sandbox'] },
  // ELRS UART1
  { a: 'fc:5v_u1', b: 'elrs:5v', reason: 'Power ELRS 5V from FC UART1 5V (never VBAT!)', levelIds: ['lvl-3-elrs', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:gnd_u1', b: 'elrs:gnd', reason: 'Connect FC UART1 GND to ELRS GND', levelIds: ['lvl-3-elrs', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:tx1', b: 'elrs:rx', reason: 'Cross UART1: FC TX1 → ELRS RX', levelIds: ['lvl-3-elrs', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:rx1', b: 'elrs:tx', reason: 'Cross UART1: FC RX1 → ELRS TX', levelIds: ['lvl-3-elrs', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  // GPS UART2 + I2C
  { a: 'fc:5v_u2', b: 'gps:5v', reason: 'Power M10 GPS 5V from FC UART2 5V', levelIds: ['lvl-4-gps', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:gnd_u2', b: 'gps:gnd', reason: 'Connect FC UART2 GND to GPS GND', levelIds: ['lvl-4-gps', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:tx2', b: 'gps:rx', reason: 'Cross UART2: FC TX2 → GPS RX', levelIds: ['lvl-4-gps', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:rx2', b: 'gps:tx', reason: 'Cross UART2: FC RX2 → GPS TX', levelIds: ['lvl-4-gps', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:sda', b: 'gps:sda', reason: 'Wire I2C straight-through: FC SDA → GPS SDA', levelIds: ['lvl-4-gps', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
  { a: 'fc:scl', b: 'gps:scl', reason: 'Wire I2C straight-through: FC SCL → GPS SCL', levelIds: ['lvl-4-gps', 'lvl-5-rescue', 'lvl-6-master', 'sandbox'] },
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
      return {
        padIds: [pair.a, pair.b],
        message: `${pair.reason} (${pa?.componentId.toUpperCase()} ${pa?.label} ↔ ${pb?.componentId.toUpperCase()} ${pb?.label})`,
      };
    }
  }

  if (!continuityChecked) {
    return {
      padIds: [],
      message: 'All wires look clean! Tap Continuity (Multimeter) before powering on for a 3-star safety rating.',
    };
  }

  return {
    padIds: [],
    message: 'Continuity verified! Keep Smoke Stopper ON and tap POWER ON to test the build.',
  };
}
