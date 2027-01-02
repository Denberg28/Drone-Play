import {
  ALL_PADS,
  BEC_5V_VOLTS,
  BEC_9V_VOLTS,
  createDefaultBetaflightConfig,
  DEFAULT_HARDWARE_SELECTION,
  FC_BOARD_PROFILES,
  getEffectivePadLabel,
  getPackFullVoltage,
  INTERNAL_BOARD_BRIDGES,
  PAD_BY_ID,
} from './hardwareCatalog';
import type {
  BetaflightConfig,
  ComponentId,
  ContinuityResult,
  DiagnosticFault,
  HardwareSelection,
  MotorStatus,
  MultimeterDialMode,
  MultimeterReading,
  PackCells,
  PadDef,
  RadioTxState,
  SimulationReport,
  SmokeStopperMode,
  Wire,
} from './types';

/* Sim — Disjoint-set netlist helper
   Groups pads connected by user wires and internal PCB copper planes into
   electrical nets so shorts, polarity swaps, and rail conflicts are detected
   regardless of multi-hop wiring paths. */
class NetUnionFind {
  private parent = new Map<string, string>();

  constructor(padIds: string[]) {
    for (const id of padIds) {
      this.parent.set(id, id);
    }
  }

  find(id: string): string {
    let curr = id;
    while (this.parent.get(curr) !== curr) {
      const next = this.parent.get(curr);
      if (!next) return curr;
      curr = next;
    }
    let node = id;
    while (node !== curr) {
      const next = this.parent.get(node)!;
      this.parent.set(node, curr);
      node = next;
    }
    return curr;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }

  connected(a: string, b: string): boolean {
    return this.find(a) === this.find(b);
  }

  getNetMembers(id: string): string[] {
    const root = this.find(id);
    const members: string[] = [];
    for (const padId of this.parent.keys()) {
      if (this.find(padId) === root) {
        members.push(padId);
      }
    }
    return members;
  }
}

function buildNetlist(wires: Wire[], includeInternalBridges = true): NetUnionFind {
  const uf = new NetUnionFind(ALL_PADS.map((p) => p.id));
  if (includeInternalBridges) {
    for (const [a, b] of INTERNAL_BOARD_BRIDGES) {
      uf.union(a, b);
    }
  }
  for (const w of wires) {
    if (PAD_BY_ID[w.fromPadId] && PAD_BY_ID[w.toPadId]) {
      uf.union(w.fromPadId, w.toPadId);
    }
  }
  return uf;
}

function findWiresTouchingPads(wires: Wire[], padIds: Set<string>): string[] {
  return wires
    .filter((w) => padIds.has(w.fromPadId) || padIds.has(w.toPadId))
    .map((w) => w.id);
}

function findWiresInNet(wires: Wire[], uf: NetUnionFind, anchorPadId: string): string[] {
  const root = uf.find(anchorPadId);
  return wires
    .filter((w) => uf.find(w.fromPadId) === root || uf.find(w.toPadId) === root)
    .map((w) => w.id);
}

function hasDirectWireBetweenNets(
  wires: Wire[],
  uf: NetUnionFind,
  padA: string,
  padB: string,
): boolean {
  return uf.connected(padA, padB) && wires.length > 0;
}

/* Sim — Pre-power Multimeter Continuity Test
   Simulates probing BAT+ vs BAT-, 9V vs GND, 5V/4V5 vs GND, and 3V3 vs GND
   in diode/continuity mode BEFORE connecting live LiPo power. */
export function runContinuityCheck(wires: Wire[]): ContinuityResult {
  const uf = buildNetlist(wires, true);

  const batteryMainShort = uf.connected('battery:pos', 'battery:neg');
  const escPowerShort = uf.connected('esc:bat_pos', 'esc:bat_neg');
  const capPowerShort = uf.connected('cap:pos', 'cap:neg');
  const fcPowerShort = uf.connected('fc:vbat', 'fc:gnd');
  const bec5vShort = uf.connected('fc:5v_u1', 'fc:gnd');
  const bec9vShort = uf.connected('fc:9v', 'fc:gnd');
  const bec3v3Short = uf.connected('fc:3v3', 'fc:gnd');
  const vbatTo5vShort =
    uf.connected('esc:bat_pos', 'fc:5v_u1') ||
    uf.connected('battery:pos', 'fc:5v_u1') ||
    uf.connected('fc:vbat', 'fc:5v_u1');
  const rail9vTo5vShort = uf.connected('fc:9v', 'fc:5v_u1');
  const highTo3v3Short =
    uf.connected('fc:5v_u1', 'fc:3v3') ||
    uf.connected('fc:9v', 'fc:3v3') ||
    uf.connected('fc:vbat', 'fc:3v3') ||
    uf.connected('esc:bat_pos', 'fc:3v3');
  const reversedBattery =
    uf.connected('battery:pos', 'esc:bat_neg') ||
    uf.connected('battery:neg', 'esc:bat_pos') ||
    uf.connected('battery:pos', 'fc:gnd') ||
    uf.connected('battery:neg', 'fc:vbat');
  const reversedCap =
    uf.connected('cap:pos', 'esc:bat_neg') ||
    uf.connected('cap:pos', 'fc:gnd') ||
    uf.connected('cap:pos', 'battery:neg') ||
    uf.connected('cap:neg', 'esc:bat_pos') ||
    uf.connected('cap:neg', 'fc:vbat') ||
    uf.connected('cap:neg', 'battery:pos');

  if (batteryMainShort || escPowerShort || fcPowerShort || capPowerShort) {
    return {
      passed: false,
      resistanceLabel: '0.2 Ω (DEAD SHORT)',
      beepAlarm: true,
      summary: 'CONTINUITY ALARM! VBAT/BAT+ is shorted directly to GND/BAT-. Do NOT plug in the LiPo.',
      shortedPadIds: ['esc:bat_pos', 'esc:bat_neg', 'battery:pos', 'battery:neg'],
    };
  }

  if (reversedBattery || reversedCap) {
    return {
      passed: false,
      resistanceLabel: 'REVERSE DIODE (0.4V)',
      beepAlarm: true,
      summary: reversedCap
        ? 'CAPACITOR POLARITY ALARM! Low-ESR 1000µF CAP+ / CAP− stripe is wired backwards — it will pop on power!'
        : 'POLARITY ALARM! Battery + and - are reversed into the ESC/FC power pads. Swap before powering!',
      shortedPadIds: reversedCap
        ? ['cap:pos', 'cap:neg', 'esc:bat_pos', 'esc:bat_neg']
        : ['battery:pos', 'battery:neg', 'esc:bat_pos', 'esc:bat_neg'],
    };
  }

  if (bec5vShort) {
    return {
      passed: false,
      resistanceLabel: '0.5 Ω (5V/4V5 SHORT)',
      beepAlarm: true,
      summary: '5V/4V5 RAIL SHORT! Regulated 5V/4V5 pad is bridged to GND. Check ELRS/GPS/Camera/Servo power wires.',
      shortedPadIds: ['fc:5v_u1', 'fc:gnd'],
    };
  }

  if (bec9vShort) {
    return {
      passed: false,
      resistanceLabel: '0.4 Ω (9V BEC SHORT)',
      beepAlarm: true,
      summary: '9V BEC SHORT! The 9V VTX rail is shorted directly to GND.',
      shortedPadIds: ['fc:9v', 'fc:gnd'],
    };
  }

  if (bec3v3Short) {
    return {
      passed: false,
      resistanceLabel: '0.6 Ω (3.3V MCU SHORT)',
      beepAlarm: true,
      summary: '3.3V RAIL SHORT! The STM32 3V3 rail is shorted directly to GND.',
      shortedPadIds: ['fc:3v3', 'fc:gnd'],
    };
  }

  if (vbatTo5vShort || rail9vTo5vShort || highTo3v3Short) {
    return {
      passed: false,
      resistanceLabel: highTo3v3Short
        ? '0.3 Ω (HIGH→3V3)'
        : vbatTo5vShort
          ? '0.3 Ω (VBAT→5V)'
          : '0.4 Ω (9V→5V)',
      beepAlarm: true,
      summary: highTo3v3Short
        ? '3.3V RAIL BRIDGE! Higher voltage (5V/9V/VBAT) is bridged to the 3V3 STM32 rail — instant MCU failure!'
        : vbatTo5vShort
          ? 'RAIL BRIDGE! High-voltage VBAT is bridged to the 5V/4V5 rail. Disconnect immediately!'
          : 'RAIL BRIDGE! The 9V VTX BEC is bridged to the 5V/4V5 rail. Disconnect before powering!',
      shortedPadIds: highTo3v3Short
        ? ['fc:3v3', 'fc:5v_u1']
        : vbatTo5vShort
          ? ['fc:5v_u1', 'fc:vbat', 'esc:bat_pos']
          : ['fc:9v', 'fc:5v_u1'],
    };
  }

  return {
    passed: true,
    resistanceLabel: 'OL (Open / Capacitor Charge)',
    beepAlarm: false,
    summary: 'Continuity clear: no dead short across BAT+/BAT-, 9V/GND, 5V/GND, or 3V3/GND. Safe to test with Smoke Stopper.',
    shortedPadIds: [],
  };
}

function isPowerRailPad(pad: PadDef | undefined): boolean {
  if (!pad) return false;
  return (
    pad.role === 'BAT_POS' ||
    pad.role === 'CAP_POS' ||
    pad.role === 'VBAT_IN' ||
    pad.role === 'VBAT_OUT' ||
    pad.role === 'PWR_9V_OUT' ||
    pad.role === 'PWR_9V_IN' ||
    pad.role === 'PWR_5V_OUT' ||
    pad.role === 'PWR_5V_IN' ||
    pad.role === 'PWR_3V3_OUT'
  );
}

function isGroundPad(pad: PadDef | undefined): boolean {
  if (!pad) return false;
  return pad.role === 'BAT_NEG' || pad.role === 'CAP_NEG' || pad.role === 'GND';
}

function isSameMotorStatorPair(padA: PadDef | undefined, padB: PadDef | undefined): boolean {
  if (!padA || !padB) return false;
  return (
    padA.id !== padB.id &&
    padA.role === 'MOTOR_PHASE_MOTOR' &&
    padB.role === 'MOTOR_PHASE_MOTOR' &&
    padA.componentId === padB.componentId
  );
}

