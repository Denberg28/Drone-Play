import {
  ALL_PADS,
  BATTERY_FULL_VOLTS,
  INTERNAL_BOARD_BRIDGES,
  PAD_BY_ID,
} from './hardwareCatalog';
import type {
  ComponentId,
  ContinuityResult,
  DiagnosticFault,
  MotorStatus,
  PadDef,
  SimulationReport,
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
   Simulates probing BAT+ vs BAT- and 5V vs GND in diode/continuity mode BEFORE
   connecting live LiPo power. Teaches the #1 real-world FPV safety habit. */
export function runContinuityCheck(wires: Wire[]): ContinuityResult {
  const uf = buildNetlist(wires, true);

  const batteryMainShort = uf.connected('battery:pos', 'battery:neg');
  const escPowerShort = uf.connected('esc:bat_pos', 'esc:bat_neg');
  const fcPowerShort = uf.connected('fc:vbat', 'fc:gnd');
  const bec5vShort = uf.connected('fc:5v_u1', 'fc:gnd');
  const vbatTo5vShort =
    uf.connected('esc:bat_pos', 'fc:5v_u1') ||
    uf.connected('battery:pos', 'fc:5v_u1') ||
    uf.connected('fc:vbat', 'fc:5v_u1');
  const reversedBattery =
    uf.connected('battery:pos', 'esc:bat_neg') ||
    uf.connected('battery:neg', 'esc:bat_pos') ||
    uf.connected('battery:pos', 'fc:gnd') ||
    uf.connected('battery:neg', 'fc:vbat');

  const shortedPadIds: string[] = [];

  if (batteryMainShort || escPowerShort || fcPowerShort) {
    shortedPadIds.push('esc:bat_pos', 'esc:bat_neg', 'battery:pos', 'battery:neg');
    return {
      passed: false,
      resistanceLabel: '0.2 Ω (DEAD SHORT)',
      beepAlarm: true,
      summary: 'CONTINUITY ALARM! VBAT/BAT+ is shorted directly to GND/BAT-. Do NOT plug in the LiPo.',
      shortedPadIds,
    };
  }

  if (reversedBattery) {
    shortedPadIds.push('battery:pos', 'battery:neg', 'esc:bat_pos', 'esc:bat_neg');
    return {
      passed: false,
      resistanceLabel: 'REVERSE DIODE (0.4V)',
      beepAlarm: true,
      summary: 'POLARITY ALARM! Battery + and - are reversed into the ESC/FC power pads. Swap before powering!',
      shortedPadIds,
    };
  }

  if (bec5vShort) {
    shortedPadIds.push('fc:5v_u1', 'fc:gnd');
    return {
      passed: false,
      resistanceLabel: '0.5 Ω (5V SHORT)',
      beepAlarm: true,
      summary: '5V RAIL SHORT! Regulated 5V pad is bridged to GND. Check ELRS/GPS power wires.',
      shortedPadIds,
    };
  }

  if (vbatTo5vShort) {
    shortedPadIds.push('fc:5v_u1', 'fc:vbat', 'esc:bat_pos');
    return {
      passed: false,
      resistanceLabel: '0.3 Ω (VBAT->5V)',
      beepAlarm: true,
      summary: 'RAIL BRIDGE! High-voltage VBAT (16.8V) is bridged to the 5V rail. Disconnect immediately!',
      shortedPadIds,
    };
  }

  return {
    passed: true,
    resistanceLabel: 'OL (Open / Capacitor Charge)',
    beepAlarm: false,
    summary: 'Continuity clear: no dead short across BAT+/BAT- or 5V/GND. Safe to test with Smoke Stopper.',
    shortedPadIds: [],
  };
}

/* Sim — Full FPV Electrical & Fault Simulation
   Evaluates all wires against real-world FPV drone electrical rules and returns
   structured faults, subsystem status, smoke stopper trip state, and motor spin state. */
export function simulateCircuit(
  wires: Wire[],
  options: { powered: boolean; smokeStopperEnabled: boolean },
): SimulationReport {
  const { powered, smokeStopperEnabled } = options;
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
    const netPads = new Set(uf.getNetMembers('battery:pos'));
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
    void netPads;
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

  if (uf.connected('fc:vbat', 'fc:gnd')) {
    pushFault({
      id: 'short:fc_vbat_gnd',
      code: 'SHORT_CIRCUIT',
      severity: 'critical',
      title: 'Flight Controller Power Short (VBAT to GND)',
      detail: 'FC VBAT pad is directly connected to the FC ground plane.',
      fixHint: 'Ensure VBAT only connects to ESC VBAT/BAT+, and GND only connects to ESC GND/BAT-.',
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
      title: '5V BEC Rail Shorted to Ground',
      detail: 'The FC 5V regulated supply is shorted directly to GND, overloading the onboard BEC regulator.',
      fixHint: 'Check 5V and GND wires going to ELRS and GPS for accidental bridges.',
      affectedPadIds: ['fc:5v_u1', 'fc:5v_u2', 'fc:gnd'],
      affectedWireIds: findWiresInNet(wires, uf, 'fc:5v_u1'),
      affectedComponents: ['fc'],
    });
  }

  // 2. Reverse Polarity Checks (Main Battery, ESC->FC, ELRS, GPS)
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
      detail: 'ESC VBAT is wired to FC GND or ESC GND is wired to FC VBAT.',
      fixHint: 'Connect ESC VBAT → FC VBAT (Red) and ESC GND → FC GND (Black).',
      affectedPadIds: ['esc:vbat_out', 'esc:gnd_out', 'fc:vbat', 'fc:gnd'],
      affectedWireIds: findWiresTouchingPads(
        wires,
        new Set(['esc:vbat_out', 'esc:gnd_out', 'fc:vbat', 'fc:gnd']),
      ),
      affectedComponents: ['esc', 'fc'],
    });
  }

  // Peripheral polarity (ELRS & GPS)
  checkPeripheralPolarity(wires, uf, 'elrs', 'ELRS Receiver', 'elrs:5v', 'elrs:gnd', pushFault);
  checkPeripheralPolarity(wires, uf, 'gps', 'M10 GPS Module', 'gps:5v', 'gps:gnd', pushFault);

  // 3. Overvoltage Checks (16.8V VBAT routed to 5V or 3.3V/5V logic pads)
  const highVoltagePads = ['battery:pos', 'esc:bat_pos', 'esc:vbat_out', 'fc:vbat'];
  const highVoltageRoots = new Set(highVoltagePads.map((id) => uf.find(id)));
  const batPosRoot = uf.find('battery:pos');

  for (const pad of ALL_PADS) {
    if (pad.maxVoltage < BATTERY_FULL_VOLTS) {
      const padRoot = uf.find(pad.id);
      if (highVoltageRoots.has(padRoot)) {
        const isLiveBat = padRoot === batPosRoot;
        pushFault({
          id: `overvoltage:${pad.id}`,
          code: 'OVERVOLTAGE',
          severity: 'critical',
          title: `Overvoltage on ${pad.componentId.toUpperCase()} ${pad.label} (${BATTERY_FULL_VOLTS}V → ${pad.maxVoltage}V max)`,
          detail: `${pad.componentId.toUpperCase()} pad ${pad.label} is rated for max ${pad.maxVoltage}V, but it is connected to the 4S VBAT rail (${BATTERY_FULL_VOLTS}V)${isLiveBat ? ' — instant magic smoke!' : '.'}`,
          fixHint: `Disconnect ${pad.label} from VBAT/BAT+ and route it to a regulated 5V or matching logic pad.`,
          affectedPadIds: [pad.id],
          affectedWireIds: findWiresTouchingPads(wires, new Set([pad.id])),
          affectedComponents: [pad.componentId],
        });
      }
    }
  }

  // 4. UART Crossover Checks (TX must go to RX; RX must go to TX)
  checkUartPair(wires, uf, 'fc:tx1', 'fc:rx1', 'elrs:tx', 'elrs:rx', 'elrs', 'ELRS (UART1)', pushFault);
  checkUartPair(wires, uf, 'fc:tx2', 'fc:rx2', 'gps:tx', 'gps:rx', 'gps', 'GPS (UART2)', pushFault);

  // Also flag cross-UART mixups (e.g. ELRS wired to UART2 pads when GPS is expected, or TX1->TX2)
  checkGenericTxTxRxRx(wires, uf, pushFault);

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
          title: `Motor Signal Mismatch (FC M${m} → ESC S${other})`,
          detail: `FC motor output M${m} is wired to ESC signal input S${other}. On takeoff, the quad will flip violently (death roll).`,
          fixHint: `Match Betaflight motor channels 1-to-1: wire FC M${m} → ESC S${m}.`,
          affectedPadIds: [fcSigId, wrongEscSig],
          affectedWireIds: findWiresTouchingPads(wires, new Set([fcSigId, wrongEscSig])),
          affectedComponents: ['fc', 'esc'],
        });
      }
    }
  }

  // 7. Brushless 3-Phase Motor Wiring Checks
  const motorStatuses: MotorStatus[] = [];
  const expectedDirs: Record<1 | 2 | 3 | 4, 'CW' | 'CCW'> = {
    1: 'CW',
    2: 'CCW',
    3: 'CCW',
    4: 'CW',
  };

  for (let m = 1 as 1 | 2 | 3 | 4; m <= 4; m = (m + 1) as 1 | 2 | 3 | 4) {
    const compId = `motor${m}` as ComponentId;
    const motorPads = [`${compId}:a`, `${compId}:b`, `${compId}:c`];
    const escBankPads = [`esc:m${m}_a`, `esc:m${m}_b`, `esc:m${m}_c`];
    let motorFaulted = false;

    // Check if any motor phase is shorted to power/ground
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

    // Check if two phases of the same motor are shorted together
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

    // Check if motor phase is wired to a different motor's ESC bank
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

    // Count distinct valid phase connections to this motor's ESC bank (order A/B/C may be permuted in real 3-phase motors!)
    const matchedEscPads = new Set<string>();
    for (const mp of motorPads) {
      for (const ep of escBankPads) {
        if (uf.connected(mp, ep)) {
          matchedEscPads.add(ep);
        }
      }
    }
    const phasesConnected = motorFaulted ? 0 : matchedEscPads.size;
    if (phasesConnected > 0 && phasesConnected < 3 && !motorFaulted) {
      pushFault({
        id: `motor:partial_${m}`,
        code: 'MOTOR_PHASE_ERROR',
        severity: 'warning',
        title: `Motor ${m} Incomplete (${phasesConnected}/3 Phases Wired)`,
        detail: `A brushless 3-phase motor needs all 3 phase wires connected to ESC M${m}A/B/C; with missing phases it will only stutter and overheat.`,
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
      spinning: false, // set after power & fault evaluation
      faulted: motorFaulted,
    });
  }

  // 8. Missing Ground Return Warnings (floating peripherals or FC)
  const batteryPosOnEsc = uf.connected('battery:pos', 'esc:bat_pos');
  const batteryNegOnEsc = uf.connected('battery:neg', 'esc:bat_neg');
  const batteryAttached = batteryPosOnEsc && batteryNegOnEsc;

  const hasCriticalFault = faults.some((f) => f.severity === 'critical');

  if (uf.connected('esc:vbat_out', 'fc:vbat') && !uf.connected('esc:gnd_out', 'fc:gnd')) {
    pushFault({
      id: 'ground:fc_missing',
      code: 'MISSING_GROUND',
      severity: 'warning',
      title: 'Flight Controller Missing Ground Reference',
      detail: 'FC VBAT is connected, but FC GND is not connected to ESC GND/BAT-. No current return path exists.',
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
      detail: 'ELRS has 5V or UART wires connected, but no GND return to the Flight Controller.',
      fixHint: 'Connect FC UART1 GND → ELRS GND (Black wire).',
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
      detail: 'GPS has 5V or UART/I2C wires connected, but no GND return to the Flight Controller.',
      fixHint: 'Connect FC UART2 GND → GPS GND (Black wire).',
      affectedPadIds: ['fc:gnd_u2', 'gps:gnd'],
      affectedWireIds: [],
      affectedComponents: ['gps'],
    });
  }

  // 9. Determine Live Energized State, Smoke Stopper Protection, & Subsystem Status
  const criticalFaultTriggered = powered && hasCriticalFault;
  const smokeStopperTripped = criticalFaultTriggered && smokeStopperEnabled;
  const magicSmoke = criticalFaultTriggered && !smokeStopperEnabled;

  const safePowerActive = powered && batteryAttached && !hasCriticalFault;
  const escPowered = safePowerActive;
  const fcPowered =
    escPowered && uf.connected('esc:vbat_out', 'fc:vbat') && uf.connected('esc:gnd_out', 'fc:gnd');
  const bec5vActive = fcPowered;

  const elrsPowered =
    bec5vActive && uf.connected('fc:5v_u1', 'elrs:5v') && uf.connected('fc:gnd', 'elrs:gnd');
  const elrsLinked =
    elrsPowered && uf.connected('fc:tx1', 'elrs:rx') && uf.connected('fc:rx1', 'elrs:tx');

  const gpsPowered =
    bec5vActive && uf.connected('fc:5v_u2', 'gps:5v') && uf.connected('fc:gnd', 'gps:gnd');
  const gpsUartLinked =
    gpsPowered && uf.connected('fc:tx2', 'gps:rx') && uf.connected('fc:rx2', 'gps:tx');
  const compassLinked =
    gpsPowered && uf.connected('fc:sda', 'gps:sda') && uf.connected('fc:scl', 'gps:scl');

  let motorsReadyCount = 0;
  let allSignalsOk = true;
  for (const ms of motorStatuses) {
    if (!ms.signalConnected) allSignalsOk = false;
    if (ms.phasesConnected === 3 && !ms.faulted) {
      motorsReadyCount++;
      if (escPowered && fcPowered && ms.signalConnected) {
        ms.spinning = true;
      }
    }
  }

  const readyForBenchHover =
    escPowered &&
    fcPowered &&
    motorsReadyCount === 4 &&
    allSignalsOk &&
    elrsLinked &&
    gpsUartLinked &&
    compassLinked &&
    faults.length === 0;

  // Compute damaged components & highlighted fault wires/pads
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

  // Realistic bench current estimation (Amps)
  let estimatedCurrentAmps = 0;
  if (powered) {
    if (smokeStopperTripped) {
      estimatedCurrentAmps = 1.0; // Smoke stopper clamps at 1A trip threshold
    } else if (magicSmoke) {
      estimatedCurrentAmps = 48.5; // Short-circuit surge
    } else if (escPowered) {
      estimatedCurrentAmps = 0.18; // ESC idle
      if (fcPowered) estimatedCurrentAmps += 0.22;
      if (elrsPowered) estimatedCurrentAmps += 0.08;
      if (gpsPowered) estimatedCurrentAmps += 0.09;
      estimatedCurrentAmps += motorStatuses.filter((m) => m.spinning).length * 0.45;
    }
  }

  return {
    powered,
    smokeStopperEnabled,
    smokeStopperTripped,
    magicSmoke,
    batteryVoltage: powered ? (smokeStopperTripped ? 0 : BATTERY_FULL_VOLTS) : 0,
    estimatedCurrentAmps: Number(estimatedCurrentAmps.toFixed(2)),
    faults,
    subsystems: {
      batteryAttached,
      escPowered,
      fcPowered,
      bec5vActive,
      escSignalsReady: allSignalsOk,
      motorsReadyCount,
      motors: motorStatuses,
      elrsPowered,
      elrsLinked,
      gpsPowered,
      gpsUartLinked,
      compassLinked,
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
      fixHint: `Wire FC 5V (Red) → ${displayName} 5V, and FC GND (Black) → ${displayName} GND.`,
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
  pushFault: (fault: DiagnosticFault) => void,
): void {
  if (uf.connected(fcTx, devTx)) {
    pushFault({
      id: `uart:tx_tx_${componentId}`,
      code: 'UART_CROSSOVER_ERROR',
      severity: 'warning',
      title: `${label}: TX Wired to TX`,
      detail: `Both ${PAD_BY_ID[fcTx].label} and ${componentId.toUpperCase()} TX are transmitters — neither is listening.`,
      fixHint: `Cross UART lines: wire ${PAD_BY_ID[fcTx].label} → ${componentId.toUpperCase()} RX, and ${PAD_BY_ID[fcRx].label} → ${componentId.toUpperCase()} TX.`,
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
      title: `${label}: RX Wired to RX`,
      detail: `Both ${PAD_BY_ID[fcRx].label} and ${componentId.toUpperCase()} RX are receivers — no serial data can flow.`,
      fixHint: `Cross UART lines: wire ${PAD_BY_ID[fcRx].label} → ${componentId.toUpperCase()} TX, and ${PAD_BY_ID[fcTx].label} → ${componentId.toUpperCase()} RX.`,
      affectedPadIds: [fcRx, devRx],
      affectedWireIds: findWiresTouchingPads(wires, new Set([fcRx, devRx])),
      affectedComponents: ['fc', componentId],
    });
  }
}

function checkGenericTxTxRxRx(
  wires: Wire[],
  uf: NetUnionFind,
  pushFault: (fault: DiagnosticFault) => void,
): void {
  const txPads: PadDef[] = ALL_PADS.filter((p) => p.role === 'UART_TX');
  const rxPads: PadDef[] = ALL_PADS.filter((p) => p.role === 'UART_RX');

  for (let i = 0; i < txPads.length; i++) {
    for (let j = i + 1; j < txPads.length; j++) {
      if (uf.connected(txPads[i].id, txPads[j].id)) {
        const key = [txPads[i].componentId, txPads[j].componentId].sort().join('_');
        if (key === 'elrs_fc' || key === 'fc_gps') continue; // Already handled with specific hint
        pushFault({
          id: `uart:tx_conflict_${txPads[i].id}_${txPads[j].id}`,
          code: 'UART_CROSSOVER_ERROR',
          severity: 'warning',
          title: `UART TX Conflict (${txPads[i].label} ↔ ${txPads[j].label})`,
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
          title: `UART RX Conflict (${rxPads[i].label} ↔ ${rxPads[j].label})`,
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
