import type { ComponentId, PackCells, SimulationReport, Wire } from '../sim/types';

/* Game — Exercise definitions, difficulty tiers, blind certification exams, star scoring, and 18-item Bench Shop catalog
   Edit coin rewards, difficulty tier order, or pre-placed fault wires here.
   Every objective evaluates directly against SimulationReport so UI checklists
   and real-world electrical pass criteria stay strictly in sync. */

export type LevelDifficulty =
  | 'beginner'
  | 'intermediate'
  | 'advanced'
  | 'expert'
  | 'exam'
  | 'reference'
  | 'sandbox';

export const DIFFICULTY_META: Record<
  LevelDifficulty,
  { label: string; badgeClass: string; order: number }
> = {
  beginner: { label: 'Beginner', badgeClass: 'tier-beginner', order: 1 },
  intermediate: { label: 'Intermediate', badgeClass: 'tier-intermediate', order: 2 },
  advanced: { label: 'Advanced', badgeClass: 'tier-advanced', order: 3 },
  expert: { label: 'Expert', badgeClass: 'tier-expert', order: 4 },
  exam: { label: 'Exam', badgeClass: 'tier-exam', order: 5 },
  reference: { label: 'Reference', badgeClass: 'tier-reference', order: 6 },
  sandbox: { label: 'Sandbox', badgeClass: 'tier-sandbox', order: 7 },
};

export interface ObjectiveCheck {
  id: string;
  label: string;
  done: boolean;
}

export interface LevelSessionTelemetry {
  continuityChecked: boolean;
  hadMagicSmoke: boolean;
  smokeStopperProtected: boolean;
  txThrottleTested?: boolean;
  txVtxChanged?: boolean;
  txServoMoved?: boolean;
}

export interface LevelEvaluation {
  objectives: ObjectiveCheck[];
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  coinsEarned: number;
  summary: string;
}

export interface LevelDef {
  id: string;
  number: number;
  difficulty: LevelDifficulty;
  title: string;
  subtitle: string;
  skillFocus: string;
  briefing: string;
  realWorldTip: string;
  coinReward: number;
  isSandbox?: boolean;
  isReference?: boolean;
  isExam?: boolean;
  blindExam?: boolean;
  defaultPackCells?: PackCells;
  initialBetaflightUnconfigured?: boolean;
  examPassScore?: number;
  visibleComponents: ComponentId[];
  starterWires: Wire[];
  evaluate: (report: SimulationReport, telemetry: LevelSessionTelemetry) => LevelEvaluation;
}

export interface ReferencePinoutRow {
  subsystem: string;
  fromPadId: string;
  toPadId: string;
  wireColor: string;
  note: string;
}

export type ShopCategory = 'mat' | 'motors' | 'stack' | 'grommets';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  description: string;
  cost: number;
  value: string;
}

export const SHOP_CATEGORY_LABELS: Record<ShopCategory, string> = {
  mat: 'Workbench Mats',
  motors: 'Brushless Motor Bells',
  stack: 'M3 Stack Standoffs',
  grommets: 'Silicone Stack Grommets',
};

export const SHOP_ITEMS: ShopItem[] = [
  // Workbench Mats (5)
  {
    id: 'mat_slate',
    category: 'mat',
    name: 'Blueprint White Sheet',
    description: 'Clean flat white-and-navy drafting grid for maximum PCB and wire contrast.',
    cost: 0,
    value: '#eef3f9',
  },
  {
    id: 'mat_blue',
    category: 'mat',
    name: 'Bench Tek Blue Mat',
    description: 'Classic high-contrast electronics blue ESD mat.',
    cost: 120,
    value: '#d4e2f0',
  },
  {
    id: 'mat_carbon',
    category: 'mat',
    name: 'ESD Dark Charcoal Mat',
    description: 'Low-glare matte charcoal bench mat for night soldering sessions.',
    cost: 140,
    value: '#1c242e',
  },
  {
    id: 'mat_green',
    category: 'mat',
    name: 'Engineering Cutting Green',
    description: 'Classic self-healing technical cutting mat green grid.',
    cost: 180,
    value: '#d8eadf',
  },
  {
    id: 'mat_warm',
    category: 'mat',
    name: 'Blueprint Ivory Grid',
    description: 'Warm archival drafting paper mat for high-clarity schematics.',
    cost: 240,
    value: '#f2ede2',
  },
  // Brushless Motor Bells (5)
  {
    id: 'motor_gunmetal',
    category: 'motors',
    name: 'Gunmetal Titanium Bells',
    description: 'Standard 2306 1950KV matte gunmetal anodized motor bells.',
    cost: 0,
    value: '#475569',
  },
  {
    id: 'motor_amber',
    category: 'motors',
    name: 'Anodized Copper-Gold Bells',
    description: 'CNC machined race bells with warm gold anodizing.',
    cost: 150,
    value: '#d97706',
  },
  {
    id: 'motor_crimson',
    category: 'motors',
    name: 'Racing Crimson Bells',
    description: 'Competition red anodized 2306 brushless motor bells.',
    cost: 220,
    value: '#dc2626',
  },
  {
    id: 'motor_emerald',
    category: 'motors',
    name: 'Freestyle Emerald Pro Bells',
    description: 'Metallic emerald green freestyle 2306 motor bells.',
    cost: 280,
    value: '#059669',
  },
  {
    id: 'motor_violet',
    category: 'motors',
    name: 'Stealth Violet CNC Bells',
    description: 'Deep anodized violet CNC bells for night freestyle rigs.',
    cost: 340,
    value: '#7c3aed',
  },
  // M3 Stack Standoffs (4)
  {
    id: 'stack_brass',
    category: 'stack',
    name: 'Standard Brass M3 Standoffs',
    description: 'Classic 30.5×30.5mm knurled brass M3 stack posts.',
    cost: 0,
    value: '#d97706',
  },
  {
    id: 'stack_titanium',
    category: 'stack',
    name: 'Grade-5 Titanium Silver',
    description: 'Ultralight brushed titanium M3 stack hardware.',
    cost: 140,
    value: '#cbd5e1',
  },
  {
    id: 'stack_red',
    category: 'stack',
    name: 'Anodized Red Race Posts',
    description: '7075 aluminum crimson M3 standoffs.',
    cost: 200,
    value: '#ef4444',
  },
  {
    id: 'stack_cyan',
    category: 'stack',
    name: 'CNC Ice-Cyan Standoffs',
    description: 'Precision machined cyan anodized M3 stack bolts.',
    cost: 260,
    value: '#06b6d4',
  },
  // Silicone Stack Grommets (4)
  {
    id: 'grom_yellow',
    category: 'grommets',
    name: 'SpeedyBee Signature Yellow',
    description: 'Factory vibration-damping yellow silicone O-rings.',
    cost: 0,
    value: '#eab308',
  },
  {
    id: 'grom_cyan',
    category: 'grommets',
    name: 'Soft-Mount Electric Cyan',
    description: 'Low-durometer cyan gyro isolation grommets.',
    cost: 130,
    value: '#38bdf8',
  },
  {
    id: 'grom_orange',
    category: 'grommets',
    name: 'High-Vis Safety Orange',
    description: 'Bright orange soft-mount M3 silicone rings.',
    cost: 190,
    value: '#f97316',
  },
  {
    id: 'grom_lime',
    category: 'grommets',
    name: 'Neon Freestyle Lime',
    description: 'High-contrast neon lime vibration isolation grommets.',
    cost: 250,
    value: '#84cc16',
  },
];

function computeStarsAndCoins(
  completed: boolean,
  baseCoins: number,
  telemetry: LevelSessionTelemetry,
  isSandbox = false,
): { stars: 0 | 1 | 2 | 3; coinsEarned: number } {
  if (!completed || isSandbox) {
    return { stars: 0, coinsEarned: 0 };
  }
  if (telemetry.hadMagicSmoke) {
    return { stars: 1, coinsEarned: Math.round(baseCoins * 0.6) };
  }
  if (telemetry.continuityChecked) {
    return { stars: 3, coinsEarned: Math.round(baseCoins * 1.25) };
  }
  return { stars: 2, coinsEarned: baseCoins };
}

