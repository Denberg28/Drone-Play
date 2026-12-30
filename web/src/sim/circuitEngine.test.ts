import { describe, expect, it } from 'vitest';
import { runContinuityCheck, simulateCircuit } from './circuitEngine';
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
  // ESC signals
  w('s1', 'esc:sig_m1', 'fc:m1'),
  w('s2', 'esc:sig_m2', 'fc:m2'),
  w('s3', 'esc:sig_m3', 'fc:m3'),
  w('s4', 'esc:sig_m4', 'fc:m4'),
  // 4 brushless motors (test permuted phase order on M2 to verify real 3-phase behavior)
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
  // ELRS UART1 (crossed TX<->RX)
  w('e5v', 'fc:5v_u1', 'elrs:5v'),
  w('egnd', 'fc:gnd_u1', 'elrs:gnd'),
  w('etx', 'fc:tx1', 'elrs:rx'),
  w('erx', 'fc:rx1', 'elrs:tx'),
  // GPS UART2 + I2C straight-through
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

  it('detects 16.8V overvoltage when VBAT is accidentally wired to ELRS 5V pad', () => {
    const overvoltWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('ov1', 'fc:vbat', 'elrs:5v'),
      w('ov2', 'fc:gnd_u1', 'elrs:gnd'),
    ];

    const report = simulateCircuit(overvoltWires, {
      powered: true,
      smokeStopperEnabled: false,
    });
    expect(report.faults.some((f) => f.code === 'OVERVOLTAGE')).toBe(true);
    expect(report.magicSmoke).toBe(true);
    expect(report.damagedComponents).toContain('elrs');
  });

  it('detects UART TX-to-TX and RX-to-RX crossover mistakes on ELRS', () => {
    const badUartWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('e5v', 'fc:5v_u1', 'elrs:5v'),
      w('egnd', 'fc:gnd_u1', 'elrs:gnd'),
      w('badtx', 'fc:tx1', 'elrs:tx'),
      w('badrx', 'fc:rx1', 'elrs:rx'),
    ];

    const report = simulateCircuit(badUartWires, {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(report.faults.filter((f) => f.code === 'UART_CROSSOVER_ERROR').length).toBeGreaterThanOrEqual(2);
    expect(report.subsystems.elrsPowered).toBe(true);
    expect(report.subsystems.elrsLinked).toBe(false);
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

    const report = simulateCircuit(badI2cWires, {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(report.faults.some((f) => f.code === 'I2C_SWAP_ERROR')).toBe(true);
    expect(report.subsystems.gpsUartLinked).toBe(true);
    expect(report.subsystems.compassLinked).toBe(false);
  });

  it('detects motor signal mismatch and cross-bank motor phase wiring', () => {
    const badMotorWires: Wire[] = [
      ...CLEAN_POWER_WIRES,
      w('bad_sig', 'fc:m1', 'esc:sig_m2'),
      w('bad_phase', 'motor1:a', 'esc:m2_a'),
      w('m1b', 'motor1:b', 'esc:m1_b'),
      w('m1c', 'motor1:c', 'esc:m1_c'),
    ];

    const report = simulateCircuit(badMotorWires, {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(report.faults.some((f) => f.code === 'SIGNAL_MISMATCH')).toBe(true);
    expect(report.faults.some((f) => f.code === 'MOTOR_PHASE_ERROR')).toBe(true);
    expect(report.subsystems.motors[0].spinning).toBe(false);
  });

  it('warns on missing ground return path for FC and peripherals', () => {
    const missingGndWires: Wire[] = [
      w('w1', 'battery:pos', 'esc:bat_pos'),
      w('w2', 'battery:neg', 'esc:bat_neg'),
      w('w3', 'esc:vbat_out', 'fc:vbat'),
    ];

    const report = simulateCircuit(missingGndWires, {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(report.faults.some((f) => f.code === 'MISSING_GROUND')).toBe(true);
    expect(report.subsystems.fcPowered).toBe(false);
  });
});