function getPadVoltagePotential(
  padId: string,
  uf: NetUnionFind,
  report: SimulationReport,
  packVolts: number,
): number | null {
  const isCleanLive = report.powered && !report.smokeStopperTripped && !report.magicSmoke;

  // Battery terminal itself always has pack full voltage (16.80V 4S or 25.20V 6S) unless dead-shorted
  if (uf.connected(padId, 'battery:pos') && !uf.connected('battery:pos', 'battery:neg')) {
    if (isCleanLive || padId === 'battery:pos') {
      return packVolts;
    }
  }
  if (uf.connected(padId, 'battery:neg') || uf.connected(padId, 'esc:bat_neg') || uf.connected(padId, 'fc:gnd')) {
    return 0;
  }

  if (!isCleanLive) return null;

  if (report.subsystems.escPowered && (uf.connected(padId, 'esc:bat_pos') || uf.connected(padId, 'fc:vbat'))) {
    return packVolts;
  }
  if (report.subsystems.fcPowered) {
    if (uf.connected(padId, 'fc:9v')) return BEC_9V_VOLTS;
    if (uf.connected(padId, 'fc:5v_u1')) return BEC_5V_VOLTS;
    if (uf.connected(padId, 'fc:3v3')) return 3.3;
    const pad = PAD_BY_ID[padId];
    if (
      pad &&
      (pad.role === 'UART_TX' ||
        pad.role === 'UART_RX' ||
        pad.role === 'I2C_SDA' ||
        pad.role === 'I2C_SCL')
    ) {
      return 3.3;
    }
  }
  return null;
}

/* Sim — Authentic UNI-T UT136B+ Digital Multimeter Dual-Probe Measurement
   Evaluates Red (+) and Black (-) probe tips across any two solder pads in
   DC Voltage (V⎓), Continuity (<50Ω buzzer), Resistance (Ω), or Diode (▶|) mode. */
export function measureWithMultimeter(
  wires: Wire[],
  options: {
    dialMode: MultimeterDialMode;
    redPadId: string | null;
    blackPadId: string | null;
    powered: boolean;
    usbConnected?: boolean;
    smokeStopperEnabled: boolean;
    smokeStopperMode?: SmokeStopperMode;
    packCells?: PackCells;
    betaflightConfig?: BetaflightConfig;
    hardware?: HardwareSelection;
  },
): MultimeterReading {
  const { dialMode, redPadId, blackPadId, powered, smokeStopperEnabled } = options;
  const packCells: PackCells = options.packCells ?? 4;
  const packVolts = getPackFullVoltage(packCells);
  const hardware = options.hardware ?? DEFAULT_HARDWARE_SELECTION;
  const padTag = (id: string) => {
    const p = PAD_BY_ID[id];
    const lbl = getEffectivePadLabel(id, hardware);
    return p ? `${p.componentId.toUpperCase()} ${lbl}` : id;
  };

  if (dialMode === 'OFF') {
    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: '',
      lcdUnit: '',
      lcdModeTag: 'OFF',
      beep: 'none',
      status: 'off',
      detail: 'Meter OFF — rotate dial to 🔊 Continuity, Ω, ▶| Diode, or V⎓ DC.',
      verifiesSafePowerBus: false,
    };
  }

  const modeTagMap: Record<Exclude<MultimeterDialMode, 'OFF'>, string> = {
    VDC: 'DC AUTO',
    CONT: '🔊 CONT',
    OHM: 'Ω AUTO',
    DIODE: '▶| DIODE',
  };

  if (!redPadId || !blackPadId) {
    const idleReading =
      dialMode === 'VDC'
        ? { lcdPrimary: '0.00', lcdUnit: 'V' }
        : dialMode === 'OHM'
          ? { lcdPrimary: 'OL', lcdUnit: 'MΩ' }
          : dialMode === 'DIODE'
            ? { lcdPrimary: 'OL', lcdUnit: 'V' }
            : { lcdPrimary: 'OL', lcdUnit: 'Ω' };

    const prompt = !redPadId && !blackPadId
      ? 'Tap a pad to place Red (+) probe, then tap a second pad for Black (−).'
      : redPadId
        ? `Red (+) on ${padTag(redPadId)} — now tap a pad for Black (−) probe.`
        : `Black (−) on ${padTag(blackPadId!)} — now tap a pad for Red (+) probe.`;

    return {
      dialMode,
      redPadId,
      blackPadId,
      ...idleReading,
      lcdModeTag: modeTagMap[dialMode],
      beep: 'none',
      status: 'open',
      detail: prompt,
      verifiesSafePowerBus: false,
    };
  }

  const uf = buildNetlist(wires, true);
  const report = simulateCircuit(wires, {
    powered,
    usbConnected: options.usbConnected,
    smokeStopperEnabled,
    smokeStopperMode: options.smokeStopperMode,
    packCells,
    betaflightConfig: options.betaflightConfig,
    hardware,
  });
  const redPad = PAD_BY_ID[redPadId];
  const blackPad = PAD_BY_ID[blackPadId];
  const redName = padTag(redPadId);
  const blackName = padTag(blackPadId);
  const sameNet = uf.connected(redPadId, blackPadId);

  const vRed = getPadVoltagePotential(redPadId, uf, report, packVolts);
  const vBlack = getPadVoltagePotential(blackPadId, uf, report, packVolts);

  // 1. DC Voltage Mode (V⎓)
  if (dialMode === 'VDC') {
    if (vRed === null || vBlack === null) {
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '0.00',
        lcdUnit: 'V',
        lcdModeTag: 'DC AUTO',
        beep: 'none',
        status: 'open',
        detail: powered
          ? `0.00V between ${redName} (+) and ${blackName} (−) — rail unpowered or floating.`
          : `0.00V (Bench OFF) — power ON (or probe LIPO+ / LIPO− directly) to measure live DC rails.`,
        verifiesSafePowerBus: false,
      };
    }

    const diff = vRed - vBlack;
    const formatted = Math.abs(diff) < 0.005 ? '0.00' : diff.toFixed(2);
    const reversedLeads = diff < -0.05;
    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: formatted,
      lcdUnit: 'V',
      lcdModeTag: 'DC AUTO',
      beep: 'none',
      status: reversedLeads ? 'warning' : 'ok',
      detail: reversedLeads
        ? `${formatted}V — Minus sign shows reversed polarity: Red (+) is on ${redName} and Black (−) is on ${blackName}!`
        : `${formatted}V DC measured from ${redName} (+) to ${blackName} (−).`,
      verifiesSafePowerBus: false,
    };
  }

  // Real-world meter safety guard: Never test Continuity / Ohms / Diode across a live energized circuit!
  const isProbingLiveBattery =
    (vRed !== null && vBlack !== null && Math.abs(vRed - vBlack) >= 1.0) ||
    (powered && !report.smokeStopperTripped && (report.subsystems.escPowered || report.subsystems.fcPowered));

  if (isProbingLiveBattery) {
    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: 'LIVE!',
      lcdUnit: 'V',
      lcdModeTag: modeTagMap[dialMode],
      beep: 'warning',
      status: 'danger',
      detail: `DANGER! Cut LiPo power (or switch dial to V⎓ DC) — never use Continuity / Ω / Diode on an energized ${packCells}S circuit!`,
      verifiesSafePowerBus: false,
    };
  }

  const isPowerVsGndPair =
    (isPowerRailPad(redPad) && isGroundPad(blackPad)) ||
    (isGroundPad(redPad) && isPowerRailPad(blackPad));
  const isDistinctRailConflict =
    isPowerRailPad(redPad) &&
    isPowerRailPad(blackPad) &&
    redPad?.role !== blackPad?.role;
  const isStatorPair = isSameMotorStatorPair(redPad, blackPad);

  // 2. Continuity Buzzer Mode (🔊 < 50 Ω)
  if (dialMode === 'CONT') {
    if (sameNet) {
      const isBadShort = isPowerVsGndPair || isDistinctRailConflict;
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '0.2',
        lcdUnit: 'Ω',
        lcdModeTag: '🔊 CONT',
        beep: 'continuous',
        status: isBadShort ? 'danger' : 'continuity',
        detail: isBadShort
          ? `DEAD SHORT (0.2 Ω)! Continuous UT136B+ buzzer between ${redName} and ${blackName} — DO NOT plug in LiPo!`
          : `CONTINUITY BEEP (0.2 Ω) — solid low-resistance connection between ${redName} and ${blackName}.`,
        verifiesSafePowerBus: false,
      };
    }

    if (isStatorPair) {
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '0.3',
        lcdUnit: 'Ω',
        lcdModeTag: '🔊 CONT',
        beep: 'continuous',
        status: 'continuity',
        detail: `Motor stator winding continuity (0.3 Ω) — healthy copper coil between ${redName} and ${blackName}!`,
        verifiesSafePowerBus: false,
      };
    }

    if (isPowerVsGndPair) {
      const cleanBus = runContinuityCheck(wires).passed;
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: 'OL',
        lcdUnit: 'Ω',
        lcdModeTag: '🔊 CONT',
        beep: 'cap_chirp',
        status: 'ok',
        detail: cleanBus
          ? `Cap charge chirp → OL! No dead short between ${redName} and ${blackName} — safe to test with Smoke Stopper.`
          : `No direct short between ${redName} and ${blackName}, but another power rail has a short — inspect all rails!`,
        verifiesSafePowerBus: cleanBus,
      };
    }

    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: 'OL',
      lcdUnit: 'Ω',
      lcdModeTag: '🔊 CONT',
      beep: 'none',
      status: 'open',
      detail: `OL (Open Loop) — no electrical continuity between ${redName} and ${blackName}.`,
      verifiesSafePowerBus: false,
    };
  }

  // 3. Resistance Mode (Ω AUTO)
  if (dialMode === 'OHM') {
    if (sameNet) {
      const isBadShort = isPowerVsGndPair || isDistinctRailConflict;
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '0.2',
        lcdUnit: 'Ω',
        lcdModeTag: 'Ω AUTO',
        beep: 'none',
        status: isBadShort ? 'danger' : 'continuity',
        detail: isBadShort
          ? `0.2 Ω DEAD SHORT between ${redName} and ${blackName}! Remove bridging wire before powering.`
          : `0.2 Ω — direct copper/wire continuity between ${redName} and ${blackName}.`,
        verifiesSafePowerBus: false,
      };
    }

    if (isStatorPair) {
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '0.3',
        lcdUnit: 'Ω',
        lcdModeTag: 'Ω AUTO',
        beep: 'none',
        status: 'ok',
        detail: `0.3 Ω phase-to-phase — healthy 2306 brushless motor stator winding.`,
        verifiesSafePowerBus: false,
      };
    }

    const isI2cPullup =
      ((redPad?.role === 'I2C_SDA' || redPad?.role === 'I2C_SCL') &&
        (blackPad?.role === 'PWR_3V3_OUT' || blackPad?.role === 'PWR_5V_OUT')) ||
      ((blackPad?.role === 'I2C_SDA' || blackPad?.role === 'I2C_SCL') &&
        (redPad?.role === 'PWR_3V3_OUT' || redPad?.role === 'PWR_5V_OUT'));
    if (isI2cPullup) {
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '4.70',
        lcdUnit: 'kΩ',
        lcdModeTag: 'Ω AUTO',
        beep: 'none',
        status: 'ok',
        detail: `4.70 kΩ — normal on-board I2C bus pull-up resistance.`,
        verifiesSafePowerBus: false,
      };
    }

    if (isPowerVsGndPair) {
      const cleanBus = runContinuityCheck(wires).passed;
      return {
        dialMode,
        redPadId,
        blackPadId,
        lcdPrimary: '12.4',
        lcdUnit: 'kΩ',
        lcdModeTag: 'Ω AUTO',
        beep: 'none',
        status: 'ok',
        detail: `12.4 kΩ — healthy high-impedance power rail between ${redName} and ${blackName} (no short).`,
        verifiesSafePowerBus: cleanBus,
      };
    }

    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: 'OL',
      lcdUnit: 'MΩ',
      lcdModeTag: 'Ω AUTO',
      beep: 'none',
      status: 'open',
      detail: `OL (> 40 MΩ) — open circuit between ${redName} and ${blackName}.`,
      verifiesSafePowerBus: false,
    };
  }

  // 4. Diode Drop Mode (▶|)
  if (sameNet) {
    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: '0.000',
      lcdUnit: 'V',
      lcdModeTag: '▶| DIODE',
      beep: 'continuous',
      status: isPowerVsGndPair || isDistinctRailConflict ? 'danger' : 'continuity',
      detail: `0.000V — zero-volt direct short / trace between ${redName} and ${blackName}.`,
      verifiesSafePowerBus: false,
    };
  }

  if (isPowerVsGndPair) {
    const cleanBus = runContinuityCheck(wires).passed;
    // Reverse-probe (Red + on GND, Black - on VBAT/5V/9V) forward-biases ESC MOSFET / TVS body diodes (~0.48V)!
    const forwardBodyDiode = isGroundPad(redPad) && isPowerRailPad(blackPad);
    return {
      dialMode,
      redPadId,
      blackPadId,
      lcdPrimary: forwardBodyDiode ? '0.482' : 'OL',
      lcdUnit: 'V',
      lcdModeTag: '▶| DIODE',
      beep: 'none',
      status: 'ok',
      detail: forwardBodyDiode
        ? `0.482V forward drop — healthy ESC MOSFET / TVS body diode (Red + on GND, Black − on rail).`
        : `OL (Reverse blocking) — normal healthy power rail; swap ± leads to check 0.48V body-diode drop.`,
      verifiesSafePowerBus: cleanBus,
    };
  }

  return {
    dialMode,
    redPadId,
    blackPadId,
    lcdPrimary: 'OL',
    lcdUnit: 'V',
    lcdModeTag: '▶| DIODE',
    beep: 'none',
    status: 'open',
    detail: `OL — no semiconductor junction between ${redName} and ${blackName}.`,
    verifiesSafePowerBus: false,
  };
}

