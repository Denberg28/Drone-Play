import { describe, expect, it } from 'vitest';
import { measureWithMultimeter, runContinuityCheck, simulateCircuit } from './circuitEngine';
import {
  FC_BOARD_PROFILES,
  getEffectivePadLabel,
  getEffectivePadLocalPos,
  GPS_MODULE_PROFILES,
} from './hardwareCatalog';
import type { Wire } from './types';

function w(id: string, fromPadId: string, toPadId: string): Wire {
  return { id, fromPadId, toPadId, color: 'red' };
}

const CLEAN_POWER_WIRES: Wire[] = [
  w('w1', 'battery:pos', 'esc:bat_pos'),
  w('w2', 'battery:neg', 'esc:bat_neg'),
  w('w3', 'esc:vbat_out', 'fc:vbat'),
  w('w4', 'esc:gnd_out', 'fc:gnd'),
];

const CLEAN_FULL_QUAD_WIRES: Wire[] = [
  ...CLEAN_POWER_WIRES,
  w('s1', 'esc:sig_m1', 'fc:m1'),
  w('s2', 'esc:sig_m2', 'fc:m2'),
  w('s3', 'esc:sig_m3', 'fc:m3'),
  w('s4', 'esc:sig_m4', 'fc:m4'),
  w('m1a', 'motor1:a', 'esc:m1_a'),
  w('m1b', 'motor1:b', 'esc:m1_b'),
  w('m1c', 'motor1:c', 'esc:m1_c'),
  w('m2a', 'motor2:a', 'esc:m2_c'),
  w('m2b', 'motor2:b', 'esc:m2_b'),
  w('m2c', 'motor2:c', 'esc:m2_a'),
  w('m3a', 'motor3:a', 'esc:m3_a'),
  w('m3b', 'motor3:b', 'esc:m3_b'),
  w('m3c', 'motor3:c', 'esc:m3_c'),
  w('m4a', 'motor4:a', 'esc:m4_a'),
  w('m4b', 'motor4:b', 'esc:m4_b'),
  w('m4c', 'motor4:c', 'esc:m4_c'),
  w('e5v', 'fc:5v_u1', 'elrs:5v'),
  w('egnd', 'fc:gnd_u1', 'elrs:gnd'),
  w('etx', 'fc:tx1', 'elrs:rx'),
  w('erx', 'fc:rx1', 'elrs:tx'),
  w('g5v', 'fc:5v_u2', 'gps:5v'),
  w('ggnd', 'fc:gnd_u2', 'gps:gnd'),
  w('gtx', 'fc:tx2', 'gps:rx'),
  w('grx', 'fc:rx2', 'gps:tx'),
  w('gsda', 'fc:sda', 'gps:sda'),
  w('gscl', 'fc:scl', 'gps:scl'),
];

