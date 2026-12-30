import type { ComponentId, SimulationReport, Wire } from '../sim/types';

/* Game — Exercise definitions, difficulty tiers, star scoring, and 18-item Bench Shop catalog
   Edit coin rewards, difficulty tier order, or pre-placed fault wires here.
   Every objective evaluates directly against SimulationReport so UI checklists
   and real-world electrical pass criteria stay strictly in sync. */

export type LevelDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert' | 'sandbox';

export const DIFFICULTY_META: Record<
  LevelDifficulty,
  { label: string; badgeClass: string; order: number }
> = {
  beginner: { label: 'Beginner', badgeClass: 'tier-beginner', order: 1 },
  intermediate: { label: 'Intermediate', badgeClass: 'tier-intermediate', order: 2 },
  advanced: { label: 'Advanced', badgeClass: 'tier-advanced', order: 3 },
  expert: { label: 'Expert', badgeClass: 'tier-expert', order: 4 },
  sandbox: { label: 'Sandbox', badgeClass: 'tier-sandbox', order: 5 },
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
  visibleComponents: ComponentId[];
  starterWires: Wire[];
  evaluate: (report: SimulationReport, telemetry: LevelSessionTelemetry) => LevelEvaluation;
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
    name: 'Excel Drafting Sheet',
    description: 'Clean flat light-grey spreadsheet drafting grid for maximum PCB and wire contrast.',
    cost: 0,
    value: '#e6ebf0',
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
    subtitle: '5V BEC Power + FC S9 PWM Output (Pan / Payload Drop)',
    skillFocus: '50Hz PWM Servo Control & 5V Rail Safety',
    briefing:
      'Wire the MG90S 9g Micro Servo to the Flight Controller: Servo 5V → FC 5V/4V5, Servo GND → FC G, and Servo PWM (Orange) → FC S9 timer output pad. Power on to watch the servo horn sweep!',
    realWorldTip:
      'Micro 9g servos run strictly on 4.8V–5.5V. Feeding 9V VTX BEC or 4S VBAT into a servo instantly burns its internal H-bridge driver.',
    coinReward: 200,
    visibleComponents: ['battery', 'esc', 'fc', 'servo'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'servo_pwr',
          label: 'Power 9g Servo from regulated 5V & G (never 9V/VBAT)',
          done: report.subsystems.servoPowered,
        },
        {
          id: 'servo_pwm',
          label: 'Route Servo PWM lead (Orange) → FC S9 pad',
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
          ? 'MG90S 9g Servo active and sweeping smoothly on FC S9 PWM output!'
          : 'Wire Servo 5V, GND, and PWM → FC S9, then energize the bench.',
      };
    },
  },

  /* ===================== ADVANCED (Levels 7–9) ===================== */
  {
    id: 'lvl-5-rescue',
    number: 7,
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
    number: 8,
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
    id: 'lvl-9-long-range',
    number: 9,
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

  /* ===================== EXPERT (Levels 10–12) ===================== */
  {
    id: 'lvl-6-master',
    number: 10,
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
    number: 11,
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
    number: 12,
    difficulty: 'expert',
    title: 'Master Certification: Multi-Fault Rescue',
    subtitle: 'Dead Short + Reverse Polarity + Overvoltage + Swapped Video/I2C/Servo',
    skillFocus: 'Zero-Smoke Master Technician Certification',
    briefing:
      'Final Certification Exam: this bench has 6 simultaneous catastrophic faults including a direct ESC power short, reversed VTX polarity, 16.8V VBAT on Servo, TX-to-TX ELRS, swapped I2C, and swapped CAM/VTX video! Run Continuity first, repair EVERY fault, and boot with ZERO magic smoke.',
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
          ? 'MASTER TECHNICIAN CERTIFIED! You defused a dead short, reversed VTX, VBAT-to-Servo overvoltage, and bus swaps with zero smoke!'
          : 'Run Continuity Check first, cut every faulty wire, and restore all subsystems cleanly.',
      };
    },
  },

  /* ===================== SANDBOX ===================== */
  {
    id: 'sandbox',
    number: 99,
    difficulty: 'sandbox',
    title: 'Free-Build Sandbox Bench',
    subtitle: 'All 12 Components Unlocked — Experiment & Test Faults Freely',
    skillFocus: 'Open Engineering & Fault Lab',
    briefing:
      'All 12 FPV components are on your bench (LiPo, 55A ESC, FC, 4× Motors, ELRS, M10 GPS, 1200TVL Camera, 5.8GHz TX800 VTX, and 9g PWM Servo). Wire freely, switch FCs/GPS, or test Smoke Stopper trips!',
    realWorldTip:
      'Try deliberately wiring a short or 9V-to-Camera fault with Smoke Stopper ON vs. OFF to see how a current limiter saves real hardware.',
    coinReward: 0,
    isSandbox: true,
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
    evaluate: (report) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'sb_esc',
          label: 'Power Bus (LiPo → ESC → FC)',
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
        summary: 'Sandbox Bench — experiment freely with all 12 FPV components!',
      };
    },
  },
];

export function getLevelById(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