/* Sim — Full FPV Electrical & Fault Simulation
   Evaluates all wires against real-world FPV drone electrical rules and active
   board/GPS profiles, returning structured faults, subsystem state, and motor spin state. */
export function simulateCircuit(
  wires: Wire[],
  options: {
    powered: boolean;
    usbConnected?: boolean;
    smokeStopperEnabled: boolean;
    smokeStopperMode?: SmokeStopperMode;
    packCells?: PackCells;
    betaflightConfig?: BetaflightConfig;
    hardware?: HardwareSelection;
    txState?: Partial<RadioTxState>;
    bfMotorTestValues?: Partial<Record<1 | 2 | 3 | 4, number>>;
    mspActive?: boolean;
    cliActive?: boolean;
  },
): SimulationReport {
  const { powered } = options;
  const usbConnected = Boolean(options.usbConnected);
  const packCells: PackCells = options.packCells ?? 4;
  const packVolts = getPackFullVoltage(packCells);
  const explicitStopperMode = options.smokeStopperMode;
  const smokeStopperMode: SmokeStopperMode =
    explicitStopperMode ?? (options.smokeStopperEnabled ? '2a' : 'off');
  const smokeStopperEnabled = smokeStopperMode !== 'off';
  const hardware = options.hardware ?? DEFAULT_HARDWARE_SELECTION;
  const fcProfile = FC_BOARD_PROFILES[hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
  const bf: BetaflightConfig =
    options.betaflightConfig ?? createDefaultBetaflightConfig(hardware.fcBoardId, true);
  const padLabel = (id: string) => getEffectivePadLabel(id, hardware);

  const uf = buildNetlist(wires, true);
  const faults: DiagnosticFault[] = [];
  const addedFaultIds = new Set<string>();

  const pushFault = (fault: DiagnosticFault) => {
    if (addedFaultIds.has(fault.id)) return;
    addedFaultIds.add(fault.id);
    faults.push(fault);
  };

  // 1. Direct Battery / Power Rail Short Circuits
  if (uf.connected('battery:pos', 'battery:neg')) {
    pushFault({
      id: 'short:battery_main',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: 'Direct Battery Short (LIPO+ to LIPO-)',
      detail: 'Battery positive is electrically shorted to battery negative. Unprotected LiPo current would exceed 100A and melt leads.',
      fixHint: 'Remove the wire bridging LIPO+/BAT+ to LIPO-/BAT-/GND.',
      affectedPadIds: ['battery:pos', 'battery:neg'],
      affectedWireIds: findWiresInNet(wires, uf, 'battery:pos'),
      affectedComponents: ['battery', 'esc'],
    });
  }

  if (uf.connected('esc:bat_pos', 'esc:bat_neg') && !uf.connected('battery:pos', 'battery:neg')) {
    pushFault({
      id: 'short:esc_power',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: 'ESC Power Short (BAT+ to BAT-)',
      detail: 'The 4-in-1 ESC positive and ground pads are bridged together.',
      fixHint: 'Cut the wire connecting BAT+/VBAT to BAT-/GND.',
      affectedPadIds: ['esc:bat_pos', 'esc:bat_neg'],
      affectedWireIds: findWiresInNet(wires, uf, 'esc:bat_pos'),
      affectedComponents: ['esc'],
    });
  }

  if (uf.connected('cap:pos', 'cap:neg') && !uf.connected('esc:bat_pos', 'esc:bat_neg')) {
    pushFault({
      id: 'short:cap_legs',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: 'Low-ESR Capacitor Leads Shorted (CAP+ to CAP−)',
      detail: 'The 1000µF 35V electrolytic capacitor positive and negative leads are bridged directly together.',
      fixHint: 'Wire CAP+ strictly to ESC BAT+ and CAP− (white stripe) strictly to ESC BAT−.',
      affectedPadIds: ['cap:pos', 'cap:neg'],
      affectedWireIds: findWiresInNet(wires, uf, 'cap:pos'),
      affectedComponents: ['cap', 'esc'],
    });
  }

  if (uf.connected('fc:vbat', 'fc:gnd')) {
    pushFault({
      id: 'short:fc_vbat_gnd',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: `${fcProfile.shortName} Power Short (${padLabel('fc:vbat')} to GND)`,
      detail: `FC ${padLabel('fc:vbat')} pad is directly connected to the FC ground plane.`,
      fixHint: `Ensure FC ${padLabel('fc:vbat')} only connects to ESC VBAT/BAT+, and GND only connects to ESC GND/BAT-.`,
      affectedPadIds: ['fc:vbat', 'fc:gnd'],
      affectedWireIds: findWiresInNet(wires, uf, 'fc:vbat'),
      affectedComponents: ['fc'],
    });
  }

  if (uf.connected('fc:5v_u1', 'fc:gnd')) {
    pushFault({
      id: 'short:fc_5v_gnd',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: '5V / 4V5 BEC Rail Shorted to Ground',
      detail: 'The FC regulated 5V/4V5 supply is shorted directly to GND, overloading the onboard BEC regulator.',
      fixHint: 'Check 5V/4V5 and GND wires going to ELRS and GPS for accidental bridges.',
      affectedPadIds: ['fc:5v_u1', 'fc:5v_u2', 'fc:gnd'],
      affectedWireIds: findWiresInNet(wires, uf, 'fc:5v_u1'),
      affectedComponents: ['fc'],
    });
  }

  if (uf.connected('fc:9v', 'fc:gnd')) {
    pushFault({
      id: 'short:fc_9v_gnd',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: '9V VTX BEC Rail Shorted to Ground',
      detail: 'The onboard 9V VTX regulator output is shorted directly to GND.',
      fixHint: 'Cut the wire connecting FC 9V to GND.',
      affectedPadIds: ['fc:9v', 'fc:gnd'],
      affectedWireIds: findWiresInNet(wires, uf, 'fc:9v'),
      affectedComponents: ['fc'],
    });
  }

  if (uf.connected('fc:3v3', 'fc:gnd')) {
    pushFault({
      id: 'short:fc_3v3_gnd',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: '3.3V STM32 Rail Shorted to Ground',
      detail: 'The onboard 3.3V MCU logic regulator (3V3) is shorted directly to GND.',
      fixHint: 'Cut the wire bridging FC 3V3 to GND.',
      affectedPadIds: ['fc:3v3', 'fc:gnd'],
      affectedWireIds: findWiresInNet(wires, uf, 'fc:3v3'),
      affectedComponents: ['fc'],
    });
  }

  // 2. Reverse Polarity Checks (Main Battery, Low-ESR Capacitor, ESC->FC, ELRS, GPS)
  const batReversedOnEsc =
    (uf.connected('battery:pos', 'esc:bat_neg') || uf.connected('battery:neg', 'esc:bat_pos')) &&
    !uf.connected('battery:pos', 'battery:neg');

  if (batReversedOnEsc) {
    pushFault({
      id: 'polarity:battery_esc',
      code: 'REVERSE_POLARITY',
      severity: 'critical',
      title: 'Reverse Battery Polarity on ESC',
      detail: 'LIPO+ is routed to BAT-/GND or LIPO- is routed to BAT+. Reverse LiPo polarity instantly destroys ESC MOSFETs.',
      fixHint: 'Wire LIPO+ (Red) strictly to ESC BAT+, and LIPO- (Black) strictly to ESC BAT-.',
      affectedPadIds: ['battery:pos', 'battery:neg', 'esc:bat_pos', 'esc:bat_neg'],
      affectedWireIds: findWiresTouchingPads(
        wires,
        new Set(['battery:pos', 'battery:neg', 'esc:bat_pos', 'esc:bat_neg']),
      ),
      affectedComponents: ['battery', 'esc'],
    });
  }

  const capReversed =
    (uf.connected('cap:pos', 'esc:bat_neg') ||
      uf.connected('cap:pos', 'fc:gnd') ||
      uf.connected('cap:pos', 'battery:neg') ||
      uf.connected('cap:neg', 'esc:bat_pos') ||
      uf.connected('cap:neg', 'fc:vbat') ||
      uf.connected('cap:neg', 'battery:pos')) &&
    !uf.connected('esc:bat_pos', 'esc:bat_neg') &&
    !uf.connected('cap:pos', 'cap:neg');

  if (capReversed) {
    pushFault({
      id: 'polarity:cap',
      code: 'REVERSE_POLARITY',
      severity: 'critical',
      title: 'Reverse Polarity on 1000µF 35V Electrolytic Capacitor',
      detail: 'Electrolytic capacitors are strictly polarized! Reversing CAP+ and CAP− (white stripe) boils the electrolyte and violently pops the canister.',
      fixHint: 'Connect CAP+ (Red) → ESC BAT+, and CAP− (white stripe, Black) → ESC BAT−.',
      affectedPadIds: ['cap:pos', 'cap:neg', 'esc:bat_pos', 'esc:bat_neg'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['cap:pos', 'cap:neg'])),
      affectedComponents: ['cap'],
    });
  }

  const escToFcReversed =
    (uf.connected('esc:vbat_out', 'fc:gnd') || uf.connected('esc:gnd_out', 'fc:vbat')) &&
    !uf.connected('esc:bat_pos', 'esc:bat_neg') &&
    !uf.connected('fc:vbat', 'fc:gnd');

  if (escToFcReversed) {
    pushFault({
      id: 'polarity:esc_fc',
      code: 'REVERSE_POLARITY',
      severity: 'critical',
      title: 'Reverse Polarity Between ESC and FC',
      detail: `ESC VBAT is wired to FC GND or ESC GND is wired to FC ${padLabel('fc:vbat')}.`,
      fixHint: `Connect ESC VBAT → FC ${padLabel('fc:vbat')} (Red) and ESC GND → FC GND (Black).`,
      affectedPadIds: ['esc:vbat_out', 'esc:gnd_out', 'fc:vbat', 'fc:gnd'],
      affectedWireIds: findWiresTouchingPads(
        wires,
        new Set(['esc:vbat_out', 'esc:gnd_out', 'fc:vbat', 'fc:gnd']),
      ),
      affectedComponents: ['esc', 'fc'],
    });
  }

  checkPeripheralPolarity(wires, uf, 'elrs', 'ELRS Receiver', 'elrs:5v', 'elrs:gnd', padLabel('fc:5v_u1'), pushFault);
  checkPeripheralPolarity(wires, uf, 'gps', 'M10 GPS Module', 'gps:5v', 'gps:gnd', padLabel('fc:5v_u2'), pushFault);
  checkPeripheralPolarity(wires, uf, 'camera', 'Analog FPV Camera', 'camera:5v', 'camera:gnd', padLabel('fc:5v_cam'), pushFault);
  checkPeripheralPolarity(wires, uf, 'servo', '9g PWM Servo', 'servo:5v', 'servo:gnd', padLabel('fc:5v_cam'), pushFault);

  // VTX 9V/VBAT Reverse Polarity Check
  const vtxSwappedPosToGnd = uf.connected('vtx:vcc', 'fc:gnd') || uf.connected('vtx:vcc', 'esc:bat_neg');
  const vtxSwappedGndToPos =
    uf.connected('vtx:gnd', 'fc:9v') ||
    uf.connected('vtx:gnd', 'fc:vbat') ||
    uf.connected('vtx:gnd', 'fc:5v_u1');
  if ((vtxSwappedPosToGnd || vtxSwappedGndToPos) && !uf.connected('fc:9v', 'fc:gnd') && !uf.connected('fc:vbat', 'fc:gnd')) {
    pushFault({
      id: 'polarity:vtx',
      code: 'REVERSE_POLARITY',
      severity: 'critical',
      title: 'Reverse Power Polarity on 5.8GHz VTX',
      detail: 'VTX 9V/VCC and GND are reversed. Reversing power into a 5.8GHz VTX instantly destroys its buck regulator and RF PA.',
      fixHint: 'Wire FC 9V (Red) → VTX 9V and FC G (Black) → VTX GND.',
      affectedPadIds: ['vtx:vcc', 'vtx:gnd'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['vtx:vcc', 'vtx:gnd'])),
      affectedComponents: ['vtx'],
    });
  }

  // 3. Overvoltage Checks (4S/6S VBAT, 9V VTX BEC, or 5V routed to 3.3V MCU rail)
  const highVoltagePads = ['battery:pos', 'esc:bat_pos', 'esc:vbat_out', 'fc:vbat'];
  const highVoltageRoots = new Set(highVoltagePads.map((id) => uf.find(id)));
  const rail9vRoot = uf.find('fc:9v');
  const rail5vRoot = uf.find('fc:5v_u1');
  const rail3v3Root = uf.find('fc:3v3');
  const batPosRoot = uf.find('battery:pos');

  for (const pad of ALL_PADS) {
    const padRoot = uf.find(pad.id);
    if (pad.maxVoltage < packVolts && highVoltageRoots.has(padRoot)) {
      const isLiveBat = padRoot === batPosRoot;
      pushFault({
        id: `overvoltage:${pad.id}`,
        code: 'OVERVOLTAGE',
        severity: 'critical',
        title: `Overvoltage on ${pad.componentId.toUpperCase()} ${padLabel(pad.id)} (${packVolts}V → ${pad.maxVoltage}V max)`,
        detail: `${pad.componentId.toUpperCase()} pad ${padLabel(pad.id)} is rated for max ${pad.maxVoltage}V, but it is connected to the ${packCells}S VBAT rail (${packVolts}V)${isLiveBat ? ' — instant magic smoke!' : '.'}`,
        fixHint: `Disconnect ${padLabel(pad.id)} from VBAT/BAT+ and route it to a regulated 5V/4V5 or matching logic pad.`,
        affectedPadIds: [pad.id],
        affectedWireIds: findWiresTouchingPads(wires, new Set([pad.id])),
        affectedComponents: [pad.componentId],
      });
    } else if (pad.id !== 'fc:9v' && pad.maxVoltage < BEC_9V_VOLTS && padRoot === rail9vRoot) {
      pushFault({
        id: `overvoltage9v:${pad.id}`,
        code: 'OVERVOLTAGE',
        severity: 'critical',
        title: `9V VTX Rail Overvoltage on ${pad.componentId.toUpperCase()} ${padLabel(pad.id)} (${BEC_9V_VOLTS}V → ${pad.maxVoltage}V max)`,
        detail: `${pad.componentId.toUpperCase()} pad ${padLabel(pad.id)} is rated for ${pad.maxVoltage}V max, but it is wired to the 9V VTX BEC pad — this destroys 5V Camera, Servo, GPS, ELRS & 3.3V MCU circuits!`,
        fixHint: `Move ${pad.componentId.toUpperCase()} ${padLabel(pad.id)} off the 9V VTX pad and onto a regulated 5V/4V5 pad.`,
        affectedPadIds: [pad.id, 'fc:9v'],
        affectedWireIds: findWiresTouchingPads(wires, new Set([pad.id, 'fc:9v'])),
        affectedComponents: [pad.componentId],
      });
    } else if (pad.maxVoltage < BEC_5V_VOLTS && padRoot === rail5vRoot) {
      pushFault({
        id: `overvoltage5v:${pad.id}`,
        code: 'OVERVOLTAGE',
        severity: 'critical',
        title: `5V Overvoltage on 3.3V Rail (${pad.componentId.toUpperCase()} ${padLabel(pad.id)})`,
        detail: `The 3.3V STM32 logic pad (${padLabel(pad.id)}, max 3.6V) is bridged to the 5V BEC rail — this burns the Flight Controller MCU!`,
        fixHint: 'Cut the wire connecting 3V3 to any 5V/4V5 pad immediately.',
        affectedPadIds: [pad.id, 'fc:5v_u1'],
        affectedWireIds: findWiresTouchingPads(wires, new Set([pad.id])),
        affectedComponents: [pad.componentId, 'fc'],
      });
    } else if (pad.role === 'PWR_5V_IN' && padRoot === rail3v3Root) {
      pushFault({
        id: `undervoltage3v3:${pad.id}`,
        code: 'SIGNAL_MISMATCH',
        severity: 'warning',
        title: `${pad.componentId.toUpperCase()} 5V Power Wired to 3V3 Rail`,
        detail: `${pad.componentId.toUpperCase()} requires a regulated 5V/4V5 BEC supply; the 3.3V MCU rail (300mA max) cannot power 5V servos, receivers, GPS, or cameras and can brown out the STM32.`,
        fixHint: `Move ${pad.componentId.toUpperCase()} 5V (Red) from 3V3 to any FC 5V or 4V5 pad.`,
        affectedPadIds: [pad.id, 'fc:3v3'],
        affectedWireIds: findWiresTouchingPads(wires, new Set([pad.id, 'fc:3v3'])),
        affectedComponents: [pad.componentId, 'fc'],
      });
    }
  }

  // 3b. Wire Gauge (AWG) Ampacity Safety Checks
  const heavyPowerPads = new Set(['battery:pos', 'battery:neg', 'esc:bat_pos', 'esc:bat_neg']);
  for (const w of wires) {
    if (w.awg === undefined) continue;
    const touchesMainBat = heavyPowerPads.has(w.fromPadId) || heavyPowerPads.has(w.toPadId);
    const pFrom = PAD_BY_ID[w.fromPadId];
    const pTo = PAD_BY_ID[w.toPadId];
    const touchesMotorPhase =
      pFrom?.role === 'MOTOR_PHASE_MOTOR' ||
      pFrom?.role === 'MOTOR_PHASE_ESC' ||
      pTo?.role === 'MOTOR_PHASE_MOTOR' ||
      pTo?.role === 'MOTOR_PHASE_ESC';

    if (touchesMainBat && w.awg === 28) {
      pushFault({
        id: `awg:undersized_power_${w.id}`,
        code: 'WIRE_UNDERSIZED',
        severity: 'critical',
        title: `28 AWG Signal Wire Used on Main Battery Bus (${padLabel(w.fromPadId)} → ${padLabel(w.toPadId)})`,
        detail: '28 AWG silicone wire is only rated for ~2A! Using thin signal wire on the XT60 / ESC main battery leads melts insulation and ignites under load.',
        fixHint: 'Delete this 28 AWG wire, select 12 AWG heavy power gauge, and re-route the main LiPo lead.',
        affectedPadIds: [w.fromPadId, w.toPadId],
        affectedWireIds: [w.id],
        affectedComponents: ['battery', 'esc'],
      });
    } else if (touchesMotorPhase && w.awg === 28) {
      pushFault({
        id: `awg:undersized_motor_${w.id}`,
        code: 'WIRE_UNDERSIZED',
        severity: 'warning',
        title: `28 AWG Undersized Wire on Brushless Motor Phase (${padLabel(w.fromPadId)} → ${padLabel(w.toPadId)})`,
        detail: '5-inch 2306 brushless motor phases draw 25–45A bursts; 28 AWG signal wire will overheat and desolder mid-flight.',
        fixHint: 'Replace this motor phase wire using 18 AWG (Motor gauge) or 12 AWG.',
        affectedPadIds: [w.fromPadId, w.toPadId],
        affectedWireIds: [w.id],
        affectedComponents: [pFrom?.componentId ?? 'esc'],
      });
    }
  }

  // 4. UART Crossover Checks (TX must go to RX; RX must go to TX) + ELRS-on-SBUS Check
  checkUartPair(
    wires,
    uf,
    'fc:tx1',
    'fc:rx1',
    'elrs:tx',
    'elrs:rx',
    'elrs',
    `ELRS (${fcProfile.elrsUartLabel})`,
    padLabel,
    pushFault,
  );
  checkUartPair(
    wires,
    uf,
    'fc:tx2',
    'fc:rx2',
    'gps:tx',
    'gps:rx',
    'gps',
    `GPS (${fcProfile.gpsUartLabel})`,
    padLabel,
    pushFault,
  );
  checkGenericTxTxRxRx(wires, uf, padLabel, pushFault);

  if (uf.connected('elrs:tx', 'fc:sbus_top') || uf.connected('elrs:rx', 'fc:sbus_top')) {
    pushFault({
      id: 'elrs:on_sbus',
      code: 'UART_CROSSOVER_ERROR',
      severity: 'warning',
      title: 'ELRS Receiver Wired to Inverted SBUS Pad',
      detail: 'ExpressLRS uses full-duplex CRSF serial telemetry (UART TX↔RX), NOT an inverted single-wire SBUS pad.',
      fixHint: `Wire ELRS TX → FC ${padLabel('fc:rx1')} and ELRS RX → FC ${padLabel('fc:tx1')}.`,
      affectedPadIds: ['elrs:tx', 'elrs:rx', 'fc:sbus_top'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['fc:sbus_top', 'fc:sbus_bot'])),
      affectedComponents: ['elrs', 'fc'],
    });
  }

  // 5. I2C Compass Checks (Straight-through: SDA->SDA, SCL->SCL)
  if (uf.connected('fc:sda', 'gps:scl') || uf.connected('fc:scl', 'gps:sda')) {
    pushFault({
      id: 'i2c:swapped',
      code: 'I2C_SWAP_ERROR',
      severity: 'warning',
      title: 'I2C Compass Lines Swapped (SDA ↔ SCL)',
      detail: 'Unlike UART, I2C uses shared clock (SCL) and data (SDA) lines and must be wired straight-through.',
      fixHint: 'Connect FC SDA → GPS SDA (Blue) and FC SCL → GPS SCL (White).',
      affectedPadIds: ['fc:sda', 'fc:scl', 'gps:sda', 'gps:scl'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['fc:sda', 'fc:scl', 'gps:sda', 'gps:scl'])),
      affectedComponents: ['fc', 'gps'],
    });
  }

  // 5b. Analog FPV Video OSD Routing Checks (Camera VID -> FC CAM; VTX VID -> FC VTX; VTX SA -> FC TX)
  if (uf.connected('camera:vid', 'fc:vtx')) {
    pushFault({
      id: 'video:cam_to_vtx_pad',
      code: 'VIDEO_SIGNAL_ERROR',
      severity: 'warning',
      title: 'Camera VID Wired to FC VTX Output Instead of CAM',
      detail: 'Analog camera video must enter the FC OSD chip on CAM, and exit on VTX to the transmitter.',
      fixHint: 'Move Camera VID (Yellow) to FC CAM, and connect VTX VID to FC VTX.',
      affectedPadIds: ['camera:vid', 'fc:vtx', 'fc:cam'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['camera:vid', 'fc:vtx'])),
      affectedComponents: ['camera', 'fc'],
    });
  }

  if (uf.connected('vtx:vid', 'fc:cam')) {
    pushFault({
      id: 'video:vtx_to_cam_pad',
      code: 'VIDEO_SIGNAL_ERROR',
      severity: 'warning',
      title: 'VTX VID Wired to FC CAM Input Instead of VTX',
      detail: 'The 5.8GHz VTX needs the Betaflight OSD output from FC VTX, not the camera input pad CAM.',
      fixHint: 'Move VTX VID (Yellow) to FC VTX, and wire Camera VID to FC CAM.',
      affectedPadIds: ['vtx:vid', 'fc:cam', 'fc:vtx'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['vtx:vid', 'fc:cam'])),
      affectedComponents: ['vtx', 'fc'],
    });
  }

  const wrongSaRxPads = ['fc:rx1', 'fc:rx2', 'fc:rx_vtx', 'fc:r3', 'fc:r5', 'fc:tel'];
  const hitWrongSaRx = wrongSaRxPads.find((rxId) => uf.connected('vtx:sa', rxId));
  if (hitWrongSaRx) {
    pushFault({
      id: 'vtx:sa_on_rx',
      code: 'VTX_CONTROL_ERROR',
      severity: 'warning',
      title: `VTX SmartAudio Wired to RX Pad (${padLabel(hitWrongSaRx)})`,
      detail: 'IRC Tramp / SmartAudio is a single-wire half-duplex protocol driven from an FC UART TX pad (e.g. T1 or T3), never an RX pad.',
      fixHint: `Move VTX SA (Green) to FC ${padLabel('fc:tx_vtx')} (TX pad).`,
      affectedPadIds: ['vtx:sa', hitWrongSaRx],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['vtx:sa', hitWrongSaRx])),
      affectedComponents: ['vtx', 'fc'],
    });
  }

  // 5c. 9g PWM Servo Signal Routing Check (Accepts dedicated S9 and remappable M5–M8 timer outputs)
  const validServoOutputIds = new Set(['fc:s9', 'fc:m5', 'fc:m6', 'fc:m7', 'fc:m8']);
  const servoPwmMembers = uf.getNetMembers('servo:pwm');
  for (const memberId of servoPwmMembers) {
    if (memberId === 'servo:pwm' || validServoOutputIds.has(memberId)) continue;
    const mp = PAD_BY_ID[memberId];
    if (!mp) continue;
    const isIncompatibleSignal =
      mp.role === 'UART_TX' ||
      mp.role === 'UART_RX' ||
      mp.role === 'I2C_SDA' ||
      mp.role === 'I2C_SCL' ||
      mp.role === 'VIDEO_CAM_IN' ||
      mp.role === 'VIDEO_VTX_OUT' ||
      mp.role === 'MOTOR_SIG_OUT' ||
      mp.role === 'LED_STRIP' ||
      mp.role === 'ESC_TELEM_IN' ||
      mp.role === 'ESC_TELEM_OUT' ||
      mp.role === 'CURRENT_SENS_IN' ||
      mp.role === 'CURRENT_SENS_OUT' ||
      mp.role === 'CAM_CTRL' ||
      mp.role === 'BUZZER_POS' ||
      mp.role === 'BUZZER_NEG' ||
      mp.role === 'SBUS_IN' ||
      mp.role === 'PWR_3V3_OUT';

    if (isIncompatibleSignal) {
      let specificReason = `A 50Hz PWM servo requires a dedicated servo timer output (${padLabel('fc:s9')} or remapped M5–M8), not ${padLabel(memberId)}.`;
      if (mp.role === 'LED_STRIP') {
        specificReason = `${padLabel(memberId)} is an 800kHz WS2812B RGB LED strip data pad, NOT a 50Hz PWM servo output.`;
      } else if (mp.role === 'ESC_TELEM_IN' || mp.role === 'ESC_TELEM_OUT') {
        specificReason = `${padLabel(memberId)} is ESC Telemetry (UART5 RX), NOT a 50Hz PWM servo output.`;
      } else if (mp.role === 'CURRENT_SENS_IN' || mp.role === 'CURRENT_SENS_OUT') {
        specificReason = `${padLabel(memberId)} is the ESC Current Sensor analog ADC input, NOT a PWM servo output.`;
      } else if (mp.role === 'CAM_CTRL') {
        specificReason = `${padLabel(memberId)} is analog Camera OSD Joystick Control, NOT a PWM servo output.`;
      } else if (mp.role === 'BUZZER_POS' || mp.role === 'BUZZER_NEG') {
        specificReason = `${padLabel(memberId)} is an active piezo buzzer output, NOT a 50Hz PWM servo signal.`;
      } else if (mp.role === 'SBUS_IN') {
        specificReason = `${padLabel(memberId)} is an inverted SBUS receiver input, NOT a PWM servo output.`;
      }
      pushFault({
        id: `servo:wrong_signal_${memberId}`,
        code: 'SIGNAL_MISMATCH',
        severity: 'warning',
        title: `Servo PWM Wired to Incompatible Pad (${padLabel(memberId)})`,
        detail: specificReason,
        fixHint: `Move Servo PWM (Orange) to FC ${padLabel('fc:s9')} (or remapped M5–M8).`,
        affectedPadIds: ['servo:pwm', memberId],
        affectedWireIds: findWiresTouchingPads(wires, new Set(['servo:pwm', memberId])),
        affectedComponents: ['servo', 'fc'],
      });
    }
  }

  // 5d. ESC Telemetry (T) & Current Sensor (C) Swap Check
  if (uf.connected('esc:tel', 'fc:curr') || uf.connected('esc:curr', 'fc:tel')) {
    pushFault({
      id: 'esc:tel_curr_swap',
      code: 'SIGNAL_MISMATCH',
      severity: 'warning',
      title: 'ESC Telemetry (T) & Current Sensor (C) Swapped',
      detail: 'ESC T (digital UART telemetry) and ESC C (analog current sensor ADC) are crossed on the 8-pin harness.',
      fixHint: `Wire ESC T → FC ${padLabel('fc:tel')} and ESC C → FC ${padLabel('fc:curr')}.`,
      affectedPadIds: ['esc:tel', 'esc:curr', 'fc:tel', 'fc:curr'],
      affectedWireIds: findWiresTouchingPads(wires, new Set(['esc:tel', 'esc:curr', 'fc:tel', 'fc:curr'])),
      affectedComponents: ['esc', 'fc'],
    });
  }

  // 6. ESC <-> FC Motor Signal Mapping Checks (S1->M1 .. S4->M4)
  for (let m = 1 as 1 | 2 | 3 | 4; m <= 4; m = (m + 1) as 1 | 2 | 3 | 4) {
    const fcSigId = `fc:m${m}`;
    for (let other = 1 as 1 | 2 | 3 | 4; other <= 4; other = (other + 1) as 1 | 2 | 3 | 4) {
      if (other === m) continue;
      const wrongEscSig = `esc:sig_m${other}`;
      if (uf.connected(fcSigId, wrongEscSig)) {
        pushFault({
          id: `signal:mismatch_m${m}_s${other}`,
          code: 'SIGNAL_MISMATCH',
          severity: 'warning',
          title: `Motor Signal Mismatch (FC ${padLabel(fcSigId)} → ESC S${other})`,
          detail: `FC motor output ${padLabel(fcSigId)} is wired to ESC signal input S${other}. On takeoff, the quad will flip violently.`,
          fixHint: `Match channels 1-to-1: wire FC ${padLabel(fcSigId)} → ESC S${m}.`,
          affectedPadIds: [fcSigId, wrongEscSig],
          affectedWireIds: findWiresTouchingPads(wires, new Set([fcSigId, wrongEscSig])),
          affectedComponents: ['fc', 'esc'],
        });
      }
    }
  }

  // 7. Brushless 3-Phase Motor Wiring & Betaflight Props-In / Props-Out / Software Reversal Checks
  const motorStatuses: MotorStatus[] = [];
  const standardDirs: Record<1 | 2 | 3 | 4, 'CW' | 'CCW'> = {
    1: 'CW',
    2: 'CCW',
    3: 'CCW',
    4: 'CW',
  };
  const expectedDirs: Record<1 | 2 | 3 | 4, 'CW' | 'CCW'> = bf.propsOut
    ? { 1: 'CCW', 2: 'CW', 3: 'CW', 4: 'CCW' }
    : standardDirs;

  for (let m = 1 as 1 | 2 | 3 | 4; m <= 4; m = (m + 1) as 1 | 2 | 3 | 4) {
    const compId = `motor${m}` as ComponentId;
    const motorPads = [`${compId}:a`, `${compId}:b`, `${compId}:c`];
    const escBankPads = [`esc:m${m}_a`, `esc:m${m}_b`, `esc:m${m}_c`];
    let motorFaulted = false;

    for (const mp of motorPads) {
      if (uf.connected(mp, 'esc:bat_pos') || uf.connected(mp, 'esc:bat_neg') || uf.connected(mp, 'fc:gnd')) {
        motorFaulted = true;
        pushFault({
          id: `motor:power_short_${mp}`,
          code: 'SHORT_CIRCUIT',
          severity: 'critical',
          title: `Motor ${m} Phase Shorted to Power Rail`,
          detail: `Phase pad ${PAD_BY_ID[mp].label} is connected directly to battery VBAT or GND instead of an ESC 3-phase bridge pad.`,
          fixHint: `Disconnect ${PAD_BY_ID[mp].label} from VBAT/GND and wire it to ESC M${m}A, M${m}B, or M${m}C.`,
          affectedPadIds: [mp],
          affectedWireIds: findWiresTouchingPads(wires, new Set([mp])),
          affectedComponents: [compId, 'esc'],
        });
      }
    }

    const phaseRoots = new Set(motorPads.map((p) => uf.find(p)));
    if (phaseRoots.size < 3) {
      motorFaulted = true;
      pushFault({
        id: `motor:phase_short_${m}`,
        code: 'MOTOR_PHASE_ERROR',
        severity: 'critical',
        title: `Motor ${m} Phases Shorted Together`,
        detail: `Two or more phase leads on Motor ${m} share the same electrical net, causing an ESC phase-to-phase short.`,
        fixHint: `Wire each Motor ${m} phase lead (A, B, C) to its own separate ESC M${m} pad.`,
        affectedPadIds: motorPads,
        affectedWireIds: findWiresTouchingPads(wires, new Set(motorPads)),
        affectedComponents: [compId, 'esc'],
      });
    }

    for (const mp of motorPads) {
      const members = uf.getNetMembers(mp);
      for (const memberId of members) {
        const memberPad = PAD_BY_ID[memberId];
        if (
          memberPad &&
          memberPad.role === 'MOTOR_PHASE_ESC' &&
          memberPad.motorIndex &&
          memberPad.motorIndex !== m
        ) {
          motorFaulted = true;
          pushFault({
            id: `motor:cross_bank_${m}_${memberPad.motorIndex}`,
            code: 'MOTOR_PHASE_ERROR',
            severity: 'warning',
            title: `Motor ${m} Wired to Wrong ESC Bank (M${memberPad.motorIndex})`,
            detail: `Motor ${m} lead ${PAD_BY_ID[mp].label} is soldered to ESC bank M${memberPad.motorIndex}.`,
            fixHint: `Keep all 3 Motor ${m} leads on ESC pads M${m}A, M${m}B, and M${m}C.`,
            affectedPadIds: [mp, memberId],
            affectedWireIds: findWiresTouchingPads(wires, new Set([mp, memberId])),
            affectedComponents: [compId, 'esc'],
          });
        }
      }
    }

    const matchedEscPads = new Set<string>();
    const phaseEscIndex: number[] = [-1, -1, -1];
    for (let i = 0; i < motorPads.length; i++) {
      const mp = motorPads[i];
      for (let j = 0; j < escBankPads.length; j++) {
        const ep = escBankPads[j];
        if (uf.connected(mp, ep)) {
          matchedEscPads.add(ep);
          if (phaseEscIndex[i] === -1) {
            phaseEscIndex[i] = j;
          }
        }
      }
    }
    const phasesConnected = motorFaulted ? 0 : matchedEscPads.size;
    const softwareReversed = Boolean(bf.motorReversed[m]);
    let actualDirection: 'CW' | 'CCW' | null = null;
    let directionReversed = false;
    if (phasesConnected === 3 && !motorFaulted && phaseEscIndex.every((idx) => idx >= 0)) {
      // 3-phase brushless permutation parity combined with Betaflight / BLHeli_S software reversal:
      // Even inversions (A-B-C, B-C-A, C-A-B) => standard hardware spin; odd inversions => hardware reversed.
      // Software motor reversal flips spin in firmware without resoldering wires!
      const [pA, pB, pC] = phaseEscIndex;
      const inversions = (pA > pB ? 1 : 0) + (pA > pC ? 1 : 0) + (pB > pC ? 1 : 0);
      const hardwareReversed = inversions % 2 === 1;
      const flipFromStandard = hardwareReversed !== softwareReversed;
      actualDirection = flipFromStandard
        ? standardDirs[m] === 'CW'
          ? 'CCW'
          : 'CW'
        : standardDirs[m];
      directionReversed = actualDirection !== expectedDirs[m];
    }

    if (phasesConnected > 0 && phasesConnected < 3 && !motorFaulted) {
      pushFault({
        id: `motor:partial_${m}`,
        code: 'MOTOR_PHASE_ERROR',
        severity: 'warning',
        title: `Motor ${m} Incomplete (${phasesConnected}/3 Phases Wired)`,
        detail: `A brushless 3-phase motor needs all 3 phase wires connected to ESC M${m}A/B/C; with missing phases it will stutter and overheat.`,
        fixHint: `Connect the remaining ${3 - phasesConnected} phase wire(s) on Motor ${m}.`,
        affectedPadIds: [...motorPads, ...escBankPads],
        affectedWireIds: findWiresTouchingPads(wires, new Set(motorPads)),
        affectedComponents: [compId],
      });
    }

    const signalConnected =
      hasDirectWireBetweenNets(wires, uf, `fc:m${m}`, `esc:sig_m${m}`) &&
      !faults.some((f) => f.affectedPadIds.includes(`fc:m${m}`) && f.code !== 'MOTOR_PHASE_ERROR');

    motorStatuses.push({
      motorIndex: m,
      componentId: compId,
      phasesConnected,
      signalConnected,
      expectedDirection: expectedDirs[m],
      actualDirection,
      directionReversed,
      softwareReversed,
      spinning: false,
      faulted: motorFaulted,
    });
  }

  // 8. Missing Ground Return & 6S Low-ESR Capacitor Warnings
  const batteryPosOnEsc = uf.connected('battery:pos', 'esc:bat_pos');
  const batteryNegOnEsc = uf.connected('battery:neg', 'esc:bat_neg');
  const batteryAttached = batteryPosOnEsc && batteryNegOnEsc;
  const capacitorFiltered =
    uf.connected('cap:pos', 'esc:bat_pos') &&
    uf.connected('cap:neg', 'esc:bat_neg') &&
    !faults.some((f) => f.affectedComponents.includes('cap'));

  if (packCells === 6 && batteryAttached && !capacitorFiltered) {
    pushFault({
      id: 'cap:missing_on_6s',
      code: 'CAPACITOR_MISSING',
      severity: 'warning',
      title: '6S LiPo Running Without Low-ESR 1000µF 35V Capacitor',
      detail: '6S packs (25.2V) generate >35V active-braking voltage spikes on ESC pads that fry gyro/BEC regulators and inject heavy FPV video noise.',
      fixHint: 'Solder CAP+ (Red) → ESC BAT+ and CAP− (white stripe, Black) → ESC BAT−.',
      affectedPadIds: ['cap:pos', 'cap:neg', 'esc:bat_pos', 'esc:bat_neg'],
      affectedWireIds: [],
      affectedComponents: ['cap', 'esc'],
    });
  }

  const hasCriticalFault = faults.some((f) => f.severity === 'critical');

  if (uf.connected('esc:vbat_out', 'fc:vbat') && !uf.connected('esc:gnd_out', 'fc:gnd')) {
    pushFault({
      id: 'ground:fc_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: 'Flight Controller Missing Ground Reference',
      detail: `FC ${padLabel('fc:vbat')} is connected, but FC GND is not connected to ESC GND/BAT-. No current return path exists.`,
      fixHint: 'Connect ESC GND → FC GND (Black wire).',
      affectedPadIds: ['esc:gnd_out', 'fc:gnd'],
      affectedWireIds: [],
      affectedComponents: ['fc'],
    });
  }

  if (
    (uf.connected('fc:5v_u1', 'elrs:5v') || uf.connected('fc:tx1', 'elrs:rx')) &&
    !uf.connected('fc:gnd', 'elrs:gnd')
  ) {
    pushFault({
      id: 'ground:elrs_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: 'ELRS Receiver Missing Ground Wire',
      detail: 'ELRS has power or UART wires connected, but no GND return to the Flight Controller.',
      fixHint: 'Connect FC GND → ELRS GND (Black wire).',
      affectedPadIds: ['fc:gnd_u1', 'elrs:gnd'],
      affectedWireIds: [],
      affectedComponents: ['elrs'],
    });
  }

  if (
    (uf.connected('fc:5v_u2', 'gps:5v') || uf.connected('fc:tx2', 'gps:rx')) &&
    !uf.connected('fc:gnd', 'gps:gnd')
  ) {
    pushFault({
      id: 'ground:gps_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: 'GPS Module Missing Ground Wire',
      detail: 'GPS has power or UART/I2C wires connected, but no GND return to the Flight Controller.',
      fixHint: 'Connect FC GND → GPS GND (Black wire).',
      affectedPadIds: ['fc:gnd_u2', 'gps:gnd'],
      affectedWireIds: [],
      affectedComponents: ['gps'],
    });
  }

  if (
    (uf.connected('fc:5v_cam', 'camera:5v') || uf.connected('fc:cam', 'camera:vid')) &&
    !uf.connected('fc:gnd', 'camera:gnd')
  ) {
    pushFault({
      id: 'ground:camera_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: 'FPV Camera Missing Ground Wire',
      detail: 'Analog camera has 5V or VID wired, but no GND reference to the FC (causes rolling video noise or no image).',
      fixHint: 'Connect FC G → Camera GND (Black wire).',
      affectedPadIds: ['fc:gnd_cam', 'camera:gnd'],
      affectedWireIds: [],
      affectedComponents: ['camera'],
    });
  }

  if (
    (uf.connected('fc:9v', 'vtx:vcc') || uf.connected('fc:vbat', 'vtx:vcc') || uf.connected('fc:vtx', 'vtx:vid')) &&
    !uf.connected('fc:gnd', 'vtx:gnd')
  ) {
    pushFault({
      id: 'ground:vtx_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: '5.8GHz VTX Missing Ground Wire',
      detail: 'VTX has power or video wired, but no GND return path to the FC.',
      fixHint: 'Connect FC G → VTX GND (Black wire).',
      affectedPadIds: ['fc:gnd_vtx', 'vtx:gnd'],
      affectedWireIds: [],
      affectedComponents: ['vtx'],
    });
  }

  const servoSignalAnyValid =
    uf.connected('servo:pwm', 'fc:s9') ||
    uf.connected('servo:pwm', 'fc:m5') ||
    uf.connected('servo:pwm', 'fc:m6') ||
    uf.connected('servo:pwm', 'fc:m7') ||
    uf.connected('servo:pwm', 'fc:m8');

  if (
    (uf.connected('fc:5v_cam', 'servo:5v') || servoSignalAnyValid) &&
    !uf.connected('fc:gnd', 'servo:gnd')
  ) {
    pushFault({
      id: 'ground:servo_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: '9g Servo Missing Ground Wire',
      detail: 'PWM servo has 5V or PWM signal wired, but no common GND with the FC.',
      fixHint: 'Connect any FC G pad → Servo GND (Black wire).',
      affectedPadIds: ['fc:gnd_cam', 'servo:gnd'],
      affectedWireIds: [],
      affectedComponents: ['servo'],
    });
  }

  // 9. Determine Live Energized State, Betaflight Readiness, & Selectable 1A/2A/OFF Smoke Stopper
  const criticalFaultTriggered = powered && hasCriticalFault;
  let smokeStopperTripped = criticalFaultTriggered && smokeStopperEnabled;
  const magicSmoke = criticalFaultTriggered && !smokeStopperEnabled;

  // Betaflight Ports / Receiver / Motors / Modes evaluation
  const elrsPhysicallyWired = uf.connected('fc:tx1', 'elrs:rx') && uf.connected('fc:rx1', 'elrs:tx');
  const gpsPhysicallyWired = uf.connected('fc:tx2', 'gps:rx') && uf.connected('fc:rx2', 'gps:tx');
  const vtxSaPhysicallyWired = uf.connected('vtx:sa', 'fc:tx_vtx') || uf.connected('vtx:sa', 'fc:t3');

  const bfSerialPortOk = bf.serialRxUart === fcProfile.elrsUartNum;
  const bfGpsPortOk = !gpsPhysicallyWired || bf.gpsUart === fcProfile.gpsUartNum;
  const bfVtxPortOk = !vtxSaPhysicallyWired || bf.vtxSaUart === fcProfile.vtxUartNum;
  const bfPortsReady = bfSerialPortOk && bfGpsPortOk && bfVtxPortOk;
  const bfReceiverReady = bf.rxProtocol === 'CRSF';
  const bfMotorsAligned = motorStatuses.every((ms) => ms.phasesConnected < 3 || !ms.directionReversed);
  const bfModesReady = bf.armAuxEnabled;
  const bfConfigComplete = bfPortsReady && bfReceiverReady && bfMotorsAligned && bfModesReady;

  const safePowerActive = powered && batteryAttached && !hasCriticalFault;
  const fcLowVoltageShort =
    uf.connected('fc:5v_u1', 'fc:gnd') || uf.connected('fc:3v3', 'fc:gnd');
  const usbLogicPower = usbConnected && !fcLowVoltageShort;
  let escPowered = safePowerActive;
  const fcPoweredByBat =
    escPowered && uf.connected('esc:vbat_out', 'fc:vbat') && uf.connected('esc:gnd_out', 'fc:gnd');
  let fcPowered = fcPoweredByBat || usbLogicPower;
  const usbPoweredOnly = usbLogicPower && !fcPoweredByBat;
  let bec5vActive = fcPowered;
  let bec9vActive = fcPoweredByBat;

  let escTelemetryLinked =
    escPowered &&
    fcPowered &&
    uf.connected('esc:tel', 'fc:tel') &&
    !uf.connected('esc:tel', 'fc:curr');
  let currentSensorLinked =
    escPowered &&
    fcPowered &&
    uf.connected('esc:curr', 'fc:curr') &&
    !uf.connected('esc:curr', 'fc:tel');

  let elrsPowered =
    bec5vActive && uf.connected('fc:5v_u1', 'elrs:5v') && uf.connected('fc:gnd', 'elrs:gnd');
  let elrsLinked =
    elrsPowered &&
    elrsPhysicallyWired &&
    !faults.some((f) => f.affectedComponents.includes('elrs'));

  let txBound =
    Boolean(options.txState?.bound) &&
    elrsLinked &&
    bfSerialPortOk &&
    bfReceiverReady &&
    faults.length === 0;
  let txArmed = txBound && bfModesReady && escPowered && Boolean(options.txState?.armed);
  const txThrottlePct = txArmed
    ? Math.max(0, Math.min(100, options.txState?.throttlePct ?? 0))
    : 0;

  let gpsPowered =
    bec5vActive && uf.connected('fc:5v_u2', 'gps:5v') && uf.connected('fc:gnd', 'gps:gnd');
  let gpsUartLinked = gpsPowered && gpsPhysicallyWired;
  let compassLinked =
    gpsPowered && uf.connected('fc:sda', 'gps:sda') && uf.connected('fc:scl', 'gps:scl');

  let cameraPowered =
    bec5vActive && uf.connected('fc:5v_cam', 'camera:5v') && uf.connected('fc:gnd', 'camera:gnd');
  let cameraVideoLinked =
    cameraPowered &&
    uf.connected('camera:vid', 'fc:cam') &&
    !faults.some((f) => f.code === 'VIDEO_SIGNAL_ERROR');

  let vtxPowered =
    bec9vActive &&
    (uf.connected('fc:9v', 'vtx:vcc') || uf.connected('fc:vbat', 'vtx:vcc')) &&
    uf.connected('fc:gnd', 'vtx:gnd');
  let vtxVideoLinked =
    vtxPowered &&
    uf.connected('vtx:vid', 'fc:vtx') &&
    !faults.some((f) => f.code === 'VIDEO_SIGNAL_ERROR');
  let vtxSmartAudioLinked =
    vtxPowered &&
    vtxSaPhysicallyWired &&
    !faults.some((f) => f.code === 'VTX_CONTROL_ERROR');
  let analogFpvLive = cameraVideoLinked && vtxVideoLinked;

  let servoPowered =
    bec5vActive && uf.connected('fc:5v_cam', 'servo:5v') && uf.connected('fc:gnd', 'servo:gnd');
  let servoSignalLinked =
    servoPowered &&
    servoSignalAnyValid &&
    !faults.some((f) => f.affectedComponents.includes('servo'));
  let servoActive = servoPowered && servoSignalLinked;

  const bfTestMap = options.bfMotorTestValues;
  const motorTestActive = Boolean(
    bfTestMap &&
      ([1, 2, 3, 4] as const).some((idx) => (bfTestMap[idx] ?? 1000) > 1015),
  );

  let motorsReadyCount = 0;
  let allSignalsOk = true;
  for (const ms of motorStatuses) {
    if (!ms.signalConnected) allSignalsOk = false;
    if (ms.phasesConnected === 3 && !ms.faulted) {
      motorsReadyCount++;
      if (escPowered && fcPowered && ms.signalConnected) {
        if (motorTestActive) {
          const testPwm = bfTestMap?.[ms.motorIndex] ?? 1000;
          if (testPwm > 1015) {
            ms.spinning = true;
            ms.throttlePct = Math.max(0.05, Math.min(1, (testPwm - 1000) / 1000));
          } else {
            ms.spinning = false;
            ms.throttlePct = 0;
          }
        } else {
          ms.spinning = true;
          ms.throttlePct = txArmed ? Math.max(0.12, txThrottlePct / 100) : 0.15;
        }
      } else {
        ms.spinning = false;
        ms.throttlePct = 0;
      }
    }
  }

  let estimatedCurrentAmps = 0;
  if (powered) {
    if (smokeStopperTripped) {
      estimatedCurrentAmps = smokeStopperMode === '1a' ? 1.0 : 2.0;
    } else if (magicSmoke) {
      estimatedCurrentAmps = 48.5;
    } else if (escPowered) {
      estimatedCurrentAmps = 0.18;
      if (fcPowered) estimatedCurrentAmps += 0.22;
      if (elrsPowered) estimatedCurrentAmps += 0.08;
      if (gpsPowered) estimatedCurrentAmps += 0.09;
      if (cameraPowered) estimatedCurrentAmps += 0.14;
      if (vtxPowered) estimatedCurrentAmps += 0.38;
      if (servoActive) estimatedCurrentAmps += 0.18;
      if (motorTestActive) {
        for (const ms of motorStatuses) {
          if (ms.spinning) {
            estimatedCurrentAmps += 0.45 + (ms.throttlePct ?? 0) * 3.2;
          }
        }
      } else {
        const perMotorAmps = 0.45 + (txThrottlePct / 100) * 2.8;
        estimatedCurrentAmps += motorStatuses.filter((m) => m.spinning).length * perMotorAmps;
      }
    }
  } else if (usbPoweredOnly) {
    estimatedCurrentAmps = 0.19 + (elrsPowered ? 0.08 : 0) + (gpsPowered ? 0.09 : 0);
  }

  // Real-world VIFLY ShortSaver 1A / 2A current-limit tripping on excessive live motor/throttle load
  if (
    powered &&
    !smokeStopperTripped &&
    !magicSmoke &&
    explicitStopperMode &&
    explicitStopperMode !== 'off'
  ) {
    const tripLimit = explicitStopperMode === '1a' ? 1.2 : 3.5;
    if (estimatedCurrentAmps > tripLimit) {
      smokeStopperTripped = true;
      estimatedCurrentAmps = explicitStopperMode === '1a' ? 1.0 : 2.0;
      escPowered = false;
      fcPowered = usbLogicPower;
      bec5vActive = usbLogicPower;
      bec9vActive = false;
      escTelemetryLinked = false;
      currentSensorLinked = false;
      elrsPowered = usbLogicPower && uf.connected('fc:5v_u1', 'elrs:5v') && uf.connected('fc:gnd', 'elrs:gnd');
      elrsLinked = elrsPowered && elrsPhysicallyWired && !faults.some((f) => f.affectedComponents.includes('elrs'));
      txBound = false;
      txArmed = false;
      gpsPowered = usbLogicPower && uf.connected('fc:5v_u2', 'gps:5v') && uf.connected('fc:gnd', 'gps:gnd');
      gpsUartLinked = gpsPowered && gpsPhysicallyWired;
      compassLinked = gpsPowered && uf.connected('fc:sda', 'gps:sda') && uf.connected('fc:scl', 'gps:scl');
      cameraPowered = false;
      cameraVideoLinked = false;
      vtxPowered = false;
      vtxVideoLinked = false;
      vtxSmartAudioLinked = false;
      analogFpvLive = false;
      servoPowered = false;
      servoSignalLinked = false;
      servoActive = false;
      for (const ms of motorStatuses) {
        ms.spinning = false;
        ms.throttlePct = 0;
      }
    }
  }

  // Authentic Betaflight Arming Disable Flags derived directly from electrical + firmware state
  const armingDisableFlags: string[] = [];
  if (!escPowered) armingDisableFlags.push('UNPOWERED');
  if (smokeStopperTripped || magicSmoke) armingDisableFlags.push('OVERLOAD');
  if (!elrsLinked || !bfSerialPortOk || !bfReceiverReady) armingDisableFlags.push('RXLOSS');
  if (!bfModesReady) armingDisableFlags.push('NO_ARM_MODE');
  if (options.txState && (options.txState.throttlePct ?? 0) > 5 && !txArmed) {
    armingDisableFlags.push('THROTTLE');
  }
  if (options.mspActive) armingDisableFlags.push('MSP');
  if (options.cliActive) armingDisableFlags.push('CLI');
  if (motorTestActive) armingDisableFlags.push('MOTOR_TEST');

  const readyForBenchHover =
    escPowered &&
    fcPowered &&
    motorsReadyCount === 4 &&
    allSignalsOk &&
    elrsLinked &&
    gpsUartLinked &&
    compassLinked &&
    faults.length === 0;

  const damagedSet = new Set<ComponentId>();
  const faultWireSet = new Set<string>();
  const faultPadSet = new Set<string>();

  for (const f of faults) {
    for (const wid of f.affectedWireIds) faultWireSet.add(wid);
    for (const pid of f.affectedPadIds) faultPadSet.add(pid);
    if (magicSmoke && f.severity === 'critical') {
      for (const cid of f.affectedComponents) damagedSet.add(cid);
    }
  }

  return {
    powered,
    usbConnected,
    packCells,
    smokeStopperEnabled,
    smokeStopperMode,
    smokeStopperTripped,
    magicSmoke,
    batteryVoltage: powered ? (smokeStopperTripped ? 0 : packVolts) : 0,
    estimatedCurrentAmps: Number(estimatedCurrentAmps.toFixed(2)),
    faults,
    subsystems: {
      batteryAttached,
      capacitorFiltered,
      usbConnected,
      usbPoweredOnly,
      escPowered,
      fcPowered,
      bec5vActive,
      bec9vActive,
      escSignalsReady: allSignalsOk,
      escTelemetryLinked,
      currentSensorLinked,
      motorsReadyCount,
      motors: motorStatuses,
      motorTestActive,
      elrsPowered,
      elrsLinked,
      txBound,
      txArmed,
      gpsPowered,
      gpsUartLinked,
      compassLinked,
      cameraPowered,
      cameraVideoLinked,
      vtxPowered,
      vtxVideoLinked,
      vtxSmartAudioLinked,
      analogFpvLive,
      servoPowered,
      servoSignalLinked,
      servoActive,
      bfPortsReady,
      bfReceiverReady,
      bfMotorsAligned,
      bfModesReady,
      bfConfigComplete,
      armingDisableFlags,
      readyForBenchHover,
    },
    damagedComponents: Array.from(damagedSet),
    faultWireIds: Array.from(faultWireSet),
    faultPadIds: Array.from(faultPadSet),
  };
}