const BASE_POWER_WIRES: Wire[] = [
  { id: 'pre_bat_pos', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', preplaced: true },
  { id: 'pre_bat_neg', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', preplaced: true },
  { id: 'pre_esc_vbat', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', preplaced: true },
  { id: 'pre_esc_gnd', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', preplaced: true },
];

const BASE_MOTOR_WIRES: Wire[] = [
  { id: 'pre_sig_m1', fromPadId: 'esc:sig_m1', toPadId: 'fc:m1', color: 'yellow', preplaced: true },
  { id: 'pre_sig_m2', fromPadId: 'esc:sig_m2', toPadId: 'fc:m2', color: 'green', preplaced: true },
  { id: 'pre_sig_m3', fromPadId: 'esc:sig_m3', toPadId: 'fc:m3', color: 'blue', preplaced: true },
  { id: 'pre_sig_m4', fromPadId: 'esc:sig_m4', toPadId: 'fc:m4', color: 'white', preplaced: true },
  { id: 'pre_m1a', fromPadId: 'motor1:a', toPadId: 'esc:m1_a', color: 'orange', preplaced: true },
  { id: 'pre_m1b', fromPadId: 'motor1:b', toPadId: 'esc:m1_b', color: 'orange', preplaced: true },
  { id: 'pre_m1c', fromPadId: 'motor1:c', toPadId: 'esc:m1_c', color: 'orange', preplaced: true },
  { id: 'pre_m2a', fromPadId: 'motor2:a', toPadId: 'esc:m2_a', color: 'orange', preplaced: true },
  { id: 'pre_m2b', fromPadId: 'motor2:b', toPadId: 'esc:m2_b', color: 'orange', preplaced: true },
  { id: 'pre_m2c', fromPadId: 'motor2:c', toPadId: 'esc:m2_c', color: 'orange', preplaced: true },
  { id: 'pre_m3a', fromPadId: 'motor3:a', toPadId: 'esc:m3_a', color: 'orange', preplaced: true },
  { id: 'pre_m3b', fromPadId: 'motor3:b', toPadId: 'esc:m3_b', color: 'orange', preplaced: true },
  { id: 'pre_m3c', fromPadId: 'motor3:c', toPadId: 'esc:m3_c', color: 'orange', preplaced: true },
  { id: 'pre_m4a', fromPadId: 'motor4:a', toPadId: 'esc:m4_a', color: 'orange', preplaced: true },
  { id: 'pre_m4b', fromPadId: 'motor4:b', toPadId: 'esc:m4_b', color: 'orange', preplaced: true },
  { id: 'pre_m4c', fromPadId: 'motor4:c', toPadId: 'esc:m4_c', color: 'orange', preplaced: true },
];

/* Game — Complete 12-Component Real-World FPV Master Build Reference Sample
   Unlocked once all 14 structured exercises are completed so builders can inspect
   every power bus, 8-pin ESC harness (incl. T & C), 4× motors, ELRS, GPS+I2C,
   Analog Camera, 5.8GHz VTX + SmartAudio, and 9g Servo for real-life assembly. */
export const FULL_BUILD_REFERENCE_WIRES: Wire[] = [
  ...BASE_POWER_WIRES,
  // 1000µF 35V Low-ESR Electrolytic Filter Capacitor across ESC main battery pads
  { id: 'ref_cap_pos', fromPadId: 'cap:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 12, preplaced: true },
  { id: 'ref_cap_neg', fromPadId: 'cap:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12, preplaced: true },
  { id: 'ref_esc_tel', fromPadId: 'esc:tel', toPadId: 'fc:tel', color: 'blue', awg: 28, preplaced: true },
  { id: 'ref_esc_curr', fromPadId: 'esc:curr', toPadId: 'fc:curr', color: 'white', awg: 28, preplaced: true },
  ...BASE_MOTOR_WIRES,
  // ELRS 2.4GHz Radio Receiver (crossed UART)
  { id: 'ref_elrs_5v', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red', preplaced: true },
  { id: 'ref_elrs_gnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', preplaced: true },
  { id: 'ref_elrs_tx', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', color: 'yellow', preplaced: true },
  { id: 'ref_elrs_rx', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', color: 'green', preplaced: true },
  // M10 GPS + I2C Compass (crossed UART + straight I2C)
  { id: 'ref_gps_5v', fromPadId: 'fc:5v_u2', toPadId: 'gps:5v', color: 'red', waypoints: [{ x: -2.6, y: 0.72, z: -1.4 }, { x: -2.4, y: 0.72, z: -5.4 }], preplaced: true },
  { id: 'ref_gps_gnd', fromPadId: 'fc:gnd_u2', toPadId: 'gps:gnd', color: 'black', waypoints: [{ x: -2.85, y: 0.72, z: -1.4 }, { x: -2.65, y: 0.72, z: -5.4 }], preplaced: true },
  { id: 'ref_gps_tx', fromPadId: 'fc:tx2', toPadId: 'gps:rx', color: 'yellow', waypoints: [{ x: -3.1, y: 0.72, z: -1.4 }, { x: -2.9, y: 0.72, z: -5.6 }], preplaced: true },
  { id: 'ref_gps_rx', fromPadId: 'fc:rx2', toPadId: 'gps:tx', color: 'green', waypoints: [{ x: -3.35, y: 0.72, z: -1.4 }, { x: -3.15, y: 0.72, z: -5.6 }], preplaced: true },
  { id: 'ref_gps_sda', fromPadId: 'fc:sda', toPadId: 'gps:sda', color: 'blue', waypoints: [{ x: -3.6, y: 0.72, z: -1.8 }, { x: -3.4, y: 0.72, z: -5.8 }], preplaced: true },
  { id: 'ref_gps_scl', fromPadId: 'fc:scl', toPadId: 'gps:scl', color: 'white', waypoints: [{ x: -3.85, y: 0.72, z: -1.8 }, { x: -3.65, y: 0.72, z: -5.8 }], preplaced: true },
  // Analog FPV Camera (regulated 5V + CAM OSD input)
  { id: 'ref_cam_5v', fromPadId: 'fc:5v_cam', toPadId: 'camera:5v', color: 'red', preplaced: true },
  { id: 'ref_cam_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'camera:gnd', color: 'black', preplaced: true },
  { id: 'ref_cam_vid', fromPadId: 'fc:cam', toPadId: 'camera:vid', color: 'yellow', preplaced: true },
  // 5.8GHz TX800 VTX + SmartAudio (filtered 9V BEC + VTX OSD output + TX SmartAudio)
  { id: 'ref_vtx_9v', fromPadId: 'fc:9v', toPadId: 'vtx:vcc', color: 'red', waypoints: [{ x: 2.8, y: 0.72, z: -1.2 }, { x: 3.1, y: 0.72, z: -5.8 }], preplaced: true },
  { id: 'ref_vtx_gnd', fromPadId: 'fc:gnd_vtx', toPadId: 'vtx:gnd', color: 'black', waypoints: [{ x: 3.05, y: 0.72, z: -1.2 }, { x: 3.35, y: 0.72, z: -5.5 }], preplaced: true },
  { id: 'ref_vtx_vid', fromPadId: 'fc:vtx', toPadId: 'vtx:vid', color: 'yellow', waypoints: [{ x: 3.3, y: 0.72, z: -1.2 }, { x: 3.55, y: 0.72, z: -5.1 }], preplaced: true },
  { id: 'ref_vtx_sa', fromPadId: 'fc:tx_vtx', toPadId: 'vtx:sa', color: 'green', waypoints: [{ x: 3.55, y: 0.72, z: -1.2 }, { x: 3.75, y: 0.72, z: -4.7 }], preplaced: true },
  // MG90S 9g PWM Micro Servo (regulated 5V + common G + dedicated S9 PWM)
  { id: 'ref_srv_5v', fromPadId: 'fc:5v_cam', toPadId: 'servo:5v', color: 'red', preplaced: true },
  { id: 'ref_srv_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'servo:gnd', color: 'black', preplaced: true },
  { id: 'ref_srv_pwm', fromPadId: 'fc:s9', toPadId: 'servo:pwm', color: 'orange', waypoints: [{ x: 0.9, y: 0.78, z: -3.2 }, { x: -2.6, y: 0.78, z: -2.2 }], preplaced: true },
];

export const FULL_BUILD_PINOUT_ROWS: ReferencePinoutRow[] = [
  { subsystem: 'Main Power', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', wireColor: 'Red (12AWG)', note: '4S/6S LiPo (+)' },
  { subsystem: 'Main Power', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', wireColor: 'Black (12AWG)', note: '4S/6S LiPo GND (-)' },
  { subsystem: 'Low-ESR Filter', fromPadId: 'cap:pos', toPadId: 'esc:bat_pos', wireColor: 'Red (12AWG)', note: '1000µF 35V CAP+ (required on 6S)' },
  { subsystem: 'Low-ESR Filter', fromPadId: 'cap:neg', toPadId: 'esc:bat_neg', wireColor: 'Black (12AWG)', note: '1000µF 35V CAP− (white stripe)' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', wireColor: 'Red', note: 'VBAT power to FC' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', wireColor: 'Black', note: 'Common ESC/FC GND' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:sig_m1', toPadId: 'fc:m1', wireColor: 'Yellow', note: 'M1 Rear-Right (CW ↻)' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:sig_m2', toPadId: 'fc:m2', wireColor: 'Green', note: 'M2 Front-Right (CCW ↺)' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:sig_m3', toPadId: 'fc:m3', wireColor: 'Blue', note: 'M3 Rear-Left (CCW ↺)' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:sig_m4', toPadId: 'fc:m4', wireColor: 'White', note: 'M4 Front-Left (CW ↻)' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:tel', toPadId: 'fc:tel', wireColor: 'Blue', note: 'ESC Telemetry (UART5 RX)' },
  { subsystem: '8-Pin ESC Harness', fromPadId: 'esc:curr', toPadId: 'fc:curr', wireColor: 'White', note: 'Current Sensor ADC' },
  { subsystem: 'ELRS 2.4GHz RX', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', wireColor: 'Red', note: 'Regulated 4V5/5V ONLY' },
  { subsystem: 'ELRS 2.4GHz RX', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', wireColor: 'Black', note: 'Receiver GND' },
  { subsystem: 'ELRS 2.4GHz RX', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', wireColor: 'Yellow', note: 'Cross UART: TX → RX' },
  { subsystem: 'ELRS 2.4GHz RX', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', wireColor: 'Green', note: 'Cross UART: RX → TX' },
  { subsystem: 'M10 GPS + Compass', fromPadId: 'fc:5v_u2', toPadId: 'gps:5v', wireColor: 'Red', note: 'Regulated 4V5/5V ONLY' },
  { subsystem: 'M10 GPS + Compass', fromPadId: 'fc:gnd_u2', toPadId: 'gps:gnd', wireColor: 'Black', note: 'GPS GND' },
  { subsystem: 'M10 GPS + Compass', fromPadId: 'fc:tx2', toPadId: 'gps:rx', wireColor: 'Yellow', note: 'Cross UART: TX → RX' },
  { subsystem: 'M10 GPS + Compass', fromPadId: 'fc:rx2', toPadId: 'gps:tx', wireColor: 'Green', note: 'Cross UART: RX → TX' },
  { subsystem: 'M10 GPS + Compass', fromPadId: 'fc:sda', toPadId: 'gps:sda', wireColor: 'Blue', note: 'I2C Straight: SDA → SDA' },
  { subsystem: 'M10 GPS + Compass', fromPadId: 'fc:scl', toPadId: 'gps:scl', wireColor: 'White', note: 'I2C Straight: SCL → SCL' },
  { subsystem: 'Analog FPV Camera', fromPadId: 'fc:5v_cam', toPadId: 'camera:5v', wireColor: 'Red', note: 'Regulated 5V (never 9V)' },
  { subsystem: 'Analog FPV Camera', fromPadId: 'fc:gnd_cam', toPadId: 'camera:gnd', wireColor: 'Black', note: 'Video GND reference' },
  { subsystem: 'Analog FPV Camera', fromPadId: 'fc:cam', toPadId: 'camera:vid', wireColor: 'Yellow', note: 'Video IN to FC OSD' },
  { subsystem: '5.8GHz VTX TX800', fromPadId: 'fc:9v', toPadId: 'vtx:vcc', wireColor: 'Red', note: 'Filtered 9V BEC rail' },
  { subsystem: '5.8GHz VTX TX800', fromPadId: 'fc:gnd_vtx', toPadId: 'vtx:gnd', wireColor: 'Black', note: 'VTX GND return' },
  { subsystem: '5.8GHz VTX TX800', fromPadId: 'fc:vtx', toPadId: 'vtx:vid', wireColor: 'Yellow', note: 'OSD Video OUT to VTX' },
  { subsystem: '5.8GHz VTX TX800', fromPadId: 'fc:tx_vtx', toPadId: 'vtx:sa', wireColor: 'Green', note: 'SmartAudio (TX pad only)' },
  { subsystem: '9g PWM Servo', fromPadId: 'fc:5v_cam', toPadId: 'servo:5v', wireColor: 'Red', note: 'Any FC 5V/4V5 rail' },
  { subsystem: '9g PWM Servo', fromPadId: 'fc:gnd_cam', toPadId: 'servo:gnd', wireColor: 'Black', note: 'Any FC G/GND plane' },
  { subsystem: '9g PWM Servo', fromPadId: 'fc:s9', toPadId: 'servo:pwm', wireColor: 'Orange', note: '50Hz PWM (S9 or M5–M8)' },
];

export const LEVELS: LevelDef[] = [
  /* ===================== BEGINNER (Levels 1–3) ===================== */
  {
    id: 'lvl-1-power',
    number: 1,
    difficulty: 'beginner',
    title: 'Power Bus & Smoke Stopper',
    subtitle: 'XT60 LiPo → 4-in-1 ESC → Flight Controller',
    skillFocus: 'Polarity Safety & Continuity Check',
    briefing:
      'Wire the 4S LiPo (LIPO+/LIPO-) to the 4-in-1 ESC (BAT+/BAT-), then route ESC + and - to the Flight Controller V and G pads. Run a Continuity Check before powering on with the Smoke Stopper!',
    realWorldTip:
      'In real FPV builds, 90% of destroyed ESCs happen from a solder bridge or reversed XT60. Always beep-test BAT+ vs BAT- with a multimeter before plugging in a LiPo.',
    coinReward: 100,
    visibleComponents: ['battery', 'esc', 'fc'],
    starterWires: [],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'bat_esc',
          label: 'Wire LIPO+ → ESC BAT+ and LIPO- → ESC BAT-',
          done: report.subsystems.batteryAttached,
        },
        {
          id: 'esc_fc',
          label: 'Wire ESC + → FC V and ESC - → FC G',
          done: report.subsystems.fcPowered,
        },
        {
          id: 'no_faults',
          label: 'Zero electrical shorts or polarity faults',
          done: report.faults.length === 0,
        },
        {
          id: 'power_on',
          label: 'Power ON cleanly (use Continuity Check for 3★)',
          done: report.powered && report.subsystems.fcPowered && report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 100, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? telemetry.continuityChecked
            ? '3★ Bench Pro! Clean 16.8V power bus verified with Continuity Check before power-up.'
            : 'Power bus live! Next time tap Continuity Check first for a 3★ safety bonus.'
          : 'Complete the LiPo → ESC → FC power wiring and energize the bench safely.',
      };
    },
  },
  {
    id: 'lvl-2-motors',
    number: 2,
    difficulty: 'beginner',
    title: '4-in-1 ESC & Brushless Motors',
    subtitle: '4× 3-Phase Brushless Leads & S1–S4 Signals',
    skillFocus: '3-Phase Motors & Betaflight M1–M4 Order',
    briefing:
      'Power is pre-wired. Connect all 4 brushless motors (3 phases each: A/B/C) to their matching ESC banks (M1–M4), then wire ESC signal pads S1–S4 to FC outputs M1–M4.',
    realWorldTip:
      'Any 3-phase order (A/B/C) spins a brushless motor safely — swapping any two phase wires simply reverses spin direction (also configurable in BLHeli/AM32). However, mixing S1–S4 signal order causes an instant takeoff flip!',
    coinReward: 150,
    visibleComponents: ['battery', 'esc', 'fc', 'motor1', 'motor2', 'motor3', 'motor4'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'motors_phases',
          label: `Wire 3-phase leads for all 4 motors (${report.subsystems.motorsReadyCount}/4)`,
          done: report.subsystems.motorsReadyCount === 4,
        },
        {
          id: 'esc_signals',
          label: 'Map ESC S1–S4 cleanly to FC M1–M4',
          done: report.subsystems.escSignalsReady,
        },
        {
          id: 'no_faults',
          label: 'Zero phase shorts or channel mismatches',
          done: report.faults.length === 0,
        },
        {
          id: 'spin_test',
          label: 'Power ON and verify all 4 rotors spin up',
          done:
            report.powered &&
            report.subsystems.motors.every((m) => m.spinning) &&
            report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 150, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'All 4 brushless motors spun up cleanly in Betaflight props-in order (M1 CW, M2 CCW, M3 CCW, M4 CW)!'
          : 'Connect all 3 phase leads per motor and match S1–S4 to M1–M4.',
      };
    },
  },
  {
    id: 'lvl-3-elrs',
    number: 3,
    difficulty: 'beginner',
    title: 'ExpressLRS 2.4GHz Radio Link',
    subtitle: 'Regulated 4V5/5V Power & Crossed UART (TX↔RX)',
    skillFocus: 'UART Serial Crossover & BEC Protection',
    briefing:
      'Wire the ExpressLRS 2.4GHz Nano Receiver to the FC receiver UART (G·4V5·R2·T2 on F405 V4). Use regulated 4V5/5V (never 9V or VBAT!) and cross the serial lines: FC TX → ELRS RX, FC RX → ELRS TX.',
    realWorldTip:
      'UART serial is like speaking and listening: one board’s Transmit (TX) must talk into the other board’s Receive (RX). Connecting VBAT (16.8V) or 9V to a 5V ELRS receiver destroys it instantly.',
    coinReward: 150,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'elrs_power',
          label: 'Power ELRS from FC 4V5/5V & G (never 9V/VBAT)',
          done: report.subsystems.elrsPowered,
        },
        {
          id: 'elrs_uart',
          label: 'Cross UART lines: FC TX → ELRS RX & FC RX → ELRS TX',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'no_faults',
          label: 'Zero overvoltage, polarity, or TX-to-TX errors',
          done: report.faults.length === 0,
        },
        {
          id: 'power_on',
          label: 'Power ON and verify solid blue ELRS telemetry LED',
          done: report.powered && report.subsystems.elrsLinked && report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 150, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'ELRS 2.4GHz link locked on regulated 5V with clean UART crossover!'
          : 'Power ELRS from FC 4V5/5V + G and cross TX↔RX.',
      };
    },
  },

  /* ===================== INTERMEDIATE (Levels 4–6) ===================== */
  {
    id: 'lvl-4-gps',
    number: 4,
    difficulty: 'intermediate',
    title: 'M10 GPS & I2C Compass',
    subtitle: 'UART Crossed (TX↔RX) + I2C Straight-Through (SDA/SCL)',
    skillFocus: 'UART vs. I2C Bus Wiring Rules',
    briefing:
      'Wire the M10 GPS + Compass pod to the FC GPS pads: regulated 4V5/5V & G, crossed UART (T6→RX, R6→TX), and straight-through I2C compass lines (SDA→SDA, SCL→SCL).',
    realWorldTip:
      'Beginners often cross SDA/SCL by mistake after learning UART! Remember: UART crosses (TX↔RX), while I2C is a shared bus wired straight-through (SDA↔SDA, SCL↔SCL).',
    coinReward: 200,
    visibleComponents: ['battery', 'esc', 'fc', 'gps'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'gps_power',
          label: 'Power M10 GPS from FC 4V5/5V & G',
          done: report.subsystems.gpsPowered,
        },
        {
          id: 'gps_uart',
          label: 'Cross GPS UART: FC TX → GPS RX & FC RX → GPS TX',
          done: report.subsystems.gpsUartLinked,
        },
        {
          id: 'gps_i2c',
          label: 'Wire I2C straight-through: SDA → SDA & SCL → SCL',
          done: report.subsystems.compassLinked,
        },
        {
          id: 'power_on',
          label: 'Power ON with zero faults for 3D GPS + Compass lock',
          done:
            report.powered &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked &&
            report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 200, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'M10 GNSS + I2C Magnetometer locked! You nailed the UART-cross vs. I2C-straight rule.'
          : 'Wire GPS power (4V5/G), crossed UART, and straight-through I2C (SDA/SCL).',
      };
    },
  },
  {
    id: 'lvl-5-fpv',
    number: 5,
    difficulty: 'intermediate',
    title: 'Analog FPV Camera & 5.8GHz VTX',
    subtitle: '5V Camera → FC CAM OSD → FC VTX → 9V TX800 + SmartAudio',
    skillFocus: 'Dual-Rail Video (5V vs 9V BEC) & Betaflight OSD',
    briefing:
      'Wire the 1200TVL Analog Camera to FC top-left 5V, G, and CAM pads. Then wire the 5.8GHz TX800 VTX to FC bottom-right 9V, G, VTX (video out), and T1 (SmartAudio control).',
    realWorldTip:
      'Keep the analog camera on regulated 5V and the 5.8GHz VTX on filtered 9V BEC to eliminate motor noise lines in your goggles. Never wire SmartAudio to an RX pad — it uses a single FC TX pad (T1).',
    coinReward: 220,
    visibleComponents: ['battery', 'esc', 'fc', 'camera', 'vtx'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'cam_link',
          label: 'Wire Analog Camera: 5V → 5V, GND → G, VID → FC CAM',
          done: report.subsystems.cameraVideoLinked,
        },
        {
          id: 'vtx_pwr_vid',
          label: 'Wire 5.8G VTX: 9V → FC 9V, GND → G, VID → FC VTX',
          done: report.subsystems.vtxVideoLinked,
        },
        {
          id: 'vtx_sa',
          label: 'Wire SmartAudio Control: VTX SA → FC T1 (TX pad)',
          done: report.subsystems.vtxSmartAudioLinked,
        },
        {
          id: 'power_on',
          label: 'Power ON cleanly with live 5.8G OSD video link',
          done:
            report.powered &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 220, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? '5.8GHz Analog FPV + Betaflight OSD + SmartAudio live with crisp noise-free 9V/5V isolation!'
          : 'Route Camera to 5V/G/CAM and VTX to 9V/G/VTX/T1, then power on.',
      };
    },
  },
  {
    id: 'lvl-6-servo',
    number: 6,
    difficulty: 'intermediate',
    title: '9g PWM Servo Actuator',
    subtitle: 'Any 5V & G Pad + FC S9 (or M5–M8) PWM Output',
    skillFocus: '50Hz PWM Servo Control & 5V Rail Safety',
    briefing:
      'Wire the MG90S 9g Micro Servo to the Flight Controller: Servo 5V → any FC 5V/4V5 pad, Servo GND → any FC G pad, and Servo PWM (Orange) → FC S9 (or remappable M5–M8). Note: D1–D4 are RGB LED strips, not PWM servos!',
    realWorldTip:
      'Micro 9g servos run strictly on 4.8V–5.5V. Feeding 9V VTX BEC or 4S VBAT into a servo instantly burns its internal H-bridge driver, and WS2812B LED pads (D1–D4) cannot output 50Hz servo pulses.',
    coinReward: 200,
    visibleComponents: ['battery', 'esc', 'fc', 'servo'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'servo_pwr',
          label: 'Power 9g Servo from any FC 5V/4V5 & G pad (never 9V/VBAT)',
          done: report.subsystems.servoPowered,
        },
        {
          id: 'servo_pwm',
          label: 'Route Servo PWM (Orange) → FC S9 (or remapped M5–M8)',
          done: report.subsystems.servoSignalLinked,
        },
        {
          id: 'no_faults',
          label: 'Zero overvoltage, polarity, or signal faults',
          done: report.faults.length === 0,
        },
        {
          id: 'power_on',
          label: 'Power ON and verify live 3D servo horn sweep',
          done: report.powered && report.subsystems.servoActive && report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 200, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'MG90S 9g Servo active and sweeping smoothly on FC PWM output!'
          : 'Wire Servo 5V, GND, and PWM → FC S9 (or M5–M8), then energize the bench.',
      };
    },
  },
  {
    id: 'lvl-tx-bind',
    number: 7,
    difficulty: 'intermediate',
    title: 'RC Transmitter Bind & Throttle Test',
    subtitle: 'ELRS 2.4GHz Radio Bind, CRSF Telemetry, ARM & CW/CCW Motor Spin',
    skillFocus: 'Transmitter-to-Receiver Binding & Safe Bench Arming',
    briefing:
      'Power and all 4 motors are pre-wired. Wire the ELRS 2.4GHz Receiver (4V5, G, crossed TX↔RX), power on, tap BIND TX ↔ RX in the Radio Transmitter strip, flip ARM, and raise Throttle above 15% to verify CW/CCW motor rotation!',
    realWorldTip:
      'Always remove props on the bench before binding and testing your RC Transmitter ARM switch and motor directions (M1 CW, M2 CCW, M3 CCW, M4 CW).',
    coinReward: 240,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs', 'motor1', 'motor2', 'motor3', 'motor4'],
    starterWires: [...BASE_POWER_WIRES, ...BASE_MOTOR_WIRES],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'tx_elrs_wire',
          label: 'Wire ELRS RX (4V5/5V, G, crossed FC TX↔RX)',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'tx_bind',
          label: 'Power ON & tap BIND TX ↔ RX on Radio Transmitter',
          done: report.powered && report.subsystems.txBound && report.faults.length === 0,
        },
        {
          id: 'tx_arm',
          label: 'Switch Radio AUX1 to ARMED safely with zero faults',
          done: report.subsystems.txArmed && report.faults.length === 0,
        },
        {
          id: 'tx_throttle',
          label: 'Raise Throttle >15% to verify CW/CCW motor spin-up',
          done:
            report.powered &&
            report.subsystems.txArmed &&
            Boolean(telemetry.txThrottleTested) &&
            report.subsystems.motors.every((m) => m.spinning) &&
            report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 240, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'RC Radio Transmitter bound at 250Hz CRSF, ARMED cleanly, and all 4 CW/CCW rotors responded to throttle!'
          : 'Wire ELRS RX, power on, tap BIND TX ↔ RX, flip ARM, and test Throttle.',
      };
    },
  },

  /* ===================== ADVANCED (Levels 8–11) ===================== */
  {
    id: 'lvl-5-rescue',
    number: 8,
    difficulty: 'advanced',
    title: 'Bench Diagnostics: Repair Faulty Quad',
    subtitle: 'Find & Fix Pre-Wired Power, UART, and I2C Faults',
    skillFocus: 'Real-World Multimeter & Fault Triage',
    briefing:
      'A pilot brought in a crashed build that won’t boot. DO NOT power on raw! Run Continuity Check, switch to Cut mode to strip the faulty wires (overvoltage, reversed polarity, UART TX-to-TX, and I2C swap), rewire cleanly, and verify power-up.',
    realWorldTip:
      'Never plug a battery into an unknown drone without first checking continuity and putting a Smoke Stopper inline. Inspect every wire color AND verify pad silkscreen labels.',
    coinReward: 260,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs', 'gps'],
    starterWires: [
      { id: 'f_bat_pos', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', preplaced: true },
      { id: 'f_bat_neg', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', preplaced: true },
      { id: 'f_esc_vbat', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', preplaced: true },
      { id: 'f_esc_gnd', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', preplaced: true },
      { id: 'f_elrs_ov', fromPadId: 'fc:vbat', toPadId: 'elrs:5v', color: 'red', preplaced: true },
      { id: 'f_elrs_gnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', preplaced: true },
      { id: 'f_elrs_tx_bad', fromPadId: 'fc:tx1', toPadId: 'elrs:tx', color: 'yellow', preplaced: true },
      { id: 'f_elrs_rx_bad', fromPadId: 'fc:rx1', toPadId: 'elrs:rx', color: 'green', preplaced: true },
      { id: 'f_gps_rev1', fromPadId: 'fc:gnd_u2', toPadId: 'gps:5v', color: 'red', preplaced: true },
      { id: 'f_gps_rev2', fromPadId: 'fc:5v_u2', toPadId: 'gps:gnd', color: 'black', preplaced: true },
      { id: 'f_gps_tx_ok', fromPadId: 'fc:tx2', toPadId: 'gps:rx', color: 'yellow', preplaced: true },
      { id: 'f_gps_rx_ok', fromPadId: 'fc:rx2', toPadId: 'gps:tx', color: 'green', preplaced: true },
      { id: 'f_i2c_bad1', fromPadId: 'fc:sda', toPadId: 'gps:scl', color: 'blue', preplaced: true },
      { id: 'f_i2c_bad2', fromPadId: 'fc:scl', toPadId: 'gps:sda', color: 'white', preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'fix_faults',
          label: `Clear all electrical faults (${report.faults.length} remaining)`,
          done: report.faults.length === 0,
        },
        {
          id: 'elrs_ok',
          label: 'Repair ELRS 5V power & crossed UART link',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'gps_ok',
          label: 'Repair GPS polarity & straight-through I2C compass',
          done: report.subsystems.gpsUartLinked && report.subsystems.compassLinked,
        },
        {
          id: 'safe_boot',
          label: 'Power ON cleanly with zero magic smoke',
          done:
            report.powered &&
            !telemetry.hadMagicSmoke &&
            report.faults.length === 0 &&
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 260, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'Diagnostic Rescue Complete! You caught every lethal fault and restored ELRS + GPS cleanly.'
          : 'Use Continuity Check + Cut mode to remove bad wires, then rewire ELRS and GPS properly.',
      };
    },
  },
  {
    id: 'lvl-8-fpv-rescue',
    number: 9,
    difficulty: 'advanced',
    title: 'FPV Video & Servo Diagnostics',
    subtitle: 'Fix 9V-to-Camera Overvoltage, Swapped OSD & Bad SmartAudio',
    skillFocus: 'Analog Video Troubleshooting & PWM Triage',
    briefing:
      'This freestyle rig has no video in the goggles and a dead pan servo! Cut the faulty wires: Camera is wired to 9V (overvoltage!), CAM & VTX video lines are swapped, VTX SmartAudio is on an RX pad, and Servo PWM is on a UART pad.',
    realWorldTip:
      'No OSD or black screen in goggles almost always means CAM and VTX pads are swapped, or Camera/VTX share a missing ground reference.',
    coinReward: 280,
    visibleComponents: ['battery', 'esc', 'fc', 'camera', 'vtx', 'servo'],
    starterWires: [
      ...BASE_POWER_WIRES,
      // Fault 1: Camera powered from 9V BEC instead of 5V!
      { id: 'fr_cam_9v', fromPadId: 'fc:9v', toPadId: 'camera:5v', color: 'red', preplaced: true },
      { id: 'fr_cam_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'camera:gnd', color: 'black', preplaced: true },
      // Fault 2: Swapped CAM <-> VTX video lines!
      { id: 'fr_cam_vtx', fromPadId: 'fc:vtx', toPadId: 'camera:vid', color: 'yellow', preplaced: true },
      { id: 'fr_vtx_cam', fromPadId: 'fc:cam', toPadId: 'vtx:vid', color: 'yellow', preplaced: true },
      // VTX power good, SmartAudio mistakenly wired to RX2 (R6)!
      { id: 'fr_vtx_9v', fromPadId: 'fc:9v', toPadId: 'vtx:vcc', color: 'red', preplaced: true },
      { id: 'fr_vtx_gnd', fromPadId: 'fc:gnd_vtx', toPadId: 'vtx:gnd', color: 'black', preplaced: true },
      { id: 'fr_vtx_sa_rx', fromPadId: 'fc:rx2', toPadId: 'vtx:sa', color: 'green', preplaced: true },
      // Servo 5V/GND ok, PWM mistakenly wired to T6!
      { id: 'fr_srv_5v', fromPadId: 'fc:5v_cam', toPadId: 'servo:5v', color: 'red', preplaced: true },
      { id: 'fr_srv_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'servo:gnd', color: 'black', preplaced: true },
      { id: 'fr_srv_bad', fromPadId: 'fc:tx2', toPadId: 'servo:pwm', color: 'orange', preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'fix_faults',
          label: `Clear all video & servo faults (${report.faults.length} remaining)`,
          done: report.faults.length === 0,
        },
        {
          id: 'fpv_live',
          label: 'Restore Analog Camera (5V/CAM) & VTX (9V/VTX/T1)',
          done: report.subsystems.analogFpvLive && report.subsystems.vtxSmartAudioLinked,
        },
        {
          id: 'servo_ok',
          label: 'Re-route Servo PWM cleanly to FC S9',
          done: report.subsystems.servoActive,
        },
        {
          id: 'safe_boot',
          label: 'Power ON cleanly with live OSD & sweeping servo',
          done:
            report.powered &&
            report.faults.length === 0 &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 280, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'FPV Video & Servo Rescue Complete! Clean OSD feed, SmartAudio, and S9 servo sweep restored.'
          : 'Cut the 9V camera bridge, unswap CAM/VTX, move SmartAudio to T1, and wire Servo PWM to S9.',
      };
    },
  },
  {
    id: 'lvl-tx-control',
    number: 10,
    difficulty: 'advanced',
    title: 'Dual Transmitter Control: RC + VTX & Servo',
    subtitle: 'Bind ELRS TX + SmartAudio Band/Power + AUX2 Servo Pan',
    skillFocus: 'End-to-End Radio TX → FC → VTX SmartAudio & Servo AUX',
    briefing:
      'Connect the full transmitter control loop: ELRS Receiver (4V5/G/TX↔RX), Analog Camera (5V/G/CAM), 5.8GHz VTX + SmartAudio (9V/G/VTX/T1), and 9g Servo (5V/G/S9). Power on, BIND your Radio Transmitter, cycle VTX SmartAudio power, and move Servo via AUX2!',
    realWorldTip:
      'With ELRS CRSF + SmartAudio wired properly, you can change VTX raceband channels, output power (25mW→800mW), and pan your camera straight from your radio transmitter sticks without touching a button on the quad.',
    coinReward: 300,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs', 'camera', 'vtx', 'servo'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'tx_bind_ctrl',
          label: 'Wire ELRS RX & Bind 2.4GHz Radio Transmitter',
          done: report.powered && report.subsystems.txBound && report.faults.length === 0,
        },
        {
          id: 'tx_fpv_sa',
          label: 'Wire Camera + 5.8G VTX (9V/VTX/T1) & cycle VTX Power via TX',
          done:
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            Boolean(telemetry.txVtxChanged),
        },
        {
          id: 'tx_servo_aux',
          label: 'Wire 9g Servo (5V/G/S9) & sweep via Radio AUX2 knob',
          done: report.subsystems.servoActive && Boolean(telemetry.txServoMoved),
        },
        {
          id: 'tx_all_clean',
          label: 'Zero electrical faults across both RF transmitters',
          done:
            report.powered &&
            report.faults.length === 0 &&
            report.subsystems.txBound &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive &&
            Boolean(telemetry.txVtxChanged) &&
            Boolean(telemetry.txServoMoved),
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 300, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'Dual Transmitter Control Mastered! ELRS Radio, SmartAudio VTX control, and AUX2 pan servo all verified.'
          : 'Wire ELRS, Camera, VTX (+SA), and Servo, then Bind TX and test VTX SmartAudio + AUX2 Servo.',
      };
    },
  },
  {
    id: 'lvl-9-long-range',
    number: 11,
    difficulty: 'advanced',
    title: 'Long-Range Avionics & Pan Rig',
    subtitle: 'ELRS + M10 GPS + Analog FPV + 9g Pan Servo',
    skillFocus: 'Multi-Peripheral Avionics Integration',
    briefing:
      'Power bus is ready. Wire a complete long-range avionics suite: ExpressLRS radio, M10 GPS + I2C compass, 1200TVL Camera + 5.8GHz TX800 VTX with SmartAudio, and a 9g camera-pan servo on S9.',
    realWorldTip:
      'Keep high-noise RF transmitters (VTX/ELRS) cleanly separated from I2C compass lines and verify every 5V vs. 9V rail before energizing.',
    coinReward: 320,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs', 'gps', 'camera', 'vtx', 'servo'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'elrs_gps',
          label: 'Wire ELRS (UART) + M10 GPS (UART + I2C Compass)',
          done:
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'fpv_suite',
          label: 'Wire Analog Camera (5V/CAM) & 5.8G VTX (9V/VTX/T1)',
          done: report.subsystems.analogFpvLive && report.subsystems.vtxSmartAudioLinked,
        },
        {
          id: 'pan_servo',
          label: 'Wire 9g Pan Servo (5V/GND/PWM → S9)',
          done: report.subsystems.servoActive,
        },
        {
          id: 'power_on',
          label: 'Power ON cleanly with zero faults across all avionics',
          done:
            report.powered &&
            report.faults.length === 0 &&
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 320, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'Long-Range Avionics Suite Verified! Radio, GNSS/Compass, 5.8G OSD, and Pan Servo are all live.'
          : 'Complete ELRS, M10 GPS, Analog Camera/VTX, and 9g Pan Servo wiring.',
      };
    },
  },

  /* ===================== EXPERT (Levels 12–14) ===================== */
  {
    id: 'lvl-6-master',
    number: 12,
    difficulty: 'expert',
    title: 'Full 5" FPV Quad Master Build',
    subtitle: 'Complete Bare-Frame Power, Motors, ELRS & GPS from Scratch',
    skillFocus: 'End-to-End Flight-Ready Quad Wiring',
    briefing:
      'Empty bench! Wire the complete 5-inch FPV drone from scratch: LiPo → ESC → FC, all 4 brushless 3-phase motors + S1–S4 signals, ELRS UART, and M10 GPS + I2C Compass. Verify with Continuity + Smoke Stopper and spin up for bench hover!',
    realWorldTip:
      'Follow the real bench build sequence: 1) Solder ESC power & motors, 2) Continuity check, 3) Wire FC harness, 4) Wire ELRS & GPS peripherals, 5) Final Continuity Check + Smoke Stopper power-up!',
    coinReward: 380,
    visibleComponents: ['battery', 'esc', 'fc', 'motor1', 'motor2', 'motor3', 'motor4', 'elrs', 'gps'],
    starterWires: [],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'pwr_bus',
          label: 'Wire LiPo → ESC → FC Power Bus',
          done: report.subsystems.batteryAttached && report.subsystems.fcPowered,
        },
        {
          id: 'motors_all',
          label: `Wire 4× 3-Phase Motors (${report.subsystems.motorsReadyCount}/4) + S1–S4`,
          done: report.subsystems.motorsReadyCount === 4 && report.subsystems.escSignalsReady,
        },
        {
          id: 'elrs_gps',
          label: 'Wire ELRS (UART) & M10 GPS (UART + I2C Compass)',
          done:
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'hover_ready',
          label: 'Zero faults + Live Bench Spin-Up',
          done: report.powered && report.subsystems.readyForBenchHover,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 380, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'EXPERT QUAD BUILD COMPLETE! All 4 rotors, ELRS link, and GPS/Compass passed live bench checkout.'
          : 'Complete bare-frame power, motors, ELRS, and GPS wiring from scratch.',
      };
    },
  },
  {
    id: 'lvl-11-pro-rig',
    number: 13,
    difficulty: 'expert',
    title: 'Complete Pro FPV Rig (All 12 Parts)',
    subtitle: 'Power + 4 Motors + ELRS + GPS + Analog FPV + 9g Servo from Scratch',
    skillFocus: 'Full-Stack FPV Systems Engineering',
    briefing:
      'Every single component on the bench is unwired! Build a fully loaded FPV aircraft from bare PCBs: Power bus, 4× brushless motors + S1–S4, ELRS, M10 GPS + Compass, Analog Camera + 5.8GHz TX800 VTX + SmartAudio, and 9g PWM Servo.',
    realWorldTip:
      'Use Tap-to-Route waypoints to keep power, motor phases, and signal harnesses neatly separated like a pro competition build.',
    coinReward: 500,
    visibleComponents: [
      'battery',
      'esc',
      'fc',
      'motor1',
      'motor2',
      'motor3',
      'motor4',
      'elrs',
      'gps',
      'camera',
      'vtx',
      'servo',
    ],
    starterWires: [],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'pwr_motors',
          label: `Power Bus + 4 Motors (${report.subsystems.motorsReadyCount}/4) + S1–S4`,
          done:
            report.subsystems.fcPowered &&
            report.subsystems.motorsReadyCount === 4 &&
            report.subsystems.escSignalsReady,
        },
        {
          id: 'nav_radio',
          label: 'ELRS Telemetry + M10 GPS & I2C Compass',
          done:
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'analog_fpv',
          label: 'Analog Camera (5V/CAM) + 5.8G VTX (9V/VTX/T1)',
          done: report.subsystems.analogFpvLive && report.subsystems.vtxSmartAudioLinked,
        },
        {
          id: 'servo_boot',
          label: '9g Servo (S9) + Zero Faults Live Spin-Up',
          done:
            report.powered &&
            report.subsystems.readyForBenchHover &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 500, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'PRO FPV RIG MASTERED! All 12 subsystems — propulsion, radio, GPS, 5.8G OSD, and PWM servo — are 100% flight-ready!'
          : 'Wire every subsystem from bare boards, run Continuity Check, and power on cleanly.',
      };
    },
  },
  {
    id: 'lvl-12-cert',
    number: 14,
    difficulty: 'expert',
    title: 'Master Certification: Multi-Fault Rescue',
    subtitle: 'Dead Short + Reverse Polarity + Overvoltage + Swapped Video/I2C/Servo',
    skillFocus: 'Zero-Smoke Master Technician Certification',
    briefing:
      'Final Certification Exam: this bench has 6 simultaneous catastrophic faults including a direct ESC power short, reversed VTX polarity, 16.8V VBAT on Servo, TX-to-TX ELRS, swapped I2C, and swapped CAM/VTX video! Pass all 14 exercises to unlock the Full Connection Reference Sample!',
    realWorldTip:
      'A true FPV technician ALWAYS tests continuity before ever touching a LiPo XT60. One careless plug-in destroys $200+ of electronics in 50 milliseconds.',
    coinReward: 600,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs', 'gps', 'camera', 'vtx', 'servo'],
    starterWires: [
      { id: 'c_bat_pos', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', preplaced: true },
      { id: 'c_bat_neg', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', preplaced: true },
      // Fault 1: Direct dead short across ESC BAT+ and BAT-!
      { id: 'c_dead_short', fromPadId: 'esc:bat_pos', toPadId: 'esc:bat_neg', color: 'red', preplaced: true },
      { id: 'c_esc_vbat', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', preplaced: true },
      { id: 'c_esc_gnd', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', preplaced: true },
      // Fault 2: ELRS TX-to-TX & RX-to-RX
      { id: 'c_elrs_5v', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red', preplaced: true },
      { id: 'c_elrs_gnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', preplaced: true },
      { id: 'c_elrs_tx', fromPadId: 'fc:tx1', toPadId: 'elrs:tx', color: 'yellow', preplaced: true },
      { id: 'c_elrs_rx', fromPadId: 'fc:rx1', toPadId: 'elrs:rx', color: 'green', preplaced: true },
      // Fault 3: GPS I2C swapped
      { id: 'c_gps_5v', fromPadId: 'fc:5v_u2', toPadId: 'gps:5v', color: 'red', preplaced: true },
      { id: 'c_gps_gnd', fromPadId: 'fc:gnd_u2', toPadId: 'gps:gnd', color: 'black', preplaced: true },
      { id: 'c_gps_tx', fromPadId: 'fc:tx2', toPadId: 'gps:rx', color: 'yellow', preplaced: true },
      { id: 'c_gps_rx', fromPadId: 'fc:rx2', toPadId: 'gps:tx', color: 'green', preplaced: true },
      { id: 'c_i2c_1', fromPadId: 'fc:sda', toPadId: 'gps:scl', color: 'blue', preplaced: true },
      { id: 'c_i2c_2', fromPadId: 'fc:scl', toPadId: 'gps:sda', color: 'white', preplaced: true },
      // Fault 4: Camera & VTX swapped video + VTX reverse polarity!
      { id: 'c_cam_5v', fromPadId: 'fc:5v_cam', toPadId: 'camera:5v', color: 'red', preplaced: true },
      { id: 'c_cam_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'camera:gnd', color: 'black', preplaced: true },
      { id: 'c_cam_bad', fromPadId: 'fc:vtx', toPadId: 'camera:vid', color: 'yellow', preplaced: true },
      { id: 'c_vtx_rev1', fromPadId: 'fc:gnd_vtx', toPadId: 'vtx:vcc', color: 'red', preplaced: true },
      { id: 'c_vtx_rev2', fromPadId: 'fc:9v', toPadId: 'vtx:gnd', color: 'black', preplaced: true },
      { id: 'c_vtx_bad', fromPadId: 'fc:cam', toPadId: 'vtx:vid', color: 'yellow', preplaced: true },
      { id: 'c_vtx_sa', fromPadId: 'fc:tx_vtx', toPadId: 'vtx:sa', color: 'green', preplaced: true },
      // Fault 5: 16.8V VBAT wired into 5V Servo!
      { id: 'c_srv_ov', fromPadId: 'fc:vbat', toPadId: 'servo:5v', color: 'red', preplaced: true },
      { id: 'c_srv_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'servo:gnd', color: 'black', preplaced: true },
      { id: 'c_srv_pwm', fromPadId: 'fc:s9', toPadId: 'servo:pwm', color: 'orange', preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'zero_faults',
          label: `Eliminate all catastrophic faults (${report.faults.length} remaining)`,
          done: report.faults.length === 0,
        },
        {
          id: 'radio_gps_ok',
          label: 'Restore ELRS + M10 GPS & I2C Compass',
          done:
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'fpv_servo_ok',
          label: 'Restore Analog FPV (Cam/VTX/SA) & 9g Servo (5V/S9)',
          done:
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive,
        },
        {
          id: 'zero_smoke_pass',
          label: 'Power ON cleanly with ZERO magic smoke',
          done:
            report.powered &&
            !telemetry.hadMagicSmoke &&
            report.faults.length === 0 &&
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 600, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'MASTER TECHNICIAN CERTIFIED! All 14 exercises cleared — Full Connection Reference Sample is now UNLOCKED!'
          : 'Run Continuity Check first, cut every faulty wire, and restore all subsystems cleanly.',
      };
    },
  },

  /* ===================== BLIND CERTIFICATION EXAMS (Exam Mode) ===================== */
  {
    id: 'exam-1-blind-short',
    number: 101,
    difficulty: 'exam',
    title: 'Blind Exam I: Short, Cap & AWG Audit',
    subtitle: 'Faults Hidden! Diagnose with UNI-T UT136B+ Before Powering',
    skillFocus: 'Blind Continuity Probing, Polarity & 12 AWG Power Safety',
    briefing:
      'BLIND CERTIFICATION EXAM: Red fault glows and the fault spoiler list are DISABLED! Inspect this 4S rig with your UNI-T UT136B+ (🔊 Continuity / ▶| Diode) and visual AWG check before plugging in power. Find & fix the hidden dead short, reversed 1000µF 35V capacitor, and undersized 28 AWG battery wire!',
    realWorldTip:
      'On a real workbench nothing glows red! Always beep-test BAT+/BAT- with a multimeter, check the white negative stripe on electrolytic capacitors, and verify thick 12 AWG silicone leads on XT60 power.',
    coinReward: 400,
    isExam: true,
    blindExam: true,
    defaultPackCells: 4,
    examPassScore: 80,
    visibleComponents: ['battery', 'cap', 'esc', 'fc', 'elrs'],
    starterWires: [
      // Hidden Fault 1: Undersized 28 AWG signal wire used on main LiPo positive!
      { id: 'ex1_bat_pos', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 28, preplaced: true },
      { id: 'ex1_bat_neg', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12, preplaced: true },
      // Hidden Fault 2: Direct dead short tucked across ESC power bus!
      { id: 'ex1_short', fromPadId: 'esc:bat_pos', toPadId: 'esc:bat_neg', color: 'black', awg: 18, preplaced: true },
      // Hidden Fault 3: Low-ESR 1000µF 35V Capacitor soldered backwards!
      { id: 'ex1_cap_rev1', fromPadId: 'cap:pos', toPadId: 'esc:bat_neg', color: 'red', awg: 12, preplaced: true },
      { id: 'ex1_cap_rev2', fromPadId: 'cap:neg', toPadId: 'esc:bat_pos', color: 'black', awg: 12, preplaced: true },
      // Clean ESC -> FC & ELRS
      { id: 'ex1_fc_v', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', awg: 18, preplaced: true },
      { id: 'ex1_fc_g', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', awg: 18, preplaced: true },
      { id: 'ex1_e5v', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red', awg: 28, preplaced: true },
      { id: 'ex1_egnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', awg: 28, preplaced: true },
      { id: 'ex1_etx', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex1_erx', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', color: 'green', awg: 28, preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'ex1_probe',
          label: 'Verify power bus safely using UNI-T UT136B+ (before power ON)',
          done: telemetry.continuityChecked,
        },
        {
          id: 'ex1_cap',
          label: 'Correct 1000µF 35V Capacitor polarity (CAP+ → BAT+, CAP− → BAT−)',
          done: report.subsystems.capacitorFiltered,
        },
        {
          id: 'ex1_zero_faults',
          label: 'Eliminate dead short, polarity error & 28 AWG battery wire',
          done: report.faults.length === 0,
        },
        {
          id: 'ex1_boot',
          label: 'Power ON cleanly (FC + ELRS live) with ZERO magic smoke',
          done:
            report.powered &&
            !telemetry.hadMagicSmoke &&
            report.faults.length === 0 &&
            report.subsystems.fcPowered &&
            report.subsystems.capacitorFiltered &&
            report.subsystems.elrsLinked,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 400, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'BLIND EXAM I READY — Tap Submit Exam to record your official certification score!'
          : 'Probe with UNI-T UT136B+, fix the hidden short, capacitor polarity, and 12 AWG battery lead.',
      };
    },
  },
  {
    id: 'exam-2-blind-bf-motors',
    number: 102,
    difficulty: 'exam',
    title: 'Blind Exam II: Betaflight & Motor Setup',
    subtitle: 'Configure Ports, CRSF, Modes & Fix Reversed Motors in Firmware',
    skillFocus: 'Betaflight Configurator Companion + Motor Direction Audit',
    briefing:
      'BLIND CERTIFICATION EXAM: Hardware is mostly wired, but Betaflight is unconfigured (wrong UARTs, SBUS instead of CRSF, ARM disabled) AND Motors M2 & M4 are spinning backwards from swapped phases! Open Betaflight Configurator (BF Config) to set Serial RX UART, CRSF, ARM mode, and software-reverse M2 & M4 (or resolder phases), then Bind TX & spin all 4 rotors cleanly!',
    realWorldTip:
      'In modern Betaflight 4.5+ / BLHeli_S, you do NOT need to desolder motor wires to reverse spin — simply flip the motor direction toggle in Betaflight Motors tab after checking physical spin with props off!',
    coinReward: 500,
    isExam: true,
    blindExam: true,
    defaultPackCells: 4,
    initialBetaflightUnconfigured: true,
    examPassScore: 80,
    visibleComponents: ['battery', 'cap', 'esc', 'fc', 'elrs', 'motor1', 'motor2', 'motor3', 'motor4'],
    starterWires: [
      ...BASE_POWER_WIRES,
      { id: 'ex2_cap_p', fromPadId: 'cap:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 12, preplaced: true },
      { id: 'ex2_cap_n', fromPadId: 'cap:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12, preplaced: true },
      { id: 'ex2_s1', fromPadId: 'esc:sig_m1', toPadId: 'fc:m1', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex2_s2', fromPadId: 'esc:sig_m2', toPadId: 'fc:m2', color: 'green', awg: 28, preplaced: true },
      { id: 'ex2_s3', fromPadId: 'esc:sig_m3', toPadId: 'fc:m3', color: 'blue', awg: 28, preplaced: true },
      { id: 'ex2_s4', fromPadId: 'esc:sig_m4', toPadId: 'fc:m4', color: 'white', awg: 28, preplaced: true },
      // M1 normal
      { id: 'ex2_m1a', fromPadId: 'motor1:a', toPadId: 'esc:m1_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m1b', fromPadId: 'motor1:b', toPadId: 'esc:m1_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m1c', fromPadId: 'motor1:c', toPadId: 'esc:m1_c', color: 'orange', awg: 18, preplaced: true },
      // M2 physically swapped A <-> B (spins reversed until fixed in Betaflight Motors or resoldered!)
      { id: 'ex2_m2a', fromPadId: 'motor2:a', toPadId: 'esc:m2_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m2b', fromPadId: 'motor2:b', toPadId: 'esc:m2_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m2c', fromPadId: 'motor2:c', toPadId: 'esc:m2_c', color: 'orange', awg: 18, preplaced: true },
      // M3 normal
      { id: 'ex2_m3a', fromPadId: 'motor3:a', toPadId: 'esc:m3_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m3b', fromPadId: 'motor3:b', toPadId: 'esc:m3_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m3c', fromPadId: 'motor3:c', toPadId: 'esc:m3_c', color: 'orange', awg: 18, preplaced: true },
      // M4 physically swapped B <-> C (spins reversed!)
      { id: 'ex2_m4a', fromPadId: 'motor4:a', toPadId: 'esc:m4_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m4b', fromPadId: 'motor4:b', toPadId: 'esc:m4_c', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex2_m4c', fromPadId: 'motor4:c', toPadId: 'esc:m4_b', color: 'orange', awg: 18, preplaced: true },
      // ELRS cleanly wired
      { id: 'ex2_e5v', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red', awg: 28, preplaced: true },
      { id: 'ex2_egnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', awg: 28, preplaced: true },
      { id: 'ex2_etx', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex2_erx', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', color: 'green', awg: 28, preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'ex2_bf_ports_rx',
          label: 'Betaflight: Set Serial RX UART & CRSF Protocol',
          done: report.subsystems.bfPortsReady && report.subsystems.bfReceiverReady,
        },
        {
          id: 'ex2_bf_motors',
          label: 'Align all 4 motor spin directions (fix M2 & M4 in BF Motors)',
          done: report.subsystems.motorsReadyCount === 4 && report.subsystems.bfMotorsAligned,
        },
        {
          id: 'ex2_bf_arm',
          label: 'Enable ARM (AUX1) in Betaflight Modes & Bind Radio TX',
          done: report.subsystems.bfModesReady && report.subsystems.txBound,
        },
        {
          id: 'ex2_spin',
          label: 'Power ON cleanly with all 4 aligned rotors spinning',
          done:
            report.powered &&
            !telemetry.hadMagicSmoke &&
            report.faults.length === 0 &&
            report.subsystems.bfConfigComplete &&
            report.subsystems.txBound &&
            report.subsystems.motors.every((m) => m.spinning && !m.directionReversed),
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 500, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'BLIND EXAM II READY — Tap Submit Exam to earn your Betaflight Technician Certification!'
          : 'Open BF Config to set Ports (Serial RX), CRSF Receiver, ARM Mode, and fix M2 & M4 spin directions.',
      };
    },
  },
  {
    id: 'exam-3-pro-6s-cert',
    number: 103,
    difficulty: 'exam',
    title: 'Blind Master Exam III: 6S Freestyle Cert',
    subtitle: '25.2V 6S Pack + Missing Cap + Hidden Video/I2C/AWG + Betaflight',
    skillFocus: 'Full-Stack 6S Bench Repair & Pro FPV Technician Certification',
    briefing:
      'FINAL MASTER BLIND EXAM (6S 25.2V): Fault highlights are OFF! Diagnose this 6S freestyle rig using UNI-T UT136B+, solder the missing 1000µF 35V Low-ESR capacitor (watch polarity!), catch the 9V-to-Camera lethal overvoltage, unswap CAM/VTX & GPS I2C, upgrade the thin 28 AWG motor lead, and finish Betaflight Ports (ELRS/GPS/VTX SA) + CRSF + ARM!',
    realWorldTip:
      '6S LiPo packs deliver 25.2V fully charged — active braking spikes exceed 35V without a Low-ESR 1000µF 35V capacitor soldered right on the ESC XT60 pads.',
    coinReward: 750,
    isExam: true,
    blindExam: true,
    defaultPackCells: 6,
    initialBetaflightUnconfigured: true,
    examPassScore: 80,
    visibleComponents: [
      'battery',
      'cap',
      'esc',
      'fc',
      'motor1',
      'motor2',
      'motor3',
      'motor4',
      'elrs',
      'gps',
      'camera',
      'vtx',
    ],
    starterWires: [
      // Clean 6S power bus (but Low-ESR Capacitor is NOT wired!)
      { id: 'ex3_bp', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 12, preplaced: true },
      { id: 'ex3_bn', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12, preplaced: true },
      { id: 'ex3_fv', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', awg: 18, preplaced: true },
      { id: 'ex3_fg', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', awg: 18, preplaced: true },
      { id: 'ex3_s1', fromPadId: 'esc:sig_m1', toPadId: 'fc:m1', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex3_s2', fromPadId: 'esc:sig_m2', toPadId: 'fc:m2', color: 'green', awg: 28, preplaced: true },
      { id: 'ex3_s3', fromPadId: 'esc:sig_m3', toPadId: 'fc:m3', color: 'blue', awg: 28, preplaced: true },
      { id: 'ex3_s4', fromPadId: 'esc:sig_m4', toPadId: 'fc:m4', color: 'white', awg: 28, preplaced: true },
      // Hidden Fault: Motor 1 Phase A uses 28 AWG signal wire!
      { id: 'ex3_m1a', fromPadId: 'motor1:a', toPadId: 'esc:m1_a', color: 'orange', awg: 28, preplaced: true },
      { id: 'ex3_m1b', fromPadId: 'motor1:b', toPadId: 'esc:m1_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m1c', fromPadId: 'motor1:c', toPadId: 'esc:m1_c', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m2a', fromPadId: 'motor2:a', toPadId: 'esc:m2_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m2b', fromPadId: 'motor2:b', toPadId: 'esc:m2_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m2c', fromPadId: 'motor2:c', toPadId: 'esc:m2_c', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m3a', fromPadId: 'motor3:a', toPadId: 'esc:m3_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m3b', fromPadId: 'motor3:b', toPadId: 'esc:m3_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m3c', fromPadId: 'motor3:c', toPadId: 'esc:m3_c', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m4a', fromPadId: 'motor4:a', toPadId: 'esc:m4_a', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m4b', fromPadId: 'motor4:b', toPadId: 'esc:m4_b', color: 'orange', awg: 18, preplaced: true },
      { id: 'ex3_m4c', fromPadId: 'motor4:c', toPadId: 'esc:m4_c', color: 'orange', awg: 18, preplaced: true },
      // ELRS cleanly wired
      { id: 'ex3_e5v', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red', awg: 28, preplaced: true },
      { id: 'ex3_egnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', awg: 28, preplaced: true },
      { id: 'ex3_etx', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex3_erx', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', color: 'green', awg: 28, preplaced: true },
      // GPS UART good, I2C Compass swapped!
      { id: 'ex3_g5v', fromPadId: 'fc:5v_u2', toPadId: 'gps:5v', color: 'red', awg: 28, preplaced: true },
      { id: 'ex3_ggnd', fromPadId: 'fc:gnd_u2', toPadId: 'gps:gnd', color: 'black', awg: 28, preplaced: true },
      { id: 'ex3_gtx', fromPadId: 'fc:tx2', toPadId: 'gps:rx', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex3_grx', fromPadId: 'fc:rx2', toPadId: 'gps:tx', color: 'green', awg: 28, preplaced: true },
      { id: 'ex3_sda_bad', fromPadId: 'fc:sda', toPadId: 'gps:scl', color: 'blue', awg: 28, preplaced: true },
      { id: 'ex3_scl_bad', fromPadId: 'fc:scl', toPadId: 'gps:sda', color: 'white', awg: 28, preplaced: true },
      // Hidden Fault: Camera powered from 9V + CAM/VTX video swapped!
      { id: 'ex3_cam_9v', fromPadId: 'fc:9v', toPadId: 'camera:5v', color: 'red', awg: 28, preplaced: true },
      { id: 'ex3_cam_gnd', fromPadId: 'fc:gnd_cam', toPadId: 'camera:gnd', color: 'black', awg: 28, preplaced: true },
      { id: 'ex3_cam_vid', fromPadId: 'fc:vtx', toPadId: 'camera:vid', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex3_vtx_9v', fromPadId: 'fc:9v', toPadId: 'vtx:vcc', color: 'red', awg: 28, preplaced: true },
      { id: 'ex3_vtx_gnd', fromPadId: 'fc:gnd_vtx', toPadId: 'vtx:gnd', color: 'black', awg: 28, preplaced: true },
      { id: 'ex3_vtx_vid', fromPadId: 'fc:cam', toPadId: 'vtx:vid', color: 'yellow', awg: 28, preplaced: true },
      { id: 'ex3_vtx_sa', fromPadId: 'fc:tx_vtx', toPadId: 'vtx:sa', color: 'green', awg: 28, preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'ex3_6s_cap',
          label: 'Install 1000µF 35V Low-ESR Capacitor on 6S (25.2V) ESC bus',
          done: report.packCells === 6 && report.subsystems.capacitorFiltered,
        },
        {
          id: 'ex3_hw_repairs',
          label: 'Fix 9V Camera overvoltage, CAM/VTX swap, I2C swap & M1 18 AWG',
          done:
            report.faults.length === 0 &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'ex3_bf_all',
          label: 'Configure Betaflight Ports (ELRS/GPS/VTX SA), CRSF & ARM',
          done: report.subsystems.bfConfigComplete,
        },
        {
          id: 'ex3_live_6s',
          label: 'Power ON 6S cleanly with zero faults & zero magic smoke',
          done:
            report.powered &&
            report.packCells === 6 &&
            !telemetry.hadMagicSmoke &&
            report.faults.length === 0 &&
            report.subsystems.capacitorFiltered &&
            report.subsystems.readyForBenchHover &&
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.bfConfigComplete,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 750, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'MASTER 6S EXAM READY — Tap Submit Exam to claim your Certified 6S FPV Technician badge!'
          : 'Diagnose blindly with UT136B+, install 1000µF 35V Cap, repair wiring/AWG, and configure Betaflight.',
      };
    },
  },

  /* ===================== UNLOCKABLE MASTER BUILD REFERENCE ===================== */
  {
    id: 'ref-full-build',
    number: 98,
    difficulty: 'reference',
    title: 'Full Connection Sample (Master Reference)',
    subtitle: 'Complete Pre-Wired 13-Part Build + Pinout Chart for Real-Life Assembly',
    skillFocus: 'Real-World FPV Soldering & Build Blueprint',
    briefing:
      'Congratulations on completing every exercise! This pre-wired 3D Master Reference shows all 13 subsystems wired to real-world specs (including 1000µF 35V Cap, ESC T/C, CW/CCW motors, ELRS, M10 GPS+I2C, Analog Cam, 5.8GHz VTX+SmartAudio, and 9g Servo). Switch FC/GPS boards or 4S/6S anytime and open the Pinout Sheet while building your real drone!',
    realWorldTip:
      'Switch between SpeedyBee F405 V4, F405 WING APP, TBS Lucid H7 Wing, HGLRC M100, and Walksnail WS-M181 to inspect exact real-world pinouts in 3D or in the Master Pinout Table.',
    coinReward: 0,
    isReference: true,
    visibleComponents: [
      'battery',
      'cap',
      'esc',
      'fc',
      'motor1',
      'motor2',
      'motor3',
      'motor4',
      'elrs',
      'gps',
      'camera',
      'vtx',
      'servo',
    ],
    starterWires: FULL_BUILD_REFERENCE_WIRES,
    evaluate: (report) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'ref_pwr',
          label: 'Power Bus + 1000µF Cap + 8-Pin ESC Harness (V, G, S1–S4, T, C)',
          done:
            report.subsystems.fcPowered &&
            report.subsystems.capacitorFiltered &&
            report.subsystems.escSignalsReady &&
            report.subsystems.escTelemetryLinked &&
            report.subsystems.currentSensorLinked,
        },
        {
          id: 'ref_motors',
          label: '4× Brushless Motors (M1 CW · M2 CCW · M3 CCW · M4 CW)',
          done: report.subsystems.motorsReadyCount === 4,
        },
        {
          id: 'ref_radio_gps',
          label: 'ELRS 2.4GHz RX + M10 GPS & I2C Compass',
          done:
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'ref_fpv_servo',
          label: 'Analog Camera + 5.8G VTX (SmartAudio) + 9g PWM Servo',
          done:
            report.subsystems.analogFpvLive &&
            report.subsystems.vtxSmartAudioLinked &&
            report.subsystems.servoActive,
        },
      ];
      return {
        objectives,
        completed: false,
        stars: 0,
        coinsEarned: 0,
        summary: 'Master Build Reference — Power ON, Bind TX, or open the Pinout Sheet for real-life assembly!',
      };
    },
  },

  /* ===================== SANDBOX ===================== */
  {
    id: 'sandbox',
    number: 99,
    difficulty: 'sandbox',
    title: 'Free-Build Sandbox Bench',
    subtitle: 'All 13 Components Unlocked — Experiment with 4S/6S, Cap, AWG & Betaflight',
    skillFocus: 'Open Engineering & Fault Lab',
    briefing:
      'All 13 FPV components are on your bench (4S/6S LiPo, 1000µF 35V Low-ESR Cap, 55A ESC, FC, 4× Motors, ELRS, M10 GPS, 1200TVL Camera, 5.8GHz TX800 VTX, and 9g PWM Servo). Wire freely, switch FCs/GPS/6S, use the UT136B+ multimeter, or test 1A/2A Smoke Stopper trips!',
    realWorldTip:
      'Try switching to 6S (25.2V) without the 1000µF capacitor, or testing 1A vs. 2A Smoke Stopper limits while spinning motors!',
    coinReward: 0,
    isSandbox: true,
    visibleComponents: [
      'battery',
      'cap',
      'esc',
      'fc',
      'motor1',
      'motor2',
      'motor3',
      'motor4',
      'elrs',
      'gps',
      'camera',
      'vtx',
      'servo',
    ],
    starterWires: [],
    evaluate: (report) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'sb_esc',
          label: 'Power Bus (LiPo → ESC → FC) + 1000µF Cap',
          done: report.subsystems.batteryAttached && report.subsystems.fcPowered,
        },
        {
          id: 'sb_motors',
          label: `Motors Ready (${report.subsystems.motorsReadyCount}/4) + Signals`,
          done: report.subsystems.motorsReadyCount === 4 && report.subsystems.escSignalsReady,
        },
        {
          id: 'sb_elrs_gps',
          label: 'ELRS Telemetry + M10 GPS & Compass',
          done:
            report.subsystems.elrsLinked &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked,
        },
        {
          id: 'sb_fpv_servo',
          label: 'Analog Camera + 5.8G VTX + 9g PWM Servo',
          done: report.subsystems.analogFpvLive && report.subsystems.servoActive,
        },
      ];
      return {
        objectives,
        completed: false,
        stars: 0,
        coinsEarned: 0,
        summary: 'Sandbox Bench — experiment freely with all 13 FPV components!',
      };
    },
  },
];

export function getLevelById(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