describe('Drone Play Circuit & Fault Engine', () => {
  it('verifies a complete, clean 5-inch FPV quad build passes continuity and spins all 4 motors', () => {
    const continuity = runContinuityCheck(CLEAN_FULL_QUAD_WIRES);
    expect(continuity.passed).toBe(true);
    expect(continuity.beepAlarm).toBe(false);

    const report = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
    });

    expect(report.faults).toHaveLength(0);
    expect(report.magicSmoke).toBe(false);
    expect(report.smokeStopperTripped).toBe(false);
    expect(report.subsystems.escPowered).toBe(true);
    expect(report.subsystems.fcPowered).toBe(true);
    expect(report.subsystems.elrsLinked).toBe(true);
    expect(report.subsystems.gpsUartLinked).toBe(true);
    expect(report.subsystems.compassLinked).toBe(true);
    expect(report.subsystems.motorsReadyCount).toBe(4);
    expect(report.subsystems.motors.every((m) => m.spinning)).toBe(true);
    expect(report.subsystems.readyForBenchHover).toBe(true);
  });

  it('detects direct battery short in continuity check, trips Smoke Stopper when ON, and triggers magic smoke when OFF', () => {
    const shortedWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('short1', 'esc:bat_pos', 'esc:bat_neg'),
    ];

    const continuity = runContinuityCheck(shortedWires);
    expect(continuity.passed).toBe(false);
    expect(continuity.beepAlarm).toBe(true);

    const protectedRun = simulateCircuit(shortedWires, {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(protectedRun.faults.some((f) => f.code === 'SHORT_CIRCUIT')).toBe(true);
    expect(protectedRun.smokeStopperTripped).toBe(true);
    expect(protectedRun.magicSmoke).toBe(false);
    expect(protectedRun.damagedComponents).toHaveLength(0);

    const unprotectedRun = simulateCircuit(shortedWires, {
      powered: true,
      smokeStopperEnabled: false,
    });
    expect(unprotectedRun.smokeStopperTripped).toBe(false);
    expect(unprotectedRun.magicSmoke).toBe(true);
    expect(unprotectedRun.damagedComponents).toContain('esc');
  });

  it('detects reverse battery polarity on ESC', () => {
    const reversedWires: Wire[] = [
      w('r1', 'battery:pos', 'esc:bat_neg'),
      w('r2', 'battery:neg', 'esc:bat_pos'),
    ];

    expect(runContinuityCheck(reversedWires).passed).toBe(false);

    const report = simulateCircuit(reversedWires, {
      powered: true,
      smokeStopperEnabled: false,
    });
    expect(report.faults.some((f) => f.code === 'REVERSE_POLARITY')).toBe(true);
    expect(report.magicSmoke).toBe(true);
    expect(report.subsystems.escPowered).toBe(false);
  });

  it('detects 16.8V VBAT and 9V VTX BEC overvoltage on 5V peripherals (ELRS & GPS)', () => {
    const vbatOvervolt: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('ov1', 'fc:vbat', 'elrs:5v'),
      w('ov2', 'fc:gnd_u1', 'elrs:gnd'),
    ];
    const r1 = simulateCircuit(vbatOvervolt, { powered: true, smokeStopperEnabled: false });
    expect(r1.faults.some((f) => f.code === 'OVERVOLTAGE')).toBe(true);
    expect(r1.magicSmoke).toBe(true);
    expect(r1.damagedComponents).toContain('elrs');

    const rail9vOvervolt: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('ov9', 'fc:9v', 'gps:5v'),
      w('gnd9', 'fc:gnd_u2', 'gps:gnd'),
    ];
    const r2 = simulateCircuit(rail9vOvervolt, { powered: true, smokeStopperEnabled: false });
    expect(r2.faults.some((f) => f.code === 'OVERVOLTAGE' && f.title.includes('9V'))).toBe(true);
    expect(r2.magicSmoke).toBe(true);
    expect(r2.damagedComponents).toContain('gps');

    const rail9vShort: Wire[] = [...CLEAN_POWER_WIRES, w('s9', 'fc:9v', 'fc:gnd')];
    expect(runContinuityCheck(rail9vShort).passed).toBe(false);
  });

  it('detects UART crossover errors with active board silkscreen labels (F405 V4, F405 Wing, TBS H7 Wing)', () => {
    const badUartWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('e5v', 'fc:5v_u1', 'elrs:5v'),
      w('egnd', 'fc:gnd_u1', 'elrs:gnd'),
      w('badtx', 'fc:tx1', 'elrs:tx'),
      w('badrx', 'fc:rx1', 'elrs:rx'),
    ];

    const sbV4 = simulateCircuit(badUartWires, {
      powered: true,
      smokeStopperEnabled: true,
      hardware: { fcBoardId: 'speedybee_f405_v4', gpsModuleId: 'hglrc_m100' },
    });
    expect(sbV4.faults.some((f) => f.code === 'UART_CROSSOVER_ERROR' && f.title.includes('T2'))).toBe(true);

    const tbsH7 = simulateCircuit(badUartWires, {
      powered: true,
      smokeStopperEnabled: true,
      hardware: { fcBoardId: 'tbs_lucid_h7_wing', gpsModuleId: 'walksnail_ws_m181' },
    });
    expect(tbsH7.faults.some((f) => f.code === 'UART_CROSSOVER_ERROR' && f.title.includes('TX6'))).toBe(true);

    // Verify exact photo-audited SpeedyBee F405 V4 pads:
    // Top outer row (cols 7–10): G · 4V5 · R2 · T2 (R2 is LEFT of T2)
    // Bottom inner I2C: SDA · SCL above outer 4V5 · G · T6 · R6 · 9V
    // Rear 8-pin ESC header: T · C · M4 · M3 · M2 · M1 · V · G (aligned 1:1 with BLS 55A ESC)
    const v4Hw = { fcBoardId: 'speedybee_f405_v4' as const, gpsModuleId: 'hglrc_m100' as const };
    const v4TopY = FC_BOARD_PROFILES.speedybee_f405_v4.size.y / 2;
    expect(getEffectivePadLabel('fc:rx1', v4Hw)).toBe('R2');
    expect(getEffectivePadLabel('fc:tx1', v4Hw)).toBe('T2');
    expect(getEffectivePadLabel('fc:tx2', v4Hw)).toBe('T6');
    expect(getEffectivePadLabel('fc:vbat', v4Hw)).toBe('V');
    expect(getEffectivePadLabel('fc:gnd', v4Hw)).toBe('G');
    expect(getEffectivePadLocalPos('fc:rx1', v4Hw).y).toBeLessThanOrEqual(v4TopY + 0.01);
    expect(getEffectivePadLocalPos('fc:rx1', v4Hw).z).toBeLessThan(0);
    expect(getEffectivePadLocalPos('fc:rx1', v4Hw).x).toBeLessThan(getEffectivePadLocalPos('fc:tx1', v4Hw).x);
    expect(getEffectivePadLocalPos('fc:sda', v4Hw).z).toBeLessThan(getEffectivePadLocalPos('fc:5v_u2', v4Hw).z);
    expect(getEffectivePadLocalPos('fc:5v_u2', v4Hw).x).toBeLessThan(getEffectivePadLocalPos('fc:tx2', v4Hw).x);
    expect(getEffectivePadLocalPos('fc:m4', v4Hw).x).toBeLessThan(getEffectivePadLocalPos('fc:m1', v4Hw).x);
    expect(getEffectivePadLocalPos('fc:vbat', v4Hw).x).toBeLessThan(getEffectivePadLocalPos('fc:gnd', v4Hw).x);
    expect(getEffectivePadLocalPos('fc:m4', v4Hw).x).toBeCloseTo(getEffectivePadLocalPos('esc:sig_m4', v4Hw).x, 3);
    expect(getEffectivePadLocalPos('fc:vbat', v4Hw).x).toBeCloseTo(getEffectivePadLocalPos('esc:vbat_out', v4Hw).x, 3);
    expect(getEffectivePadLocalPos('fc:gnd', v4Hw).x).toBeCloseTo(getEffectivePadLocalPos('esc:gnd_out', v4Hw).x, 3);

    // Verify exact audited SpeedyBee F405 WING APP pads:
    // Top edge: 9V · SCL · 4V5 · T3 · R3 · GND · SDA
    // Lower-left ELRS header: T1 · R1 · 4V5 · GND
    // Bottom PWM header: S1 · S2 · S3 · S4 + PDB BAT+ · GND
    const wingHw = { fcBoardId: 'speedybee_f405_wing_app' as const, gpsModuleId: 'hglrc_m100' as const };
    expect(getEffectivePadLabel('fc:tx1', wingHw)).toBe('T1');
    expect(getEffectivePadLabel('fc:tx2', wingHw)).toBe('T3');
    expect(getEffectivePadLabel('fc:5v_u1', wingHw)).toBe('4V5');
    expect(getEffectivePadLocalPos('fc:9v', wingHw).x).toBeLessThan(getEffectivePadLocalPos('fc:scl', wingHw).x);
    expect(getEffectivePadLocalPos('fc:scl', wingHw).x).toBeLessThan(getEffectivePadLocalPos('fc:5v_u2', wingHw).x);
    expect(getEffectivePadLocalPos('fc:5v_u2', wingHw).x).toBeLessThan(getEffectivePadLocalPos('fc:tx2', wingHw).x);
    expect(getEffectivePadLocalPos('fc:tx2', wingHw).x).toBeLessThan(getEffectivePadLocalPos('fc:sda', wingHw).x);
    expect(getEffectivePadLocalPos('fc:tx1', wingHw).x).toBeLessThan(getEffectivePadLocalPos('fc:rx1', wingHw).x);
    expect(getEffectivePadLocalPos('fc:m1', wingHw).x).toBeLessThan(getEffectivePadLocalPos('fc:m4', wingHw).x);
  });

  it('models distinct real-world physical pin orders between HGLRC M100 and Walksnail WS-M181 GPS', () => {
    expect(GPS_MODULE_PROFILES.hglrc_m100.pinOrder).toEqual([
      'gps:scl', 'gps:sda', 'gps:rx', 'gps:tx', 'gps:5v', 'gps:gnd',
    ]);
    expect(GPS_MODULE_PROFILES.walksnail_ws_m181.pinOrder).toEqual([
      'gps:tx', 'gps:rx', 'gps:gnd', 'gps:5v', 'gps:scl', 'gps:sda',
    ]);

    const hglrc5v = getEffectivePadLocalPos('gps:5v', {
      fcBoardId: 'speedybee_f405_v4',
      gpsModuleId: 'hglrc_m100',
    });
    const walksnail5v = getEffectivePadLocalPos('gps:5v', {
      fcBoardId: 'speedybee_f405_v4',
      gpsModuleId: 'walksnail_ws_m181',
    });
    expect(hglrc5v.x).not.toBe(walksnail5v.x);
    expect(Object.keys(FC_BOARD_PROFILES)).toHaveLength(3);
  });

  it('detects swapped I2C compass lines (SDA<->SCL) on M10 GPS', () => {
    const badI2cWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('g5v', 'fc:5v_u2', 'gps:5v'),
      w('ggnd', 'fc:gnd_u2', 'gps:gnd'),
      w('gtx', 'fc:tx2', 'gps:rx'),
      w('grx', 'fc:rx2', 'gps:tx'),
      w('bsda', 'fc:sda', 'gps:scl'),
      w('bscl', 'fc:scl', 'gps:sda'),
    ];

    const report = simulateCircuit(badI2cWires, { powered: true, smokeStopperEnabled: true });
    expect(report.faults.some((f) => f.code === 'I2C_SWAP_ERROR')).toBe(true);
    expect(report.subsystems.gpsUartLinked).toBe(true);
    expect(report.subsystems.compassLinked).toBe(false);
  });

  it('detects motor signal mismatch, cross-bank motor phase wiring, and missing ground', () => {
    const badMotorWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('bad_sig', 'fc:m1', 'esc:sig_m2'),
      w('bad_phase', 'motor1:a', 'esc:m2_a'),
      w('m1b', 'motor1:b', 'esc:m1_b'),
      w('m1c', 'motor1:c', 'esc:m1_c'),
    ];

    const report = simulateCircuit(badMotorWires, { powered: true, smokeStopperEnabled: true });
    expect(report.faults.some((f) => f.code === 'SIGNAL_MISMATCH')).toBe(true);
    expect(report.faults.some((f) => f.code === 'MOTOR_PHASE_ERROR')).toBe(true);
    expect(report.subsystems.motors[0].spinning).toBe(false);

    const missingGnd = simulateCircuit(
      [w('b1', 'battery:pos', 'esc:bat_pos'), w('b2', 'battery:neg', 'esc:bat_neg'), w('b3', 'esc:vbat_out', 'fc:vbat')],
      { powered: true, smokeStopperEnabled: true },
    );
    expect(missingGnd.faults.some((f) => f.code === 'MISSING_GROUND')).toBe(true);
    expect(missingGnd.subsystems.fcPowered).toBe(false);
  });

  it('validates Analog FPV Camera, 5.8GHz VTX + SmartAudio, and detects video/control faults', () => {
    const cleanFpv: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('c5v', 'fc:5v_cam', 'camera:5v'),
      w('cgnd', 'fc:gnd_cam', 'camera:gnd'),
      w('cvid', 'fc:cam', 'camera:vid'),
      w('v9v', 'fc:9v', 'vtx:vcc'),
      w('vgnd', 'fc:gnd_vtx', 'vtx:gnd'),
      w('vvid', 'fc:vtx', 'vtx:vid'),
      w('vsa', 'fc:tx_vtx', 'vtx:sa'),
    ];
    const ok = simulateCircuit(cleanFpv, { powered: true, smokeStopperEnabled: true });
    expect(ok.faults).toHaveLength(0);
    expect(ok.subsystems.analogFpvLive).toBe(true);
    expect(ok.subsystems.vtxSmartAudioLinked).toBe(true);

    const badFpv: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('c9v', 'fc:9v', 'camera:5v'), // 9V overvoltage on 5V camera!
      w('cgnd', 'fc:gnd_cam', 'camera:gnd'),
      w('cswap', 'fc:vtx', 'camera:vid'), // swapped CAM/VTX
      w('vswap', 'fc:cam', 'vtx:vid'),
      w('v9v', 'fc:9v', 'vtx:vcc'),
      w('vgnd', 'fc:gnd_vtx', 'vtx:gnd'),
      w('vsa_rx', 'fc:rx2', 'vtx:sa'), // SmartAudio on RX!
    ];
    const bad = simulateCircuit(badFpv, { powered: true, smokeStopperEnabled: true });
    expect(bad.faults.some((f) => f.code === 'OVERVOLTAGE' && f.affectedComponents.includes('camera'))).toBe(true);
    expect(bad.faults.some((f) => f.code === 'VIDEO_SIGNAL_ERROR')).toBe(true);
    expect(bad.faults.some((f) => f.code === 'VTX_CONTROL_ERROR')).toBe(true);
    expect(bad.subsystems.analogFpvLive).toBe(false);
  });

  it('validates 9g PWM Servo on FC S9 and catches overvoltage and wrong PWM pad faults', () => {
    const cleanServo: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('s5v', 'fc:5v_cam', 'servo:5v'),
      w('sgnd', 'fc:gnd_cam', 'servo:gnd'),
      w('spwm', 'fc:s9', 'servo:pwm'),
    ];
    const ok = simulateCircuit(cleanServo, { powered: true, smokeStopperEnabled: true });
    expect(ok.faults).toHaveLength(0);
    expect(ok.subsystems.servoActive).toBe(true);

    const badServo: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('s9v', 'fc:9v', 'servo:5v'),
      w('sgnd', 'fc:gnd_cam', 'servo:gnd'),
      w('sbad', 'fc:tx2', 'servo:pwm'),
    ];
    const bad = simulateCircuit(badServo, { powered: true, smokeStopperEnabled: true });
    expect(bad.faults.some((f) => f.code === 'OVERVOLTAGE' && f.affectedComponents.includes('servo'))).toBe(true);
    expect(bad.faults.some((f) => f.code === 'SIGNAL_MISMATCH' && f.affectedComponents.includes('servo'))).toBe(true);
    expect(bad.subsystems.servoActive).toBe(false);
  });

  it('supports all SpeedyBee F405 V4 & ESC pads (5V/G/M5-M8/T/C/D1-D4/3V3/BAT/SBUS) with accurate fault checks', () => {
    // Servo powered from bottom-inner 5V + top-inner G + remapped M5 works cleanly!
    const altServo: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('a5v', 'fc:5v_bot1', 'servo:5v'),
      w('agnd', 'fc:gnd_top', 'servo:gnd'),
      w('am5', 'fc:m5', 'servo:pwm'),
    ];
    const altRes = simulateCircuit(altServo, { powered: true, smokeStopperEnabled: true });
    expect(altRes.faults).toHaveLength(0);
    expect(altRes.subsystems.servoActive).toBe(true);

    // Servo PWM wired to corner LED D1, ESC Telemetry T, or Current Sensor C emits specific SIGNAL_MISMATCH faults
    for (const wrongPad of ['fc:led_d1', 'fc:led_d2', 'fc:led_d3', 'fc:led_d4', 'fc:tel', 'fc:curr']) {
      const res = simulateCircuit(
        [
          ...CLEAN_POWER_WIRES,
          w('s5', 'fc:5v_bot2', 'servo:5v'),
          w('sg', 'fc:gnd_bot1', 'servo:gnd'),
          w('sw', wrongPad, 'servo:pwm'),
        ],
        { powered: true, smokeStopperEnabled: true },
      );
      expect(res.faults.some((f) => f.code === 'SIGNAL_MISMATCH' && f.affectedPadIds.includes(wrongPad))).toBe(true);
      expect(res.subsystems.servoActive).toBe(false);
    }

    // ESC Telemetry (T) & Current Sensor (C) work 1-to-1 and fault if swapped
    const escTcOk = simulateCircuit(
      [...CLEAN_POWER_WIRES, w('t', 'esc:tel', 'fc:tel'), w('c', 'esc:curr', 'fc:curr')],
      { powered: true, smokeStopperEnabled: true },
    );
    expect(escTcOk.faults).toHaveLength(0);
    expect(escTcOk.subsystems.escTelemetryLinked).toBe(true);
    expect(escTcOk.subsystems.currentSensorLinked).toBe(true);

    const escTcSwap = simulateCircuit(
      [...CLEAN_POWER_WIRES, w('ts', 'esc:tel', 'fc:curr'), w('cs', 'esc:curr', 'fc:tel')],
      { powered: true, smokeStopperEnabled: true },
    );
    expect(escTcSwap.faults.some((f) => f.code === 'SIGNAL_MISMATCH')).toBe(true);

    // Bottom BAT pad carries 16.8V VBAT (overvoltage on 5V servo!) and 5V bridged to 3V3 is critical overvoltage
    const batOv = simulateCircuit(
      [...CLEAN_POWER_WIRES, w('bov', 'fc:bat_bot', 'servo:5v'), w('bg', 'fc:gnd_bot2', 'servo:gnd')],
      { powered: true, smokeStopperEnabled: false },
    );
    expect(batOv.faults.some((f) => f.code === 'OVERVOLTAGE' && f.affectedComponents.includes('servo'))).toBe(true);
    expect(batOv.magicSmoke).toBe(true);

    const rail3v3Ov = simulateCircuit([...CLEAN_POWER_WIRES, w('r35', 'fc:5v_bot3', 'fc:3v3')], {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(rail3v3Ov.faults.some((f) => f.code === 'OVERVOLTAGE')).toBe(true);
    expect(runContinuityCheck([...CLEAN_POWER_WIRES, w('r35', 'fc:5v_bot3', 'fc:3v3')]).passed).toBe(false);

    // ELRS on inverted SBUS triggers UART error
    const elrsSbus = simulateCircuit(
      [
        ...CLEAN_POWER_WIRES,
        w('e5', 'fc:5v_u1', 'elrs:5v'),
        w('eg', 'fc:gnd_u1', 'elrs:gnd'),
        w('es', 'fc:sbus_top', 'elrs:rx'),
      ],
      { powered: true, smokeStopperEnabled: true },
    );
    expect(elrsSbus.faults.some((f) => f.code === 'UART_CROSSOVER_ERROR')).toBe(true);
  });

  it('tracks RC Radio Transmitter bind/arm/throttle state and increases current draw with throttle', () => {
    const idleReport = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      txState: { bound: true, armed: false, throttlePct: 0 },
    });
    expect(idleReport.subsystems.txBound).toBe(true);
    expect(idleReport.subsystems.txArmed).toBe(false);

    const armedReport = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      txState: { bound: true, armed: true, throttlePct: 60 },
    });
    expect(armedReport.subsystems.txBound).toBe(true);
    expect(armedReport.subsystems.txArmed).toBe(true);
    expect(armedReport.estimatedCurrentAmps).toBeGreaterThan(idleReport.estimatedCurrentAmps);
  });

  it('powers peripherals from all 4 corner 5V/G triplets beside the M3 screw holes while rejecting D1-D4 for servo PWM', () => {
    for (const c of [1, 2, 3, 4] as const) {
      const ok = simulateCircuit(
        [
          ...CLEAN_POWER_WIRES,
          w(`c5_${c}`, `fc:5v_c${c}`, 'servo:5v'),
          w(`cg_${c}`, `fc:gnd_c${c}`, 'servo:gnd'),
          w(`cp_${c}`, 'fc:s9', 'servo:pwm'),
        ],
        { powered: true, smokeStopperEnabled: true },
      );
      expect(ok.faults).toHaveLength(0);
      expect(ok.subsystems.servoActive).toBe(true);

      const badD = simulateCircuit(
        [
          ...CLEAN_POWER_WIRES,
          w(`c5b_${c}`, `fc:5v_c${c}`, 'servo:5v'),
          w(`cgb_${c}`, `fc:gnd_c${c}`, 'servo:gnd'),
          w(`cd_${c}`, `fc:led_d${c}`, 'servo:pwm'),
        ],
        { powered: true, smokeStopperEnabled: true },
      );
      expect(
        badD.faults.some((f) => f.code === 'SIGNAL_MISMATCH' && f.affectedPadIds.includes(`fc:led_d${c}`)),
      ).toBe(true);
      expect(badD.subsystems.servoActive).toBe(false);
    }
  });

  it('physically reverses 3-phase motor rotation when any 2 phase wires are swapped and preserves direction on straight/cyclic wiring', () => {
    // M1 (expected CW): straight A-B-C => normal CW
    // M2 (expected CCW): swapped A<->C (in CLEAN_FULL_QUAD_WIRES) => reversed CW!
    // M3 (expected CCW): cyclic B-C-A => normal CCW
    // M4 (expected CW): swapped A<->B => reversed CCW!
    const customMotors = [
      ...CLEAN_POWER_WIRES,
      w('s1', 'fc:m1', 'esc:sig_m1'),
      w('s2', 'fc:m2', 'esc:sig_m2'),
      w('s3', 'fc:m3', 'esc:sig_m3'),
      w('s4', 'fc:m4', 'esc:sig_m4'),
      // M1 straight [0, 1, 2] -> even (0 inversions) -> CW
      w('m1a', 'esc:m1_a', 'motor1:a'),
      w('m1b', 'esc:m1_b', 'motor1:b'),
      w('m1c', 'esc:m1_c', 'motor1:c'),
      // M2 swapped A<->C [2, 1, 0] -> odd (3 inversions) -> reversed from CCW to CW
      w('m2a', 'esc:m2_c', 'motor2:a'),
      w('m2b', 'esc:m2_b', 'motor2:b'),
      w('m2c', 'esc:m2_a', 'motor2:c'),
      // M3 cyclic shift [1, 2, 0] -> even (2 inversions) -> normal CCW
      w('m3a', 'esc:m3_b', 'motor3:a'),
      w('m3b', 'esc:m3_c', 'motor3:b'),
      w('m3c', 'esc:m3_a', 'motor3:c'),
      // M4 swapped A<->B [1, 0, 2] -> odd (1 inversion) -> reversed from CW to CCW
      w('m4a', 'esc:m4_b', 'motor4:a'),
      w('m4b', 'esc:m4_a', 'motor4:b'),
      w('m4c', 'esc:m4_c', 'motor4:c'),
    ];

    const report = simulateCircuit(customMotors, { powered: true, smokeStopperEnabled: true });
    expect(report.faults).toHaveLength(0);

    const m1 = report.subsystems.motors.find((m) => m.motorIndex === 1)!;
    const m2 = report.subsystems.motors.find((m) => m.motorIndex === 2)!;
    const m3 = report.subsystems.motors.find((m) => m.motorIndex === 3)!;
    const m4 = report.subsystems.motors.find((m) => m.motorIndex === 4)!;

    expect(m1.actualDirection).toBe('CW');
    expect(m1.directionReversed).toBe(false);
    expect(m1.spinning).toBe(true);

    expect(m2.actualDirection).toBe('CW');
    expect(m2.directionReversed).toBe(true);
    expect(m2.spinning).toBe(true);

    expect(m3.actualDirection).toBe('CCW');
    expect(m3.directionReversed).toBe(false);
    expect(m3.spinning).toBe(true);

    expect(m4.actualDirection).toBe('CCW');
    expect(m4.directionReversed).toBe(true);
    expect(m4.spinning).toBe(true);
  });

  it('measures Continuity, DC Voltage, Resistance, and Diode drop authentically with UNI-T UT136B+ +/- probes', () => {
    // 1. Continuity on clean unpowered ESC BAT+/BAT- gives cap charge chirp -> OL and verifies safe power bus
    const cleanCont = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'CONT',
      redPadId: 'esc:bat_pos',
      blackPadId: 'esc:bat_neg',
      powered: false,
      smokeStopperEnabled: true,
    });
    expect(cleanCont.lcdPrimary).toBe('OL');
    expect(cleanCont.beep).toBe('cap_chirp');
    expect(cleanCont.verifiesSafePowerBus).toBe(true);

    // 2. Continuity on shorted ESC BAT+/BAT- gives 0.2 Ohm continuous buzzer alarm (danger)
    const shortCont = measureWithMultimeter(
      [...CLEAN_POWER_WIRES, w('short', 'esc:bat_pos', 'esc:bat_neg')],
      {
        dialMode: 'CONT',
        redPadId: 'esc:bat_pos',
        blackPadId: 'esc:bat_neg',
        powered: false,
        smokeStopperEnabled: true,
      },
    );
    expect(shortCont.lcdPrimary).toBe('0.2');
    expect(shortCont.beep).toBe('continuous');
    expect(shortCont.status).toBe('danger');
    expect(shortCont.verifiesSafePowerBus).toBe(false);

    // 3. Continuity on live powered circuit triggers LIVE! safety warning
    const liveWarn = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'CONT',
      redPadId: 'esc:bat_pos',
      blackPadId: 'esc:bat_neg',
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(liveWarn.lcdPrimary).toBe('LIVE!');
    expect(liveWarn.beep).toBe('warning');
    expect(liveWarn.status).toBe('danger');

    // 4. Brushless motor stator winding phase-to-phase continuity reads 0.3 Ohm + beep
    const statorCont = measureWithMultimeter([], {
      dialMode: 'CONT',
      redPadId: 'motor1:a',
      blackPadId: 'motor1:b',
      powered: false,
      smokeStopperEnabled: true,
    });
    expect(statorCont.lcdPrimary).toBe('0.3');
    expect(statorCont.beep).toBe('continuous');

    // 5. DC Voltage reads +16.80V normal, -16.80V when +/- leads reversed, +9.00V, +5.00V, +3.30V
    const vbatPos = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'VDC',
      redPadId: 'esc:bat_pos',
      blackPadId: 'esc:bat_neg',
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(vbatPos.lcdPrimary).toBe('16.80');
    expect(vbatPos.status).toBe('ok');

    const vbatRev = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'VDC',
      redPadId: 'esc:bat_neg',
      blackPadId: 'esc:bat_pos',
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(vbatRev.lcdPrimary).toBe('-16.80');
    expect(vbatRev.status).toBe('warning');

    const v5 = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'VDC',
      redPadId: 'fc:5v_u1',
      blackPadId: 'fc:gnd',
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(v5.lcdPrimary).toBe('5.00');

    // 6. Diode test reads 0.482V ESC MOSFET body diode drop (Red+ on GND, Black- on BAT+) vs OL reverse
    const diodeFwd = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'DIODE',
      redPadId: 'esc:bat_neg',
      blackPadId: 'esc:bat_pos',
      powered: false,
      smokeStopperEnabled: true,
    });
    expect(diodeFwd.lcdPrimary).toBe('0.482');
    expect(diodeFwd.verifiesSafePowerBus).toBe(true);

    const diodeRev = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'DIODE',
      redPadId: 'esc:bat_pos',
      blackPadId: 'esc:bat_neg',
      powered: false,
      smokeStopperEnabled: true,
    });
    expect(diodeRev.lcdPrimary).toBe('OL');

    // 7. Resistance mode measures 4.70 kOhm I2C pull-up
    const i2cOhm = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'OHM',
      redPadId: 'fc:sda',
      blackPadId: 'fc:3v3',
      powered: false,
      smokeStopperEnabled: true,
    });
    expect(i2cOhm.lcdPrimary).toBe('4.70');
    expect(i2cOhm.lcdUnit).toBe('kΩ');
  });

  it('validates 6S (25.2V) LiPo voltage, Low-ESR 1000uF capacitor polarity & missing-cap warning', () => {
    // 6S without capacitor warns CAPACITOR_MISSING and measures 25.20V on UT136B+
    const noCap6s = simulateCircuit(CLEAN_POWER_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      packCells: 6,
    });
    expect(noCap6s.batteryVoltage).toBe(25.2);
    expect(noCap6s.subsystems.capacitorFiltered).toBe(false);
    expect(noCap6s.faults.some((f) => f.code === 'CAPACITOR_MISSING')).toBe(true);

    const v6s = measureWithMultimeter(CLEAN_POWER_WIRES, {
      dialMode: 'VDC',
      redPadId: 'esc:bat_pos',
      blackPadId: 'esc:bat_neg',
      powered: true,
      smokeStopperEnabled: true,
      packCells: 6,
    });
    expect(v6s.lcdPrimary).toBe('25.20');

    // Clean Low-ESR capacitor clears 6S warning
    const goodCap6s = simulateCircuit(
      [
        ...CLEAN_POWER_WIRES,
        { id: 'cp', fromPadId: 'cap:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 12 },
        { id: 'cn', fromPadId: 'cap:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12 },
      ],
      { powered: true, smokeStopperEnabled: true, packCells: 6 },
    );
    expect(goodCap6s.faults).toHaveLength(0);
    expect(goodCap6s.subsystems.capacitorFiltered).toBe(true);

    // Reversed Low-ESR capacitor triggers critical REVERSE_POLARITY and pops capacitor without stopper
    const revCap = simulateCircuit(
      [
        ...CLEAN_POWER_WIRES,
        { id: 'cp_rev', fromPadId: 'cap:pos', toPadId: 'esc:bat_neg', color: 'red', awg: 12 },
        { id: 'cn_rev', fromPadId: 'cap:neg', toPadId: 'esc:bat_pos', color: 'black', awg: 12 },
      ],
      { powered: true, smokeStopperEnabled: false, packCells: 6 },
    );
    expect(revCap.faults.some((f) => f.code === 'REVERSE_POLARITY' && f.affectedComponents.includes('cap'))).toBe(true);
    expect(revCap.magicSmoke).toBe(true);
    expect(revCap.damagedComponents).toContain('cap');
  });

  it('enforces wire gauge (AWG) ampacity safety and selectable 1A / 2A / OFF Smoke Stopper current limits', () => {
    const thinBat = simulateCircuit(
      [
        { id: 'b1', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 28 },
        { id: 'b2', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12 },
      ],
      { powered: true, smokeStopperEnabled: true, smokeStopperMode: '1a' },
    );
    expect(thinBat.faults.some((f) => f.code === 'WIRE_UNDERSIZED' && f.severity === 'critical')).toBe(true);
    expect(thinBat.smokeStopperTripped).toBe(true);

    const thinMotor = simulateCircuit(
      [
        ...CLEAN_POWER_WIRES,
        { id: 'm1a', fromPadId: 'motor1:a', toPadId: 'esc:m1_a', color: 'orange', awg: 28 },
        { id: 'm1b', fromPadId: 'motor1:b', toPadId: 'esc:m1_b', color: 'orange', awg: 18 },
        { id: 'm1c', fromPadId: 'motor1:c', toPadId: 'esc:m1_c', color: 'orange', awg: 18 },
      ],
      { powered: true, smokeStopperEnabled: true, smokeStopperMode: '2a' },
    );
    expect(thinMotor.faults.some((f) => f.code === 'WIRE_UNDERSIZED' && f.severity === 'warning')).toBe(true);

    // 1A Smoke Stopper allows bare FC+ESC (~0.40A), but trips safely on 4-motor spin (~2.2A)
    const bare1a = simulateCircuit(CLEAN_POWER_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      smokeStopperMode: '1a',
    });
    expect(bare1a.smokeStopperTripped).toBe(false);
    expect(bare1a.subsystems.fcPowered).toBe(true);

    const full1a = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      smokeStopperMode: '1a',
    });
    expect(full1a.smokeStopperTripped).toBe(true);
    expect(full1a.batteryVoltage).toBe(0);

    // 2A Smoke Stopper allows 4-motor idle spin (~2.2A), but trips safely at high throttle (60% -> ~9A)
    const full2aIdle = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      smokeStopperMode: '2a',
    });
    expect(full2aIdle.smokeStopperTripped).toBe(false);
    expect(full2aIdle.subsystems.motors.every((m) => m.spinning)).toBe(true);

    const full2aHighThrottle = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      smokeStopperMode: '2a',
      txState: { bound: true, armed: true, throttlePct: 60 },
    });
    expect(full2aHighThrottle.smokeStopperTripped).toBe(true);
  });

  it('evaluates Betaflight Configurator Ports, CRSF Receiver, Props-Out, software motor reversal, and ARM Modes', () => {
    // CLEAN_FULL_QUAD_WIRES has M2 physically swapped (A<->C => reversed CW instead of CCW)
    const unconf = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      betaflightConfig: {
        serialRxUart: null,
        gpsUart: null,
        vtxSaUart: null,
        rxProtocol: 'SBUS',
        propsOut: false,
        motorReversed: { 1: false, 2: false, 3: false, 4: false },
        armAuxEnabled: false,
        beeperAuxEnabled: false,
        gpsRescueEnabled: false,
      },
      txState: { bound: true, armed: true, throttlePct: 20 },
    });
    expect(unconf.subsystems.bfPortsReady).toBe(false);
    expect(unconf.subsystems.bfReceiverReady).toBe(false);
    expect(unconf.subsystems.bfMotorsAligned).toBe(false);
    expect(unconf.subsystems.bfModesReady).toBe(false);
    expect(unconf.subsystems.txBound).toBe(false);
    expect(unconf.subsystems.txArmed).toBe(false);

    // Enabling software reverse on M2 fixes M2's swapped wires in firmware without resoldering!
    const configured = simulateCircuit(CLEAN_FULL_QUAD_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      hardware: { fcBoardId: 'speedybee_f405_v4', gpsModuleId: 'hglrc_m100' },
      betaflightConfig: {
        serialRxUart: 2,
        gpsUart: 6,
        vtxSaUart: 1,
        rxProtocol: 'CRSF',
        propsOut: false,
        motorReversed: { 1: false, 2: true, 3: false, 4: false },
        armAuxEnabled: true,
        beeperAuxEnabled: true,
        gpsRescueEnabled: true,
      },
      txState: { bound: true, armed: true, throttlePct: 20 },
    });
    expect(configured.subsystems.bfPortsReady).toBe(true);
    expect(configured.subsystems.bfReceiverReady).toBe(true);
    expect(configured.subsystems.bfMotorsAligned).toBe(true);
    expect(configured.subsystems.bfModesReady).toBe(true);
    expect(configured.subsystems.bfConfigComplete).toBe(true);
    expect(configured.subsystems.motors[1].actualDirection).toBe('CCW');
    expect(configured.subsystems.motors[1].directionReversed).toBe(false);
    expect(configured.subsystems.motors[1].softwareReversed).toBe(true);
    expect(configured.subsystems.txBound).toBe(true);
    expect(configured.subsystems.txArmed).toBe(true);
  });
});