function checkPeripheralPolarity(
  wires: Wire[],
  uf: NetUnionFind,
  componentId: ComponentId,
  displayName: string,
  pad5vId: string,
  padGndId: string,
  fcPowerLabel: string,
  pushFault: (fault: DiagnosticFault) => void,
): void {
  const swapped5vToGnd = uf.connected(pad5vId, 'fc:gnd') || uf.connected(pad5vId, 'esc:bat_neg');
  const swappedGndTo5v = uf.connected(padGndId, 'fc:5v_u1') || uf.connected(padGndId, 'fc:5v_u2');
  const sameRailShort = uf.connected('fc:5v_u1', 'fc:gnd');

  if ((swapped5vToGnd || swappedGndTo5v) && !sameRailShort) {
    pushFault({
      id: `polarity:${componentId}`,
      code: 'REVERSE_POLARITY',
      severity: 'critical',
      title: `Reverse Power Polarity on ${displayName}`,
      detail: `${displayName} 5V and GND are crossed or wired to opposite rails. Reversing 5V/GND fries the receiver/GPS LDO chip.`,
      fixHint: `Wire FC ${fcPowerLabel} (Red) → ${displayName} 5V, and FC GND (Black) → ${displayName} GND.`,
      affectedPadIds: [pad5vId, padGndId],
      affectedWireIds: findWiresTouchingPads(wires, new Set([pad5vId, padGndId])),
      affectedComponents: [componentId],
    });
  }
}

