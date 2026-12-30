import type { ComponentId, SimulationReport, Wire } from '../sim/types';

/* Game — Exercise definitions, star scoring, and Bench Shop catalog
   Edit coin rewards, level order, or pre-placed fault wires here.
   Every objective evaluates directly against SimulationReport so UI checklists
   and real-world electrical pass criteria stay strictly in sync. */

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

export interface ShopItem {
  id: string;
  category: 'mat' | 'motors';
  name: string;
  description: string;
  cost: number;
  value: string;
}

export const SHOP_ITEMS: ShopItem[] = [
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
    id: 'mat_olive',
    category: 'mat',
    name: 'ESD Dark Charcoal Mat',
    description: 'Classic dark matte anti-static bench mat.',
    cost: 180,
    value: '#1c242e',
  },
  {
    id: 'motor_gunmetal',
    category: 'motors',
    name: 'Gunmetal 2306 Bells',
    description: 'Factory anodized titanium-grey motor bells.',
    cost: 0,
    value: '#475569',
  },
  {
    id: 'motor_amber',
    category: 'motors',
    name: 'Copper-Gold 2306 Bells',
    description: 'CNC anodized race gold/copper bells.',
    cost: 150,
    value: '#d97706',
  },
  {
    id: 'motor_crimson',
    category: 'motors',
    name: 'Freestyle Crimson Bells',
    description: 'Anodized race red freestyle motor bells.',
    cost: 220,
    value: '#dc2626',
  },
  {
    id: 'motor_teal',
    category: 'motors',
    name: 'Cyan Spec 2306 Bells',
    description: 'Precision teal-anodized competition bells.',
    cost: 300,
    value: '#0d9488',
  },
];

function computeStarsAndCoins(
  completed: boolean,
  baseCoins: number,
  report: SimulationReport,
  telemetry: LevelSessionTelemetry,
): { stars: 0 | 1 | 2 | 3; coinsEarned: number } {
  if (!completed) {
    return { stars: 0, coinsEarned: 0 };
  }
  let stars: 1 | 2 | 3 = 1;
  if (!telemetry.hadMagicSmoke && report.faults.length === 0) {
    stars = 2;
    if (telemetry.continuityChecked && report.smokeStopperEnabled) {
      stars = 3;
    }
  }
  const bonus = stars === 3 ? Math.round(baseCoins * 0.25) : 0;
  return { stars, coinsEarned: baseCoins + bonus };
}

