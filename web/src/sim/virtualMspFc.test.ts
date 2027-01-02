import { describe, expect, it } from 'vitest';
import { simulateCircuit } from './circuitEngine';
import { createDefaultBetaflightConfig } from './hardwareCatalog';
import {
  encodeMspV1Request,
  encodeMspV2Request,
  MSP_CMD,
  VirtualMspFc,
  type VirtualMspContext,
} from './virtualMspFc';
import type { BetaflightConfig, Wire } from './types';

function makeCompleteQuadWires(): Wire[] {
  return [
    { id: 'w1', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 12 },
    { id: 'w2', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12 },
    { id: 'w3', fromPadId: 'cap:pos', toPadId: 'esc:bat_pos', color: 'red', awg: 12 },
    { id: 'w4', fromPadId: 'cap:neg', toPadId: 'esc:bat_neg', color: 'black', awg: 12 },
    { id: 'w5', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red', awg: 18 },
    { id: 'w6', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black', awg: 18 },
    { id: 'w7', fromPadId: 'fc:m1', toPadId: 'esc:sig_m1', color: 'white', awg: 28 },
    { id: 'w8', fromPadId: 'fc:m2', toPadId: 'esc:sig_m2', color: 'yellow', awg: 28 },
    { id: 'w9', fromPadId: 'fc:m3', toPadId: 'esc:sig_m3', color: 'green', awg: 28 },
    { id: 'w10', fromPadId: 'fc:m4', toPadId: 'esc:sig_m4', color: 'blue', awg: 28 },
    { id: 'w11', fromPadId: 'esc:m1_a', toPadId: 'motor1:a', color: 'black', awg: 18 },
    { id: 'w12', fromPadId: 'esc:m1_b', toPadId: 'motor1:b', color: 'black', awg: 18 },
    { id: 'w13', fromPadId: 'esc:m1_c', toPadId: 'motor1:c', color: 'black', awg: 18 },
    { id: 'w14', fromPadId: 'esc:m2_a', toPadId: 'motor2:a', color: 'black', awg: 18 },
    { id: 'w15', fromPadId: 'esc:m2_b', toPadId: 'motor2:b', color: 'black', awg: 18 },
    { id: 'w16', fromPadId: 'esc:m2_c', toPadId: 'motor2:c', color: 'black', awg: 18 },
    { id: 'w17', fromPadId: 'esc:m3_a', toPadId: 'motor3:a', color: 'black', awg: 18 },
    { id: 'w18', fromPadId: 'esc:m3_b', toPadId: 'motor3:b', color: 'black', awg: 18 },
    { id: 'w19', fromPadId: 'esc:m3_c', toPadId: 'motor3:c', color: 'black', awg: 18 },
    { id: 'w20', fromPadId: 'esc:m4_a', toPadId: 'motor4:a', color: 'black', awg: 18 },
    { id: 'w21', fromPadId: 'esc:m4_b', toPadId: 'motor4:b', color: 'black', awg: 18 },
    { id: 'w22', fromPadId: 'esc:m4_c', toPadId: 'motor4:c', color: 'black', awg: 18 },
    { id: 'w23', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red', awg: 28 },
    { id: 'w24', fromPadId: 'fc:gnd', toPadId: 'elrs:gnd', color: 'black', awg: 28 },
    { id: 'w25', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', color: 'yellow', awg: 28 },
    { id: 'w26', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', color: 'green', awg: 28 },
    { id: 'w27', fromPadId: 'fc:5v_u2', toPadId: 'gps:5v', color: 'red', awg: 28 },
    { id: 'w28', fromPadId: 'fc:gnd', toPadId: 'gps:gnd', color: 'black', awg: 28 },
    { id: 'w29', fromPadId: 'fc:tx2', toPadId: 'gps:rx', color: 'yellow', awg: 28 },
    { id: 'w30', fromPadId: 'fc:rx2', toPadId: 'gps:tx', color: 'green', awg: 28 },
    { id: 'w31', fromPadId: 'fc:sda', toPadId: 'gps:sda', color: 'blue', awg: 28 },
    { id: 'w32', fromPadId: 'fc:scl', toPadId: 'gps:scl', color: 'white', awg: 28 },
    { id: 'w33', fromPadId: 'fc:9v', toPadId: 'vtx:vcc', color: 'red', awg: 28 },
    { id: 'w34', fromPadId: 'fc:gnd', toPadId: 'vtx:gnd', color: 'black', awg: 28 },
  ];
}

describe('VirtualMspFc + USB-C 4V5 & Live Motor Test', () => {
  it('powers FC 5V/4V5 peripherals (ELRS & GPS) on USB-C alone while keeping ESC/9V VTX/Motors OFF', () => {
    const wires = makeCompleteQuadWires();
    const report = simulateCircuit(wires, {
      powered: false,
      usbConnected: true,
      smokeStopperEnabled: true,
      smokeStopperMode: '2a',
      packCells: 4,
    });

    expect(report.usbConnected).toBe(true);
    expect(report.subsystems.usbPoweredOnly).toBe(true);
    expect(report.subsystems.fcPowered).toBe(true);
    expect(report.subsystems.bec5vActive).toBe(true);
    expect(report.subsystems.elrsLinked).toBe(true);
    expect(report.subsystems.gpsUartLinked).toBe(true);
    expect(report.subsystems.escPowered).toBe(false);
    expect(report.subsystems.bec9vActive).toBe(false);
    expect(report.subsystems.vtxPowered).toBe(false);
    expect(report.batteryVoltage).toBe(0);
    expect(report.subsystems.motors.every((m) => !m.spinning)).toBe(true);
    expect(report.subsystems.armingDisableFlags).toContain('UNPOWERED');
  });

  it('spins individual 3D motors via Betaflight motor test sliders and trips 1A Smoke Stopper on high load', () => {
    const wires = makeCompleteQuadWires();
    const singleSpin = simulateCircuit(wires, {
      powered: true,
      usbConnected: true,
      smokeStopperEnabled: false,
      smokeStopperMode: 'off',
      packCells: 4,
      bfMotorTestValues: { 1: 1450, 2: 1000, 3: 1000, 4: 1000 },
    });

    expect(singleSpin.subsystems.motorTestActive).toBe(true);
    expect(singleSpin.subsystems.motors[0].spinning).toBe(true);
    expect(singleSpin.subsystems.motors[0].throttlePct).toBeCloseTo(0.45, 2);
    expect(singleSpin.subsystems.motors[1].spinning).toBe(false);
    expect(singleSpin.subsystems.motors[2].spinning).toBe(false);
    expect(singleSpin.subsystems.motors[3].spinning).toBe(false);

    // Master slider at 1600us with 1A smoke stopper ON should trip the limiter safely
    const stopperTripped = simulateCircuit(wires, {
      powered: true,
      usbConnected: true,
      smokeStopperEnabled: true,
      smokeStopperMode: '1a',
      packCells: 4,
      bfMotorTestValues: { 1: 1600, 2: 1600, 3: 1600, 4: 1600 },
    });
    expect(stopperTripped.smokeStopperTripped).toBe(true);
    expect(stopperTripped.subsystems.escPowered).toBe(false);
    expect(stopperTripped.subsystems.fcPowered).toBe(true); // USB-C keeps FC alive
  });

  it('responds to real Betaflight MSP v1 & MSP v2 binary frames and updates sandbox motor/config state', () => {
    const wires = makeCompleteQuadWires();
    let cfg: BetaflightConfig = createDefaultBetaflightConfig('speedybee_f405_v4', true);
    let motorPwm: Record<1 | 2 | 3 | 4, number> = { 1: 1000, 2: 1000, 3: 1000, 4: 1000 };
    const report = simulateCircuit(wires, {
      powered: true,
      usbConnected: true,
      smokeStopperEnabled: false,
      smokeStopperMode: 'off',
      packCells: 6,
      betaflightConfig: cfg,
    });

    const fc = new VirtualMspFc();
    const ctx: VirtualMspContext = {
      fcBoardId: 'speedybee_f405_v4',
      get betaflightConfig() {
        return cfg;
      },
      report,
      txState: { bound: true, armed: false, throttlePct: 0, vtxPresetLabel: 'R1 · 25mW' },
      motorTestPwm: motorPwm,
      mspConnected: true,
      onConfigChanged: (next) => {
        cfg = next;
      },
      onMotorTestChanged: (next) => {
        motorPwm = next;
      },
    };

    // MSP_API_VERSION -> [0, 1, 46]
    const apiReply = fc.ingestBytes(encodeMspV1Request(MSP_CMD.MSP_API_VERSION), ctx);
    expect(apiReply[0]).toBe(0x24); // '$'
    expect(apiReply[2]).toBe(0x3e); // '>'
    expect(apiReply[4]).toBe(MSP_CMD.MSP_API_VERSION);
    expect(Array.from(apiReply.subarray(5, 8))).toEqual([0, 1, 46]);

    // MSP2_COMMON_SERIAL_CONFIG over MSP v2 ($X< -> $X>)
    const serialV2Reply = fc.ingestBytes(encodeMspV2Request(MSP_CMD.MSP2_COMMON_SERIAL_CONFIG), ctx);
    expect(serialV2Reply[0]).toBe(0x24);
    expect(serialV2Reply[1]).toBe(0x58); // 'X'
    expect(serialV2Reply[2]).toBe(0x3e); // '>'
    expect(serialV2Reply.length).toBeGreaterThan(20);

    // MSP_SET_MOTOR (M1 = 1350us, M2 = 1500us)
    const setMotorPayload = new Uint8Array(16);
    const dv = new DataView(setMotorPayload.buffer);
    dv.setUint16(0, 1350, true);
    dv.setUint16(2, 1500, true);
    dv.setUint16(4, 1000, true);
    dv.setUint16(6, 1000, true);
    fc.ingestBytes(encodeMspV1Request(MSP_CMD.MSP_SET_MOTOR, setMotorPayload), ctx);
    expect(motorPwm[1]).toBe(1350);
    expect(motorPwm[2]).toBe(1500);
    expect(fc.getTraceLog().length).toBeGreaterThanOrEqual(6);
  });

  it('executes Betaflight CLI commands and imports diff all snippets live', () => {
    const wires = makeCompleteQuadWires();
    let cfg: BetaflightConfig = createDefaultBetaflightConfig('speedybee_f405_v4', false);
    const report = simulateCircuit(wires, {
      powered: true,
      usbConnected: true,
      smokeStopperEnabled: false,
      smokeStopperMode: 'off',
      packCells: 4,
      betaflightConfig: cfg,
    });

    const fc = new VirtualMspFc();
    const ctx: VirtualMspContext = {
      fcBoardId: 'speedybee_f405_v4',
      get betaflightConfig() {
        return cfg;
      },
      report,
      txState: { bound: false, armed: false, throttlePct: 0, vtxPresetLabel: 'R1 · 25mW' },
      motorTestPwm: { 1: 1000, 2: 1000, 3: 1000, 4: 1000 },
      mspConnected: true,
      onConfigChanged: (next) => {
        cfg = next;
      },
    };

    const imported = fc.importCliDiff(
      [
        'serial 1 64 115200 57600 0 115200',
        'set serialrx_provider = CRSF',
        'set yaw_motors_reversed = ON',
        'aux 0 0 0 1800 2100 0 0',
        'save',
      ].join('\n'),
      ctx,
    );

    expect(imported.applied).toBe(4);
    expect(cfg.serialRxUart).toBe(2);
    expect(cfg.rxProtocol).toBe('CRSF');
    expect(cfg.propsOut).toBe(true);
    expect(cfg.armAuxEnabled).toBe(true);

    const statusOut = fc.runCliCommand('status', ctx).output;
    expect(statusOut).toContain('STM32F405');
    expect(statusOut).toContain('Arming disable flags:');
  });
});