function checkUartPair(
  wires: Wire[],
  uf: NetUnionFind,
  fcTx: string,
  fcRx: string,
  devTx: string,
  devRx: string,
  componentId: ComponentId,
  label: string,
  padLabel: (id: string) => string,
  pushFault: (fault: DiagnosticFault) => void,
): void {
  if (uf.connected(fcTx, devTx)) {
    pushFault({
      id: `uart:tx_tx_${componentId}`,
      code: 'UART_CROSSOVER_ERROR',
      severity: 'warning',
      title: `${label}: ${padLabel(fcTx)} Wired to TX`,
      detail: `Both ${padLabel(fcTx)} and ${componentId.toUpperCase()} TX are transmitters — neither is listening.`,
      fixHint: `Cross UART lines: wire ${padLabel(fcTx)} → ${componentId.toUpperCase()} RX, and ${padLabel(fcRx)} → ${componentId.toUpperCase()} TX.`,
      affectedPadIds: [fcTx, devTx],
      affectedWireIds: findWiresTouchingPads(wires, new Set([fcTx, devTx])),
      affectedComponents: ['fc', componentId],
    });
  }

  if (uf.connected(fcRx, devRx)) {
    pushFault({
      id: `uart:rx_rx_${componentId}`,
      code: 'UART_CROSSOVER_ERROR',
      severity: 'warning',
      title: `${label}: ${padLabel(fcRx)} Wired to RX`,
      detail: `Both ${padLabel(fcRx)} and ${componentId.toUpperCase()} RX are receivers — no serial data can flow.`,
      fixHint: `Cross UART lines: wire ${padLabel(fcRx)} → ${componentId.toUpperCase()} TX, and ${padLabel(fcTx)} → ${componentId.toUpperCase()} RX.`,
      affectedPadIds: [fcRx, devRx],
      affectedWireIds: findWiresTouchingPads(wires, new Set([fcRx, devRx])),
      affectedComponents: ['fc', componentId],
    });
  }
}