/* Game — Baseline power harness reused by focused peripheral lessons */
const BASE_POWER_WIRES: Wire[] = [
  { id: 'pre_bat_pos', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', preplaced: true },
  { id: 'pre_bat_neg', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', preplaced: true },
  { id: 'pre_esc_vbat', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', preplaced: true },
  { id: 'pre_esc_gnd', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', preplaced: true },
];

export const LEVELS: LevelDef[] = [
  {
    id: 'lvl-1-power',
    number: 1,
    title: 'Power Bus & Smoke Stopper',
    subtitle: 'XT60 LiPo → 4-in-1 ESC → Flight Controller',
    skillFocus: 'Polarity discipline, continuity testing, safe first power-up',
    briefing:
      'Wire the 4S LiPo (LIPO+/LIPO-) to the 4-in-1 ESC (BAT+/BAT-), then route ESC VBAT and GND to the F7 Flight Controller. Run a Continuity Check before powering on with the Smoke Stopper!',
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
          label: 'Power FC: ESC VBAT → FC VBAT and ESC GND → FC GND',
          done: report.subsystems.fcPowered,
        },
        {
          id: 'continuity',
          label: 'Run Continuity Check (Multimeter)',
          done: telemetry.continuityChecked,
        },
        {
          id: 'power_clean',
          label: 'Power on safely with zero electrical faults',
          done: report.powered && report.subsystems.fcPowered && report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 100, report, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'Clean 4S power bus verified! FC 5V BEC is online with zero shorts.'
          : 'Complete the XT60 & FC power bus, run Continuity, then toggle Power On.',
      };
    },
  },
  {
    id: 'lvl-2-motors',
    number: 2,
    title: 'Brushless Motors & ESC Signals',
    subtitle: '4× 3-Phase Motors + DShot Signals (M1–M4)',
    skillFocus: 'Betaflight motor numbering & 3-phase brushless wiring',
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
          label: 'Map ESC signals S1–S4 → FC M1–M4 (1-to-1)',
          done: report.subsystems.escSignalsReady,
        },
        {
          id: 'motor_spin',
          label: 'Power on safely and spin all 4 motors cleanly',
          done:
            report.powered &&
            report.subsystems.motors.every((m) => m.spinning) &&
            report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 150, report, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'All 4 brushless motors spinning in Betaflight order (M1 CW, M2 CCW, M3 CCW, M4 CW)!'
          : 'Wire every motor 3-phase bank and match S1–S4 to FC M1–M4, then power on.',
      };
    },
  },
  {
    id: 'lvl-3-elrs',
    number: 3,
    title: 'ELRS Radio Link (UART1)',
    subtitle: '5V BEC Rail + TX ↔ RX Serial Crossover',
    skillFocus: 'Regulated 5V vs. VBAT safety and UART crossover convention',
    briefing:
      'Wire the ExpressLRS 2.4GHz Nano Receiver to FC UART1. Use the FC 5V pad (never VBAT!) and cross the serial lines: FC TX1 → ELRS RX, FC RX1 → ELRS TX.',
    realWorldTip:
      'UART serial is like speaking and listening: one board’s Transmit (TX) must talk into the other board’s Receive (RX). Connecting VBAT (16.8V) to a 5V ELRS receiver destroys it instantly.',
    coinReward: 150,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'elrs_power',
          label: 'Power ELRS from FC 5V & GND (never VBAT)',
          done: report.subsystems.elrsPowered,
        },
        {
          id: 'elrs_uart',
          label: 'Cross UART1: FC TX1 → ELRS RX and FC RX1 → ELRS TX',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'clean_link',
          label: 'Power on with active ELRS telemetry and zero faults',
          done: report.powered && report.subsystems.elrsLinked && report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 150, report, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'ELRS 2.4GHz telemetry link active on UART1!'
          : 'Connect 5V, GND, and crossed TX1/RX1 to the ELRS receiver, then power on.',
      };
    },
  },
  {
    id: 'lvl-4-gps',
    number: 4,
    title: 'M10 GPS & I2C Compass (UART2)',
    subtitle: 'UART Crossover vs. I2C Straight-Through',
    skillFocus: 'Dual-bus peripheral wiring (UART2 + I2C magnetometer)',
    briefing:
      'Wire the M10 GPS + Compass pod to the FC north bank: regulated 5V & GND, crossed UART2 (TX2→RX, RX2→TX), and straight-through I2C compass lines (SDA→SDA, SCL→SCL).',
    realWorldTip:
      'Beginners often cross SDA/SCL by mistake after learning UART! Remember: UART crosses (TX↔RX), while I2C is a shared bus wired straight-through (SDA↔SDA, SCL↔SCL).',
    coinReward: 200,
    visibleComponents: ['battery', 'esc', 'fc', 'gps'],
    starterWires: BASE_POWER_WIRES,
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'gps_power',
          label: 'Power M10 GPS from FC 5V & GND',
          done: report.subsystems.gpsPowered,
        },
        {
          id: 'gps_uart',
          label: 'Cross UART2: FC TX2 → GPS RX and FC RX2 → GPS TX',
          done: report.subsystems.gpsUartLinked,
        },
        {
          id: 'gps_i2c',
          label: 'Wire I2C straight-through: SDA → SDA and SCL → SCL',
          done: report.subsystems.compassLinked,
        },
        {
          id: 'gps_clean',
          label: 'Power on with GPS + Compass online and zero faults',
          done:
            report.powered &&
            report.subsystems.gpsUartLinked &&
            report.subsystems.compassLinked &&
            report.faults.length === 0,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 200, report, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'M10 GNSS & QMC5883L compass verified online with zero bus conflicts!'
          : 'Complete 5V/GND, crossed UART2, and straight-through I2C SDA/SCL, then power on.',
      };
    },
  },
  {
    id: 'lvl-5-rescue',
    number: 5,
    title: 'Fault Finder: Rescue the Bench',
    subtitle: 'Diagnose & Repair 4 Dangerous Wiring Faults',
    skillFocus: 'Continuity diagnostics, fault isolation, safe rework',
    briefing:
      'A pilot brought in a crashed build that won’t boot. DO NOT power on raw! Run Continuity Check, switch to Cut mode to strip the faulty wires (overvoltage, reversed polarity, UART TX-to-TX, and I2C swap), rewire cleanly, and verify power-up.',
    realWorldTip:
      'Never plug a battery into an unknown drone without first checking continuity and putting a Smoke Stopper inline. Inspect every wire color AND verify pad silkscreen labels.',
    coinReward: 250,
    visibleComponents: ['battery', 'esc', 'fc', 'elrs', 'gps'],
    starterWires: [
      // Good main ESC power
      { id: 'f_bat_pos', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', preplaced: true },
      { id: 'f_bat_neg', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', preplaced: true },
      { id: 'f_esc_vbat', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', preplaced: true },
      { id: 'f_esc_gnd', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', preplaced: true },
      // FAULT 1: ELRS 5V accidentally soldered to FC VBAT (16.8V overvoltage!)
      { id: 'f_bad_elrs_vbat', fromPadId: 'fc:vbat', toPadId: 'elrs:5v', color: 'red', preplaced: true },
      { id: 'f_elrs_gnd', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black', preplaced: true },
      // FAULT 2: ELRS UART wired TX->TX and RX->RX
      { id: 'f_bad_elrs_tx', fromPadId: 'fc:tx1', toPadId: 'elrs:tx', color: 'yellow', preplaced: true },
      { id: 'f_bad_elrs_rx', fromPadId: 'fc:rx1', toPadId: 'elrs:rx', color: 'green', preplaced: true },
      // FAULT 3: GPS polarity reversed (5V->GND, GND->5V)
      { id: 'f_bad_gps_5v', fromPadId: 'fc:5v_u2', toPadId: 'gps:gnd', color: 'red', preplaced: true },
      { id: 'f_bad_gps_gnd', fromPadId: 'fc:gnd_u2', toPadId: 'gps:5v', color: 'black', preplaced: true },
      // Good GPS UART
      { id: 'f_gps_tx', fromPadId: 'fc:tx2', toPadId: 'gps:rx', color: 'yellow', preplaced: true },
      { id: 'f_gps_rx', fromPadId: 'fc:rx2', toPadId: 'gps:tx', color: 'green', preplaced: true },
      // FAULT 4: I2C SDA/SCL swapped
      { id: 'f_bad_sda', fromPadId: 'fc:sda', toPadId: 'gps:scl', color: 'blue', preplaced: true },
      { id: 'f_bad_scl', fromPadId: 'fc:scl', toPadId: 'gps:sda', color: 'white', preplaced: true },
    ],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'check_cont',
          label: 'Diagnose with Continuity Check before energizing',
          done: telemetry.continuityChecked,
        },
        {
          id: 'clear_faults',
          label: `Eliminate all electrical faults (${report.faults.length} remaining)`,
          done: report.faults.length === 0,
        },
        {
          id: 'elrs_ok',
          label: 'Restore safe 5V power & UART1 link on ELRS',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'gps_ok',
          label: 'Restore GPS polarity, UART2, & I2C compass',
          done: report.subsystems.gpsUartLinked && report.subsystems.compassLinked,
        },
      ];
      const completed = report.powered && objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 250, report, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'Build rescued! All 4 wiring faults repaired and verified under power.'
          : 'Inspect faults, cut bad wires, rewire cleanly, and power on safely.',
      };
    },
  },
  {
    id: 'lvl-6-master',
    number: 6,
    title: 'Full 5" FPV Quad Master Build',
    subtitle: 'Complete Bare-Frame Wiring from Scratch',
    skillFocus: 'End-to-end real-world FPV drone wiring & bench commissioning',
    briefing:
      'Empty bench! Wire the complete 5-inch FPV drone from scratch: LiPo → ESC → FC, all 4 brushless 3-phase motors + S1–S4 signals, ELRS UART1, and M10 GPS + I2C Compass. Verify with Continuity + Smoke Stopper and spin up for bench hover!',
    realWorldTip:
      'Follow the real bench build sequence: 1) Solder ESC power & motors, 2) Continuity check, 3) Wire FC harness, 4) Wire ELRS & GPS peripherals, 5) Final Continuity Check + Smoke Stopper power-up!',
    coinReward: 350,
    visibleComponents: ['battery', 'esc', 'fc', 'motor1', 'motor2', 'motor3', 'motor4', 'elrs', 'gps'],
    starterWires: [],
    evaluate: (report, telemetry) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'pwr_bus',
          label: 'Wire LiPo → ESC → FC Power Bus',
          done: report.subsystems.fcPowered,
        },
        {
          id: 'all_motors',
          label: `Wire all 4 motors (3-phase + S1–S4) (${report.subsystems.motorsReadyCount}/4)`,
          done: report.subsystems.motorsReadyCount === 4 && report.subsystems.escSignalsReady,
        },
        {
          id: 'elrs_link',
          label: 'Wire ELRS Receiver (5V, GND, TX1↔RX, RX1↔TX)',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'gps_link',
          label: 'Wire M10 GPS + Compass (5V, GND, UART2, I2C)',
          done: report.subsystems.gpsUartLinked && report.subsystems.compassLinked,
        },
        {
          id: 'hover_ready',
          label: 'Pass Continuity Check & Bench Hover Power-Up',
          done: telemetry.continuityChecked && report.subsystems.readyForBenchHover,
        },
      ];
      const completed = objectives.every((o) => o.done);
      const { stars, coinsEarned } = computeStarsAndCoins(completed, 350, report, telemetry);
      return {
        objectives,
        completed,
        stars,
        coinsEarned,
        summary: completed
          ? 'MASTER BUILD COMPLETE! Ready for Betaflight config & maiden hover!'
          : 'Wire every subsystem cleanly, run Continuity, and power on to spin all 4 motors.',
      };
    },
  },
  {
    id: 'sandbox',
    number: 7,
    title: 'Free-Build Sandbox Bench',
    subtitle: 'Experiment Freely & Test Fault Scenarios',
    skillFocus: 'Open experimentation with live fault & smoke stopper physics',
    briefing:
      'Open electronics workbench with every FPV component available. Practice full wiring, toggle Spread/Stack view, or intentionally test shorts, reverse polarity, and overvoltage with and without the Smoke Stopper!',
    realWorldTip:
      'Try deliberately wiring a short with Smoke Stopper ON vs. OFF to see how a current limiter saves a $70 ESC on your real workbench.',
    coinReward: 0,
    isSandbox: true,
    visibleComponents: ['battery', 'esc', 'fc', 'motor1', 'motor2', 'motor3', 'motor4', 'elrs', 'gps'],
    starterWires: [],
    evaluate: (report) => {
      const objectives: ObjectiveCheck[] = [
        {
          id: 'sb_esc',
          label: 'Power Bus (LiPo → ESC → FC)',
          done: report.subsystems.fcPowered,
        },
        {
          id: 'sb_motors',
          label: `Motors Ready (${report.subsystems.motorsReadyCount}/4)`,
          done: report.subsystems.motorsReadyCount === 4 && report.subsystems.escSignalsReady,
        },
        {
          id: 'sb_elrs',
          label: 'ELRS Telemetry Link',
          done: report.subsystems.elrsLinked,
        },
        {
          id: 'sb_gps',
          label: 'GPS + Compass Link',
          done: report.subsystems.gpsUartLinked && report.subsystems.compassLinked,
        },
      ];
      return {
        objectives,
        completed: report.subsystems.readyForBenchHover,
        stars: 0,
        coinsEarned: 0,
        summary: report.subsystems.readyForBenchHover
          ? 'Sandbox quad fully wired and spinning cleanly!'
          : 'Free-build mode: wire, inspect, or test fault scenarios anytime.',
      };
    },
  },
];

export function getLevelById(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