function checkGenericTxTxRxRx(
  wires: Wire[],
  uf: NetUnionFind,
  padLabel: (id: string) => string,
  pushFault: (fault: DiagnosticFault) => void,
): void {
  const txPads: PadDef[] = ALL_PADS.filter((p) => p.role === 'UART_TX');
  const rxPads: PadDef[] = ALL_PADS.filter((p) => p.role === 'UART_RX');

  for (let i = 0; i < txPads.length; i++) {
    for (let j = i + 1; j < txPads.length; j++) {
      if (uf.connected(txPads[i].id, txPads[j].id)) {
        const key = [txPads[i].componentId, txPads[j].componentId].sort().join('_');
        if (key === 'elrs_fc' || key === 'fc_gps') continue;
        pushFault({
          id: `uart:tx_conflict_${txPads[i].id}_${txPads[j].id}`,
          code: 'UART_CROSSOVER_ERROR',
          severity: 'warning',
          title: `UART TX Conflict (${padLabel(txPads[i].id)} ↔ ${padLabel(txPads[j].id)})`,
          detail: 'Two UART transmitter pads are connected together on the same net.',
          fixHint: 'Connect each UART TX pad only to a matching peripheral RX pad.',
          affectedPadIds: [txPads[i].id, txPads[j].id],
          affectedWireIds: findWiresTouchingPads(wires, new Set([txPads[i].id, txPads[j].id])),
          affectedComponents: [txPads[i].componentId, txPads[j].componentId],
        });
      }
    }
  }

  for (let i = 0; i < rxPads.length; i++) {
    for (let j = i + 1; j < rxPads.length; j++) {
      if (uf.connected(rxPads[i].id, rxPads[j].id)) {
        const key = [rxPads[i].componentId, rxPads[j].componentId].sort().join('_');
        if (key === 'elrs_fc' || key === 'fc_gps') continue;
        pushFault({
          id: `uart:rx_conflict_${rxPads[i].id}_${rxPads[j].id}`,
          code: 'UART_CROSSOVER_ERROR',
          severity: 'warning',
          title: `UART RX Conflict (${padLabel(rxPads[i].id)} ↔ ${padLabel(rxPads[j].id)})`,
          detail: 'Two UART receiver pads are connected together with no transmitter.',
          fixHint: 'Connect each UART RX pad only to a matching TX pad.',
          affectedPadIds: [rxPads[i].id, rxPads[j].id],
          affectedWireIds: findWiresTouchingPads(wires, new Set([rxPads[i].id, rxPads[j].id])),
          affectedComponents: [rxPads[i].componentId, rxPads[j].componentId],
        });
      }
    }
  }
}
