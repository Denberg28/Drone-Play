/* Sim — Virtual Betaflight 4.5.1 MSP v1/v2 Flight Controller & CLI Engine
   Pure, DOM-free binary MSP responder + authentic Betaflight CLI shell linked
   bi-directionally with the Drone Build 3D electrical simulator.
   Shared by both the 100% offline Betaflight Studio UI and the live WebSocket/TCP
   MSP bridge for connecting the official app.betaflight.com configurator. */

import { FC_BOARD_PROFILES, createDefaultBetaflightConfig } from './hardwareCatalog';
import {
  BetaflightConfig,
  FcBoardId,
  RadioTxState,
  SimulationReport,
} from './types';

/* Sim — Standard Betaflight MSP v1 / MSP v2 command IDs */
export const MSP_CMD = {
  MSP_API_VERSION: 1,
  MSP_FC_VARIANT: 2,
  MSP_FC_VERSION: 3,
  MSP_BOARD_INFO: 4,
  MSP_BUILD_INFO: 5,
  MSP_NAME: 10,
  MSP_SET_NAME: 11,
  MSP_BATTERY_CONFIG: 32,
  MSP_MODE_RANGES: 34,
  MSP_SET_MODE_RANGE: 35,
  MSP_FEATURE_CONFIG: 36,
  MSP_SET_FEATURE_CONFIG: 37,
  MSP_BOARD_ALIGNMENT_CONFIG: 38,
  MSP_MIXER_CONFIG: 42,
  MSP_SET_MIXER_CONFIG: 43,
  MSP_RX_CONFIG: 44,
  MSP_SET_RX_CONFIG: 45,
  MSP_CF_SERIAL_CONFIG: 54,
  MSP_SET_CF_SERIAL_CONFIG: 55,
  MSP_RX_MAP: 64,
  MSP_REBOOT: 68,
  MSP_ADVANCED_CONFIG: 90,
  MSP_SET_ADVANCED_CONFIG: 91,
  MSP_STATUS: 101,
  MSP_MOTOR: 104,
  MSP_RC: 105,
  MSP_RAW_GPS: 106,
  MSP_ATTITUDE: 108,
  MSP_ANALOG: 110,
  MSP_BOXNAMES: 116,
  MSP_BOXIDS: 119,
  MSP_BATTERY_STATE: 130,
  MSP_MOTOR_CONFIG: 131,
  MSP_GPS_CONFIG: 132,
  MSP_STATUS_EX: 150,
  MSP_UID: 160,
  MSP_ACC_CALIBRATION: 205,
  MSP_SET_MOTOR: 214,
  MSP_EEPROM_WRITE: 250,
  MSP2_COMMON_SERIAL_CONFIG: 0x1009,
  MSP2_COMMON_SET_SERIAL_CONFIG: 0x100a,
} as const;

const MSP_CMD_NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(MSP_CMD).map(([k, v]) => [v, k]),
);

export interface MspTraceEntry {
  id: number;
  dir: 'RX' | 'TX';
  protocol: 'MSPv1' | 'MSPv2' | 'CLI';
  cmdId: number;
  cmdName: string;
  length: number;
  hexPreview: string;
  timestampMs: number;
}

export interface VirtualMspContext {
  fcBoardId: FcBoardId;
  betaflightConfig: BetaflightConfig;
  report: SimulationReport;
  txState: RadioTxState;
  motorTestPwm: Record<1 | 2 | 3 | 4, number>;
  mspConnected: boolean;
  onConfigChanged?: (next: BetaflightConfig) => void;
  onMotorTestChanged?: (next: Record<1 | 2 | 3 | 4, number>) => void;
  onSaveReboot?: () => void;
  onCalibrateAcc?: () => void;
}

export interface CliResult {
  output: string;
  exitedCli: boolean;
  rebooted: boolean;
  configChanged: boolean;
}

/* Sim — Betaflight UART function bitmask constants (matches Betaflight serial.h) */
const SERIAL_FUNC_MSP = 1 << 0; // 1
const SERIAL_FUNC_RX_SERIAL = 1 << 6; // 64
const SERIAL_FUNC_GPS = 1 << 7; // 128
const SERIAL_FUNC_VTX_SMARTAUDIO = 1 << 11; // 2048

const RX_PROVIDER_TO_CODE: Record<BetaflightConfig['rxProtocol'], number> = {
  SBUS: 2,
  IBUS: 7,
  CRSF: 9,
};

const CODE_TO_RX_PROVIDER: Record<number, BetaflightConfig['rxProtocol']> = {
  2: 'SBUS',
  7: 'IBUS',
  9: 'CRSF',
};

const DSHOT_TO_CODE: Record<NonNullable<BetaflightConfig['dshotProtocol']>, number> = {
  DSHOT150: 5,
  DSHOT300: 6,
  DSHOT600: 7,
};

const CODE_TO_DSHOT: Record<number, NonNullable<BetaflightConfig['dshotProtocol']>> = {
  5: 'DSHOT150',
  6: 'DSHOT300',
  7: 'DSHOT600',
};

const BOARD_MSP_META: Record<
  FcBoardId,
  { id4: string; target: string; mcuName: string; mcuId: number; mfg: string }
> = {
  speedybee_f405_v4: {
    id4: 'SBF4',
    target: 'SPEEDYBEEF405V4',
    mcuName: 'STM32F405 (S405)',
    mcuId: 2,
    mfg: 'SPBE',
  },
  speedybee_f405_wing_app: {
    id4: 'SBFW',
    target: 'SPEEDYBEEF405WING',
    mcuName: 'STM32F405 (S405)',
    mcuId: 2,
    mfg: 'SPBE',
  },
  tbs_lucid_h7_wing: {
    id4: 'TBH7',
    target: 'TBS_LUCID_H7',
    mcuName: 'STM32H743 (S743)',
    mcuId: 9,
    mfg: 'TBSC',
  },
};

export function crc8DvbS2(bytes: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let b = 0; b < 8; b++) {
      crc = (crc & 0x80) !== 0 ? ((crc << 1) ^ 0xd5) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

export function encodeMspV1(cmd: number, payload: Uint8Array = new Uint8Array(0), isError = false): Uint8Array {
  const len = payload.length & 0xff;
  const out = new Uint8Array(6 + len);
  out[0] = 0x24; // '$'
  out[1] = 0x4d; // 'M'
  out[2] = isError ? 0x21 : 0x3e; // '!' or '>'
  out[3] = len;
  out[4] = cmd & 0xff;
  let crc = len ^ (cmd & 0xff);
  for (let i = 0; i < len; i++) {
    out[5 + i] = payload[i];
    crc ^= payload[i];
  }
  out[5 + len] = crc & 0xff;
  return out;
}

export function encodeMspV1Request(cmd: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array {
  const len = payload.length & 0xff;
  const out = new Uint8Array(6 + len);
  out[0] = 0x24; // '$'
  out[1] = 0x4d; // 'M'
  out[2] = 0x3c; // '<'
  out[3] = len;
  out[4] = cmd & 0xff;
  let crc = len ^ (cmd & 0xff);
  for (let i = 0; i < len; i++) {
    out[5 + i] = payload[i];
    crc ^= payload[i];
  }
  out[5 + len] = crc & 0xff;
  return out;
}

export function encodeMspV2(cmd: number, payload: Uint8Array = new Uint8Array(0), isError = false): Uint8Array {
  const len = payload.length & 0xffff;
  const headerAndPayload = new Uint8Array(5 + len);
  headerAndPayload[0] = 0; // flags
  headerAndPayload[1] = cmd & 0xff;
  headerAndPayload[2] = (cmd >> 8) & 0xff;
  headerAndPayload[3] = len & 0xff;
  headerAndPayload[4] = (len >> 8) & 0xff;
  headerAndPayload.set(payload, 5);

  const out = new Uint8Array(3 + headerAndPayload.length + 1);
  out[0] = 0x24; // '$'
  out[1] = 0x58; // 'X'
  out[2] = isError ? 0x21 : 0x3e; // '!' or '>'
  out.set(headerAndPayload, 3);
  out[out.length - 1] = crc8DvbS2(headerAndPayload);
  return out;
}

export function encodeMspV2Request(cmd: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array {
  const len = payload.length & 0xffff;
  const headerAndPayload = new Uint8Array(5 + len);
  headerAndPayload[0] = 0;
  headerAndPayload[1] = cmd & 0xff;
  headerAndPayload[2] = (cmd >> 8) & 0xff;
  headerAndPayload[3] = len & 0xff;
  headerAndPayload[4] = (len >> 8) & 0xff;
  headerAndPayload.set(payload, 5);

  const out = new Uint8Array(3 + headerAndPayload.length + 1);
  out[0] = 0x24;
  out[1] = 0x58;
  out[2] = 0x3c;
  out.set(headerAndPayload, 3);
  out[out.length - 1] = crc8DvbS2(headerAndPayload);
  return out;
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0x7f;
  return out;
}

function bytesToHexPreview(bytes: Uint8Array, maxBytes = 14): string {
  const slice = bytes.subarray(0, Math.min(bytes.length, maxBytes));
  const hex = Array.from(slice, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  return bytes.length > maxBytes ? `${hex} …` : hex;
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function buildArmingDisableBitmask(flags: string[]): number {
  let mask = 0;
  for (const f of flags) {
    if (f === 'NO_GYRO') mask |= 1 << 0;
    else if (f === 'FAILSAFE') mask |= 1 << 1;
    else if (f === 'RXLOSS') mask |= 1 << 2;
    else if (f === 'BADRX') mask |= 1 << 3;
    else if (f === 'THROTTLE') mask |= 1 << 6;
    else if (f === 'LOAD') mask |= 1 << 9;
    else if (f === 'CLI') mask |= 1 << 12;
    else if (f === 'MSP') mask |= 1 << 17;
    else if (f === 'PARALYZE') mask |= 1 << 18;
    else if (f === 'GPS') mask |= 1 << 19;
    else if (f === 'MOTOR_PROTOCOL') mask |= 1 << 22;
    else if (f === 'UNPOWERED') mask |= 1 << 20;
  }
  return mask >>> 0;
}

/* Sim — VirtualMspFc stateful byte-stream parser & CLI interpreter */
export class VirtualMspFc {
  private rxBuf: number[] = [];
  private cliMode = false;
  private cliLineBuf = '';
  private traceSeq = 0;
  private traceLog: MspTraceEntry[] = [];
  private readonly maxTrace = 40;
  private onTrace?: (entry: MspTraceEntry) => void;

  constructor(onTrace?: (entry: MspTraceEntry) => void) {
    this.onTrace = onTrace;
  }

  public isCliMode(): boolean {
    return this.cliMode;
  }

  public getTraceLog(): MspTraceEntry[] {
    return [...this.traceLog];
  }

  public clearTraceLog(): void {
    this.traceLog = [];
  }

  public resetStream(): void {
    this.rxBuf = [];
    this.cliMode = false;
    this.cliLineBuf = '';
  }

  private recordTrace(
    dir: 'RX' | 'TX',
    protocol: 'MSPv1' | 'MSPv2' | 'CLI',
    cmdId: number,
    bytes: Uint8Array,
    customName?: string,
  ): void {
    const entry: MspTraceEntry = {
      id: ++this.traceSeq,
      dir,
      protocol,
      cmdId,
      cmdName: customName ?? MSP_CMD_NAMES[cmdId] ?? `MSP_${cmdId}`,
      length: bytes.length,
      hexPreview: bytesToHexPreview(bytes),
      timestampMs: Date.now(),
    };
    this.traceLog.push(entry);
    if (this.traceLog.length > this.maxTrace) {
      this.traceLog.splice(0, this.traceLog.length - this.maxTrace);
    }
    this.onTrace?.(entry);
  }

  /** Feed raw incoming bytes from app.betaflight.com (WebSocket / TCP) or self-test.
      Returns raw response bytes to write back over the serial stream. */
  public ingestBytes(chunk: Uint8Array, ctx: VirtualMspContext): Uint8Array {
    const responses: Uint8Array[] = [];
    for (let i = 0; i < chunk.length; i++) {
      const b = chunk[i];

      if (this.cliMode) {
        if (b === 0x0d || b === 0x0a) {
          const cmd = this.cliLineBuf.trim();
          this.cliLineBuf = '';
          if (cmd.length > 0) {
            this.recordTrace('RX', 'CLI', 0, asciiBytes(cmd), `CLI: ${cmd.slice(0, 22)}`);
            const res = this.runCliCommand(cmd, ctx);
            const replyText = res.exitedCli
              ? `${res.output}\r\n`
              : `${res.output}\r\n# `;
            const replyBytes = asciiBytes(replyText);
            this.recordTrace('TX', 'CLI', 0, replyBytes, res.rebooted ? 'CLI: REBOOT' : 'CLI: REPLY');
            responses.push(replyBytes);
            if (res.exitedCli) {
              this.cliMode = false;
            }
          } else {
            responses.push(asciiBytes('\r\n# '));
          }
        } else if (b === 0x08 || b === 0x7f) {
          this.cliLineBuf = this.cliLineBuf.slice(0, -1);
        } else if (b >= 0x20 && b <= 0x7e) {
          this.cliLineBuf += String.fromCharCode(b);
        }
        continue;
      }

      // Enter Betaflight CLI mode on bare '#' when not inside a binary MSP packet
      if (this.rxBuf.length === 0 && b === 0x23) {
        this.cliMode = true;
        this.cliLineBuf = '';
        this.recordTrace('RX', 'CLI', 0, new Uint8Array([0x23]), 'CLI: ENTER (#)');
        const banner = asciiBytes(
          "\r\nEntering CLI Mode, type 'exit' to return, or 'help'\r\n\r\n# ",
        );
        this.recordTrace('TX', 'CLI', 0, banner, 'CLI: BANNER');
        responses.push(banner);
        continue;
      }

      // Synchronize on '$' header byte
      if (this.rxBuf.length === 0 && b !== 0x24) {
        continue;
      }
      this.rxBuf.push(b);

      // Validate preamble
      if (this.rxBuf.length === 2 && this.rxBuf[1] !== 0x4d && this.rxBuf[1] !== 0x58) {
        this.rxBuf = b === 0x24 ? [0x24] : [];
        continue;
      }
      if (this.rxBuf.length === 3 && this.rxBuf[2] !== 0x3c) {
        this.rxBuf = b === 0x24 ? [0x24] : [];
        continue;
      }

      // Complete MSP v1 frame check: $M< + len + cmd + payload(len) + crc
      if (this.rxBuf.length >= 6 && this.rxBuf[1] === 0x4d) {
        const len = this.rxBuf[3];
        const expectedTotal = 6 + len;
        if (this.rxBuf.length >= expectedTotal) {
          const frame = new Uint8Array(this.rxBuf.splice(0, expectedTotal));
          const cmd = frame[4];
          const payload = frame.subarray(5, 5 + len);
          let calc = len ^ cmd;
          for (let j = 0; j < len; j++) calc ^= payload[j];
          if ((calc & 0xff) === frame[expectedTotal - 1]) {
            this.recordTrace('RX', 'MSPv1', cmd, frame);
            const reply = this.handleMspCommand(cmd, payload, false, ctx);
            this.recordTrace('TX', 'MSPv1', cmd, reply);
            responses.push(reply);
          }
        }
      }

      // Complete MSP v2 frame check: $X< + flag + cmd(2) + len(2) + payload(len) + crc8
      if (this.rxBuf.length >= 9 && this.rxBuf[1] === 0x58) {
        const len = this.rxBuf[6] | (this.rxBuf[7] << 8);
        const expectedTotal = 9 + len;
        if (this.rxBuf.length >= expectedTotal) {
          const frame = new Uint8Array(this.rxBuf.splice(0, expectedTotal));
          const cmd = frame[4] | (frame[5] << 8);
          const body = frame.subarray(3, expectedTotal - 1);
          const payload = frame.subarray(8, 8 + len);
          if (crc8DvbS2(body) === frame[expectedTotal - 1]) {
            this.recordTrace('RX', 'MSPv2', cmd, frame);
            const reply = this.handleMspCommand(cmd, payload, true, ctx);
            this.recordTrace('TX', 'MSPv2', cmd, reply);
            responses.push(reply);
          }
        }
      }
    }

    return concatChunks(responses);
  }

  private handleMspCommand(
    cmd: number,
    payload: Uint8Array,
    isV2: boolean,
    ctx: VirtualMspContext,
  ): Uint8Array {
    const reply = (data: Uint8Array = new Uint8Array(0), err = false) =>
      isV2 ? encodeMspV2(cmd, data, err) : encodeMspV1(cmd, data, err);

    const meta = BOARD_MSP_META[ctx.fcBoardId] ?? BOARD_MSP_META.speedybee_f405_v4;
    const bf = ctx.betaflightConfig;
    const sub = ctx.report.subsystems;

    switch (cmd) {
      case MSP_CMD.MSP_API_VERSION:
        return reply(new Uint8Array([0, 1, 46])); // Protocol 0, API 1.46 (Betaflight 4.5)

      case MSP_CMD.MSP_FC_VARIANT:
        return reply(asciiBytes('BTFL'));

      case MSP_CMD.MSP_FC_VERSION:
        return reply(new Uint8Array([4, 5, 1])); // Betaflight 4.5.1

      case MSP_CMD.MSP_BOARD_INFO: {
        const targetBytes = asciiBytes(meta.target);
        const boardBytes = asciiBytes(meta.target);
        const mfgBytes = asciiBytes(meta.mfg);
        const buf = new Uint8Array(
          4 + 2 + 1 + 1 + 1 + targetBytes.length + 1 + boardBytes.length + 1 + mfgBytes.length + 32 + 1 + 1 + 2 + 1,
        );
        const dv = new DataView(buf.buffer);
        let p = 0;
        buf.set(asciiBytes(meta.id4), p);
        p += 4;
        dv.setUint16(p, 0, true); // hw revision
        p += 2;
        buf[p++] = 2; // FC type (OSD)
        buf[p++] = 0x05; // target capabilities (VCP + softserial/config)
        buf[p++] = targetBytes.length;
        buf.set(targetBytes, p);
        p += targetBytes.length;
        buf[p++] = boardBytes.length;
        buf.set(boardBytes, p);
        p += boardBytes.length;
        buf[p++] = mfgBytes.length;
        buf.set(mfgBytes, p);
        p += mfgBytes.length;
        p += 32; // signature (zeros)
        buf[p++] = meta.mcuId;
        buf[p++] = 2; // configurationState = CONFIGURED
        dv.setUint16(p, 8000, true); // gyro sampleRateHz
        p += 2;
        buf[p++] = 0; // configurationProblems
        return reply(buf);
      }

      case MSP_CMD.MSP_BUILD_INFO:
        return reply(asciiBytes('Jan 02 202712:00:00drnbld1'));

      case MSP_CMD.MSP_NAME:
        return reply(asciiBytes((bf.craftName ?? 'DRONEBUILD').slice(0, 16)));

      case MSP_CMD.MSP_SET_NAME: {
        const name = Array.from(payload)
          .filter((c) => c >= 32 && c <= 126)
          .map((c) => String.fromCharCode(c))
          .join('')
          .trim()
          .slice(0, 16);
        const next: BetaflightConfig = { ...bf, craftName: name || 'DRONEBUILD' };
        ctx.onConfigChanged?.(next);
        return reply();
      }

      case MSP_CMD.MSP_UID:
        return reply(new Uint8Array([0x44, 0x52, 0x4f, 0x4e, 0x45, 0x42, 0x4c, 0x44, 0x00, 0x04, 0x05, 0x04]));

      case MSP_CMD.MSP_STATUS:
      case MSP_CMD.MSP_STATUS_EX: {
        const isEx = cmd === MSP_CMD.MSP_STATUS_EX;
        const buf = new Uint8Array(isEx ? 22 : 20);
        const dv = new DataView(buf.buffer);
        const i2cErr = ctx.report.faults.some((f) => f.code === 'I2C_SWAP_ERROR') ? 4 : 0;
        let sensors = (1 << 0) | (1 << 5); // ACC + GYRO
        if (sub.compassLinked) sensors |= 1 << 2; // MAG
        if (sub.gpsUartLinked && bf.gpsUart !== null) sensors |= 1 << 3; // GPS
        const modeFlags = sub.txArmed ? 1 : 0;
        const flagsList = sub.armingDisableFlags ?? [];
        const disableMask = buildArmingDisableBitmask(flagsList);

        dv.setUint16(0, 125, true); // cycleTime 125us (8kHz)
        dv.setUint16(2, i2cErr, true);
        dv.setUint16(4, sensors, true);
        dv.setUint32(6, modeFlags, true);
        buf[10] = 0; // currentPidProfileIndex
        dv.setUint16(11, sub.fcPowered ? 16 : 0, true); // cpuLoad %
        if (isEx) {
          buf[13] = 3; // numProfiles
          buf[14] = 0; // rateProfile
          buf[15] = 0; // byteCount of additional mode flags
          buf[16] = 26; // armingDisableFlagsCount
          dv.setUint32(17, disableMask, true);
          buf[21] = 0; // configStateFlags
        } else {
          dv.setUint16(13, 125, true);
          buf[15] = 26;
          dv.setUint32(16, disableMask, true);
        }
        return reply(buf);
      }

      case MSP_CMD.MSP_FEATURE_CONFIG: {
        const buf = new Uint8Array(4);
        const dv = new DataView(buf.buffer);
        let mask = (1 << 3) | (1 << 10) | (1 << 16) | (1 << 18); // RX_SERIAL + TELEMETRY + LED_STRIP + OSD
        if (bf.gpsUart !== null) mask |= 1 << 7; // GPS
        dv.setUint32(0, mask >>> 0, true);
        return reply(buf);
      }

      case MSP_CMD.MSP_SET_FEATURE_CONFIG: {
        if (payload.length >= 4) {
          const mask = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint32(0, true);
          const gpsOn = (mask & (1 << 7)) !== 0;
          const profile = FC_BOARD_PROFILES[ctx.fcBoardId];
          const next: BetaflightConfig = {
            ...bf,
            gpsUart: gpsOn ? (bf.gpsUart ?? profile.gpsUartNum) : null,
          };
          ctx.onConfigChanged?.(next);
        }
        return reply();
      }

      case MSP_CMD.MSP_BOARD_ALIGNMENT_CONFIG:
        return reply(new Uint8Array(6)); // 0, 0, 0 deg

      case MSP_CMD.MSP_MIXER_CONFIG:
        return reply(new Uint8Array([3, bf.propsOut ? 1 : 0])); // 3 = QUADX

      case MSP_CMD.MSP_SET_MIXER_CONFIG: {
        if (payload.length >= 2) {
          const next: BetaflightConfig = { ...bf, propsOut: payload[1] !== 0 };
          ctx.onConfigChanged?.(next);
        }
        return reply();
      }

      case MSP_CMD.MSP_RX_CONFIG: {
        const buf = new Uint8Array(24);
        const dv = new DataView(buf.buffer);
        buf[0] = RX_PROVIDER_TO_CODE[bf.rxProtocol] ?? 9;
        dv.setUint16(1, 1900, true); // maxcheck
        dv.setUint16(3, 1500, true); // midrc
        dv.setUint16(5, 1050, true); // mincheck
        buf[7] = 0; // spektrum_sat_bind
        dv.setUint16(8, 885, true); // rx_min_usec
        dv.setUint16(10, 2115, true); // rx_max_usec
        return reply(buf);
      }

      case MSP_CMD.MSP_SET_RX_CONFIG: {
        if (payload.length >= 1) {
          const proto = CODE_TO_RX_PROVIDER[payload[0]];
          if (proto) {
            ctx.onConfigChanged?.({ ...bf, rxProtocol: proto });
          }
        }
        return reply();
      }

      case MSP_CMD.MSP_RX_MAP:
        return reply(new Uint8Array([0, 1, 3, 2, 4, 5, 6, 7])); // AETR1234

      case MSP_CMD.MSP_CF_SERIAL_CONFIG:
      case MSP_CMD.MSP2_COMMON_SERIAL_CONFIG: {
        const use32 = cmd === MSP_CMD.MSP2_COMMON_SERIAL_CONFIG;
        const portIds = [20, 0, 1, 2, 3, 4, 5]; // USB VCP + UART1..6
        const stride = use32 ? 9 : 7;
        const buf = new Uint8Array(portIds.length * stride);
        const dv = new DataView(buf.buffer);
        portIds.forEach((id, idx) => {
          const off = idx * stride;
          let mask = 0;
          if (id === 20) {
            mask = SERIAL_FUNC_MSP;
          } else {
            const uartNum = id + 1;
            if (bf.serialRxUart === uartNum) mask |= SERIAL_FUNC_RX_SERIAL;
            if (bf.gpsUart === uartNum) mask |= SERIAL_FUNC_GPS;
            if (bf.vtxSaUart === uartNum) mask |= SERIAL_FUNC_VTX_SMARTAUDIO;
          }
          buf[off] = id;
          if (use32) {
            dv.setUint32(off + 1, mask >>> 0, true);
            buf[off + 5] = 5; // MSP 115200
            buf[off + 6] = 4; // GPS 57600
            buf[off + 7] = 0; // Telemetry AUTO
            buf[off + 8] = 5; // Blackbox 115200
          } else {
            dv.setUint16(off + 1, mask & 0xffff, true);
            buf[off + 3] = 5;
            buf[off + 4] = 4;
            buf[off + 5] = 0;
            buf[off + 6] = 5;
          }
        });
        return reply(buf);
      }

      case MSP_CMD.MSP_SET_CF_SERIAL_CONFIG:
      case MSP_CMD.MSP2_COMMON_SET_SERIAL_CONFIG: {
        const use32 = cmd === MSP_CMD.MSP2_COMMON_SET_SERIAL_CONFIG;
        const stride = use32 ? 9 : 7;
        const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
        let serialRxUart: number | null = null;
        let gpsUart: number | null = null;
        let vtxSaUart: number | null = null;
        for (let off = 0; off + stride <= payload.length; off += stride) {
          const id = payload[off];
          const mask = use32 ? dv.getUint32(off + 1, true) : dv.getUint16(off + 1, true);
          if (id <= 7) {
            const uartNum = id + 1;
            if ((mask & SERIAL_FUNC_RX_SERIAL) !== 0) serialRxUart = uartNum;
            if ((mask & SERIAL_FUNC_GPS) !== 0) gpsUart = uartNum;
            if ((mask & SERIAL_FUNC_VTX_SMARTAUDIO) !== 0) vtxSaUart = uartNum;
          }
        }
        ctx.onConfigChanged?.({
          ...bf,
          serialRxUart,
          gpsUart,
          vtxSaUart,
        });
        return reply();
      }

      case MSP_CMD.MSP_BOXNAMES:
        return reply(asciiBytes('ARM;ANGLE;BEEPER;GPS RESCUE;'));

      case MSP_CMD.MSP_BOXIDS:
        return reply(new Uint8Array([0, 1, 13, 46]));

      case MSP_CMD.MSP_MODE_RANGES: {
        const buf = new Uint8Array(20 * 4);
        // Slot 0: ARM (boxId 0) on AUX1 (idx 0), 1800..2100 -> steps 36..48
        buf[0] = 0;
        buf[1] = 0;
        buf[2] = bf.armAuxEnabled ? 36 : 0;
        buf[3] = bf.armAuxEnabled ? 48 : 0;
        // Slot 1: ANGLE (boxId 1) on AUX2 (idx 1), 1300..1700 -> steps 16..32
        buf[4] = 1;
        buf[5] = 1;
        buf[6] = bf.angleAuxEnabled ? 16 : 0;
        buf[7] = bf.angleAuxEnabled ? 32 : 0;
        // Slot 2: BEEPER (boxId 13) on AUX3 (idx 2), 1800..2100
        buf[8] = 13;
        buf[9] = 2;
        buf[10] = bf.beeperAuxEnabled ? 36 : 0;
        buf[11] = bf.beeperAuxEnabled ? 48 : 0;
        // Slot 3: GPS RESCUE (boxId 46) on AUX4 (idx 3), 1800..2100
        buf[12] = 46;
        buf[13] = 3;
        buf[14] = bf.gpsRescueEnabled ? 36 : 0;
        buf[15] = bf.gpsRescueEnabled ? 48 : 0;
        return reply(buf);
      }

      case MSP_CMD.MSP_SET_MODE_RANGE: {
        if (payload.length >= 5) {
          const boxId = payload[1];
          const startStep = payload[3];
          const endStep = payload[4];
          const enabled = endStep > startStep;
          const next = { ...bf };
          if (boxId === 0) next.armAuxEnabled = enabled;
          else if (boxId === 1) next.angleAuxEnabled = enabled;
          else if (boxId === 13) next.beeperAuxEnabled = enabled;
          else if (boxId === 46) next.gpsRescueEnabled = enabled;
          ctx.onConfigChanged?.(next);
        }
        return reply();
      }

      case MSP_CMD.MSP_MOTOR: {
        const buf = new Uint8Array(16);
        const dv = new DataView(buf.buffer);
        for (let i = 0; i < 4; i++) {
          const idx = (i + 1) as 1 | 2 | 3 | 4;
          const ms = sub.motors[i];
          const testPwm = ctx.motorTestPwm[idx] ?? 1000;
          let pwm = 1000;
          if (testPwm > 1000) {
            pwm = testPwm;
          } else if (ms?.spinning) {
            pwm = Math.round(1070 + (ms.throttlePct ?? 0.15) * 930);
          }
          dv.setUint16(i * 2, Math.max(1000, Math.min(2000, pwm)), true);
        }
        return reply(buf);
      }

      case MSP_CMD.MSP_SET_MOTOR: {
        if (payload.length >= 8) {
          const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
          const next: Record<1 | 2 | 3 | 4, number> = {
            1: Math.max(1000, Math.min(2000, dv.getUint16(0, true))),
            2: Math.max(1000, Math.min(2000, dv.getUint16(2, true))),
            3: Math.max(1000, Math.min(2000, dv.getUint16(4, true))),
            4: Math.max(1000, Math.min(2000, dv.getUint16(6, true))),
          };
          ctx.onMotorTestChanged?.(next);
        }
        return reply();
      }

      case MSP_CMD.MSP_MOTOR_CONFIG: {
        const buf = new Uint8Array(10);
        const dv = new DataView(buf.buffer);
        dv.setUint16(0, 1070, true); // minthrottle
        dv.setUint16(2, 2000, true); // maxthrottle
        dv.setUint16(4, 1000, true); // mincommand
        buf[6] = 4; // motorCount
        buf[7] = 14; // motorPoles (2306 brushless)
        buf[8] = 1; // useDshotTelemetry
        buf[9] = 0;
        return reply(buf);
      }

      case MSP_CMD.MSP_ADVANCED_CONFIG: {
        const buf = new Uint8Array(8);
        buf[0] = 1; // gyro_sync_denom
        buf[1] = 1; // pid_process_denom
        buf[2] = 0; // use_unsyncedPwm
        buf[3] = DSHOT_TO_CODE[bf.dshotProtocol ?? 'DSHOT600'] ?? 7;
        return reply(buf);
      }

      case MSP_CMD.MSP_SET_ADVANCED_CONFIG: {
        if (payload.length >= 4) {
          const proto = CODE_TO_DSHOT[payload[3]];
          if (proto) {
            ctx.onConfigChanged?.({ ...bf, dshotProtocol: proto });
          }
        }
        return reply();
      }

      case MSP_CMD.MSP_RC: {
        const buf = new Uint8Array(16);
        const dv = new DataView(buf.buffer);
        const rxLive = sub.elrsLinked && sub.bfPortsReady && sub.bfReceiverReady;
        const channels = rxLive
          ? [
              ctx.txState.rollUs ?? 1500,
              ctx.txState.pitchUs ?? 1500,
              ctx.txState.yawUs ?? 1500,
              1000 + Math.round((ctx.txState.throttlePct ?? 0) * 10),
              ctx.txState.aux1Us ?? (ctx.txState.armed ? 2000 : 1000),
              ctx.txState.aux2Us ?? 1500,
              ctx.txState.aux3Us ?? 1000,
              ctx.txState.aux4Us ?? 1000,
            ]
          : [1500, 1500, 1500, 885, 1000, 1000, 1000, 1000];
        for (let i = 0; i < 8; i++) {
          dv.setUint16(i * 2, Math.max(885, Math.min(2115, channels[i])), true);
        }
        return reply(buf);
      }

      case MSP_CMD.MSP_RAW_GPS: {
        const buf = new Uint8Array(16);
        const dv = new DataView(buf.buffer);
        const gpsLive = sub.gpsUartLinked && bf.gpsUart !== null;
        buf[0] = gpsLive ? 2 : 0; // 3D fix
        buf[1] = gpsLive ? 14 : 0; // 14 satellites (M10)
        dv.setInt32(2, gpsLive ? 145995120 : 0, true); // lat * 1e7
        dv.setInt32(6, gpsLive ? 1209842200 : 0, true); // lon * 1e7
        dv.setUint16(10, gpsLive ? 32 : 0, true); // alt m
        return reply(buf);
      }

      case MSP_CMD.MSP_GPS_CONFIG:
        return reply(new Uint8Array([1, 0, 1, 1, 0, 0])); // UBLOX + AutoBaud + AutoConfig

      case MSP_CMD.MSP_ATTITUDE:
        return reply(new Uint8Array(6)); // flat on ESD workbench (0, 0, 0)

      case MSP_CMD.MSP_ANALOG: {
        const buf = new Uint8Array(9);
        const dv = new DataView(buf.buffer);
        const volts = ctx.report.batteryVoltage;
        const amps = ctx.report.estimatedCurrentAmps;
        const rssi = sub.elrsLinked && sub.bfPortsReady && sub.bfReceiverReady ? 1023 : 0;
        buf[0] = Math.min(255, Math.round(volts * 10));
        dv.setUint16(1, 0, true); // mAhDrawn
        dv.setUint16(3, rssi, true);
        dv.setInt16(5, Math.round(amps * 100), true);
        dv.setUint16(7, Math.round(volts * 100), true);
        return reply(buf);
      }

      case MSP_CMD.MSP_BATTERY_STATE: {
        const buf = new Uint8Array(10);
        const dv = new DataView(buf.buffer);
        const volts = ctx.report.batteryVoltage;
        const amps = ctx.report.estimatedCurrentAmps;
        const cells = volts > 1 ? ctx.report.packCells : 0;
        buf[0] = cells;
        dv.setUint16(1, ctx.report.packCells === 6 ? 1300 : 1500, true);
        buf[3] = Math.min(255, Math.round(volts * 10));
        dv.setUint16(4, 0, true);
        dv.setUint16(6, Math.round(amps * 100), true);
        buf[8] = cells === 0 ? 3 : ctx.report.smokeStopperTripped ? 2 : 0;
        dv.setUint16(9, Math.round(volts * 100), true);
        return reply(buf);
      }

      case MSP_CMD.MSP_BATTERY_CONFIG: {
        const buf = new Uint8Array(13);
        const dv = new DataView(buf.buffer);
        buf[0] = 33; // min cell 3.3V
        buf[1] = 43; // max cell 4.3V
        buf[2] = 35; // warning cell 3.5V
        dv.setUint16(3, 1500, true);
        buf[5] = 1; // voltageMeterSource = ADC
        buf[6] = 1; // currentMeterSource = ADC
        return reply(buf);
      }

      case MSP_CMD.MSP_ACC_CALIBRATION:
        ctx.onCalibrateAcc?.();
        return reply();

      case MSP_CMD.MSP_EEPROM_WRITE:
      case MSP_CMD.MSP_REBOOT:
        ctx.onSaveReboot?.();
        return reply();

      default:
        return reply(new Uint8Array(0), true);
    }
  }

  /** Execute a single authentic Betaflight CLI command against live sandbox state. */
  public runCliCommand(rawLine: string, ctx: VirtualMspContext): CliResult {
    const line = rawLine.trim();
    const lower = line.toLowerCase();
    const meta = BOARD_MSP_META[ctx.fcBoardId] ?? BOARD_MSP_META.speedybee_f405_v4;
    const profile = FC_BOARD_PROFILES[ctx.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
    const bf = ctx.betaflightConfig;
    const sub = ctx.report.subsystems;

    if (!line || line.startsWith('#')) {
      return { output: '', exitedCli: false, rebooted: false, configChanged: false };
    }

    if (lower === 'help') {
      return {
        output: [
          'Available Betaflight 4.5 CLI commands:',
          '  version            - Show firmware & board target',
          '  status             - Live MCU, voltage, current & Arming Disable Flags',
          '  diff / diff all    - Export current configuration snippet',
          '  serial             - View or configure UART ports (e.g. serial 1 64 115200 57600 0 115200)',
          '  resource           - View FC physical pin mappings',
          '  set <key> = <val>  - Modify serialrx_provider, yaw_motors_reversed, motor_pwm_protocol, craft_name',
          '  feature [+-]GPS    - Enable/disable GPS feature',
          '  aux ...            - Configure ARM / BEEPER / GPS RESCUE mode ranges',
          '  defaults           - Reset FC settings to stock defaults',
          '  save / exit        - Save EEPROM & reboot flight controller',
        ].join('\n'),
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower === 'version') {
      return {
        output: [
          `# Betaflight / ${meta.mcuName} 4.5.1 Jan 02 2027 / 12:00:00 (drnbld1) MSP API: 1.46`,
          `# config manufacturer_id: ${meta.mfg}, board_name: ${meta.target}, version: 0.10.0-mvp`,
        ].join('\n'),
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower === 'status') {
      const flags = sub.armingDisableFlags.length > 0 ? sub.armingDisableFlags.join(' ') : 'NONE';
      const sensors = [
        'ACC',
        'GYRO',
        sub.compassLinked ? 'MAG' : '',
        sub.gpsUartLinked && bf.gpsUart !== null ? 'GPS' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return {
        output: [
          `MCU ${meta.mcuName} Clock=168MHz (8kHz/8kHz)`,
          `Voltage: ${ctx.report.batteryVoltage.toFixed(2)}V (${ctx.report.batteryVoltage > 1 ? `${ctx.report.packCells}S` : 'USB ONLY'}) · Current: ${ctx.report.estimatedCurrentAmps.toFixed(2)}A`,
          `Sensors: ${sensors}`,
          `ELRS Link: ${sub.elrsLinked ? 'LOCKED' : 'NO RX'} · GPS: ${sub.gpsUartLinked && bf.gpsUart !== null ? '3D FIX (14 sats)' : 'NO FIX'} · Motors: ${sub.motorsReadyCount}/4`,
          `Cycle Time: 125us, CPU Load: 16%`,
          `Arming disable flags: ${flags}`,
        ].join('\n'),
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower === 'diff' || lower === 'diff all' || lower === 'dump') {
      return {
        output: this.generateDiffAll(ctx),
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower === 'resource') {
      return {
        output: [
          `# ${profile.name} (${meta.target}) Pin Resources`,
          'resource MOTOR 1 B06',
          'resource MOTOR 2 B07',
          'resource MOTOR 3 B08',
          'resource MOTOR 4 B09',
          `resource SERIAL_TX ${profile.elrsUartNum} A02  # ELRS (${profile.elrsUartLabel})`,
          `resource SERIAL_RX ${profile.elrsUartNum} A03`,
          `resource SERIAL_TX ${profile.gpsUartNum} C06  # GPS (${profile.gpsUartLabel})`,
          `resource SERIAL_RX ${profile.gpsUartNum} C07`,
          `resource SERIAL_TX ${profile.vtxUartNum} A09  # VTX SmartAudio`,
          'resource I2C_SCL 1 B08',
          'resource I2C_SDA 1 B09',
          'resource LED_STRIP 1 C09',
        ].join('\n'),
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower === 'serial') {
      const lines = ['serial 20 1 115200 57600 0 115200'];
      for (let u = 1; u <= 6; u++) {
        let mask = 0;
        if (bf.serialRxUart === u) mask |= SERIAL_FUNC_RX_SERIAL;
        if (bf.gpsUart === u) mask |= SERIAL_FUNC_GPS;
        if (bf.vtxSaUart === u) mask |= SERIAL_FUNC_VTX_SMARTAUDIO;
        lines.push(`serial ${u - 1} ${mask} 115200 57600 0 115200`);
      }
      return { output: lines.join('\n'), exitedCli: false, rebooted: false, configChanged: false };
    }

    if (lower.startsWith('serial ')) {
      const parts = line.split(/\s+/);
      const portId = Number(parts[1]);
      const mask = Number(parts[2]);
      if (!Number.isNaN(portId) && !Number.isNaN(mask) && portId >= 0 && portId <= 5) {
        const uartNum = portId + 1;
        const next: BetaflightConfig = { ...bf };
        if ((mask & SERIAL_FUNC_RX_SERIAL) !== 0) next.serialRxUart = uartNum;
        else if (next.serialRxUart === uartNum) next.serialRxUart = null;
        if ((mask & SERIAL_FUNC_GPS) !== 0) next.gpsUart = uartNum;
        else if (next.gpsUart === uartNum) next.gpsUart = null;
        if ((mask & SERIAL_FUNC_VTX_SMARTAUDIO) !== 0) next.vtxSaUart = uartNum;
        else if (next.vtxSaUart === uartNum) next.vtxSaUart = null;
        ctx.onConfigChanged?.(next);
        return {
          output: `serial ${portId} ${mask} 115200 57600 0 115200`,
          exitedCli: false,
          rebooted: false,
          configChanged: true,
        };
      }
      return {
        output: '### ERROR IN serial: use "serial <0..5> <mask> 115200 57600 0 115200" (64=RX, 128=GPS, 2048=VTX)',
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower.startsWith('feature ')) {
      const arg = line.slice(8).trim().toUpperCase();
      if (arg === 'GPS') {
        ctx.onConfigChanged?.({ ...bf, gpsUart: bf.gpsUart ?? profile.gpsUartNum });
        return { output: 'Enabled GPS', exitedCli: false, rebooted: false, configChanged: true };
      }
      if (arg === '-GPS') {
        ctx.onConfigChanged?.({ ...bf, gpsUart: null });
        return { output: 'Disabled GPS', exitedCli: false, rebooted: false, configChanged: true };
      }
      return { output: `Feature ${arg} acknowledged`, exitedCli: false, rebooted: false, configChanged: false };
    }

    if (lower.startsWith('aux ')) {
      const parts = line.split(/\s+/);
      const boxId = Number(parts[2]);
      const start = Number(parts[4] ?? 900);
      const end = Number(parts[5] ?? 900);
      const on = end > start;
      const next = { ...bf };
      if (boxId === 0) next.armAuxEnabled = on;
      else if (boxId === 1) next.angleAuxEnabled = on;
      else if (boxId === 13) next.beeperAuxEnabled = on;
      else if (boxId === 46) next.gpsRescueEnabled = on;
      ctx.onConfigChanged?.(next);
      return { output: line, exitedCli: false, rebooted: false, configChanged: true };
    }

    if (lower.startsWith('set ')) {
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) {
        return { output: '### ERROR: expected "set <param> = <value>"', exitedCli: false, rebooted: false, configChanged: false };
      }
      const key = line.slice(4, eqIdx).trim().toLowerCase();
      const val = line.slice(eqIdx + 1).trim().toUpperCase();
      const next = { ...bf };

      if (key === 'serialrx_provider') {
        if (val === 'CRSF' || val === 'SBUS' || val === 'IBUS') {
          next.rxProtocol = val;
          ctx.onConfigChanged?.(next);
          return { output: `serialrx_provider set to ${val}`, exitedCli: false, rebooted: false, configChanged: true };
        }
        return { output: '### ERROR: supported providers are CRSF, SBUS, IBUS', exitedCli: false, rebooted: false, configChanged: false };
      }
      if (key === 'yaw_motors_reversed') {
        next.propsOut = val === 'ON' || val === '1' || val === 'TRUE';
        ctx.onConfigChanged?.(next);
        return {
          output: `yaw_motors_reversed set to ${next.propsOut ? 'ON (Props-Out)' : 'OFF (Props-In)'}`,
          exitedCli: false,
          rebooted: false,
          configChanged: true,
        };
      }
      if (key === 'motor_pwm_protocol') {
        if (val === 'DSHOT600' || val === 'DSHOT300' || val === 'DSHOT150') {
          next.dshotProtocol = val;
          ctx.onConfigChanged?.(next);
          return { output: `motor_pwm_protocol set to ${val}`, exitedCli: false, rebooted: false, configChanged: true };
        }
        return { output: '### ERROR: use DSHOT600, DSHOT300, or DSHOT150', exitedCli: false, rebooted: false, configChanged: false };
      }
      if (key === 'craft_name') {
        next.craftName = line.slice(eqIdx + 1).trim().slice(0, 16) || 'DRONEBUILD';
        ctx.onConfigChanged?.(next);
        return { output: `craft_name set to ${next.craftName}`, exitedCli: false, rebooted: false, configChanged: true };
      }
      if (key === 'vtx_band') {
        const b = Math.max(1, Math.min(5, Number(val) || 5));
        next.vtxBand = b;
        ctx.onConfigChanged?.(next);
        return { output: `vtx_band set to ${b}`, exitedCli: false, rebooted: false, configChanged: true };
      }
      if (key === 'vtx_channel') {
        const ch = Math.max(1, Math.min(8, Number(val) || 1));
        next.vtxChannel = ch;
        ctx.onConfigChanged?.(next);
        return { output: `vtx_channel set to ${ch}`, exitedCli: false, rebooted: false, configChanged: true };
      }
      return {
        output: `### Unknown parameter "${key}" (try: serialrx_provider, yaw_motors_reversed, motor_pwm_protocol, craft_name, vtx_band, vtx_channel)`,
        exitedCli: false,
        rebooted: false,
        configChanged: false,
      };
    }

    if (lower === 'defaults') {
      const stock = createDefaultBetaflightConfig(ctx.fcBoardId, true);
      ctx.onConfigChanged?.(stock);
      return {
        output: 'Resetting to stock board defaults... Type "save" to reboot.',
        exitedCli: false,
        rebooted: false,
        configChanged: true,
      };
    }

    if (lower === 'save') {
      ctx.onSaveReboot?.();
      return {
        output: 'Saving...\nRebooting flight controller...',
        exitedCli: true,
        rebooted: true,
        configChanged: false,
      };
    }

    if (lower === 'exit') {
      return {
        output: 'Leaving CLI mode, unsaved changes discarded.',
        exitedCli: true,
        rebooted: false,
        configChanged: false,
      };
    }

    return {
      output: `### Unknown command "${line}" — type "help" for available commands.`,
      exitedCli: false,
      rebooted: false,
      configChanged: false,
    };
  }

  /** Generate an authentic Betaflight `diff all` text snippet reflecting live sandbox state. */
  public generateDiffAll(ctx: VirtualMspContext): string {
    const meta = BOARD_MSP_META[ctx.fcBoardId] ?? BOARD_MSP_META.speedybee_f405_v4;
    const bf = ctx.betaflightConfig;
    const lines: string[] = [
      `# diff all`,
      `# version`,
      `# Betaflight / ${meta.mcuName} 4.5.1 Jan 02 2027 (drnbld1)`,
      `board_name ${meta.target}`,
      `manufacturer_id ${meta.mfg}`,
      ``,
      `# name: ${bf.craftName ?? 'DRONEBUILD'}`,
      ``,
      `# serial`,
      `serial 20 1 115200 57600 0 115200`,
    ];
    for (let u = 1; u <= 6; u++) {
      let mask = 0;
      if (bf.serialRxUart === u) mask |= SERIAL_FUNC_RX_SERIAL;
      if (bf.gpsUart === u) mask |= SERIAL_FUNC_GPS;
      if (bf.vtxSaUart === u) mask |= SERIAL_FUNC_VTX_SMARTAUDIO;
      if (mask > 0) {
        lines.push(`serial ${u - 1} ${mask} 115200 57600 0 115200`);
      }
    }
    lines.push(
      ``,
      `# feature`,
      bf.gpsUart !== null ? `feature GPS` : `feature -GPS`,
      `feature OSD`,
      ``,
      `# aux`,
      `aux 0 0 0 ${bf.armAuxEnabled ? '1800 2100' : '900 900'} 0 0`,
      `aux 1 1 1 ${bf.angleAuxEnabled ? '1300 1700' : '900 900'} 0 0`,
      `aux 2 13 2 ${bf.beeperAuxEnabled ? '1800 2100' : '900 900'} 0 0`,
      `aux 3 46 3 ${bf.gpsRescueEnabled ? '1800 2100' : '900 900'} 0 0`,
      ``,
      `# master`,
      `set serialrx_provider = ${bf.rxProtocol}`,
      `set yaw_motors_reversed = ${bf.propsOut ? 'ON' : 'OFF'}`,
      `set motor_pwm_protocol = ${bf.dshotProtocol ?? 'DSHOT600'}`,
      `set craft_name = ${bf.craftName ?? 'DRONEBUILD'}`,
      `set vtx_band = ${bf.vtxBand ?? 5}`,
      `set vtx_channel = ${bf.vtxChannel ?? 1}`,
      `save`,
    );
    return lines.join('\n');
  }

  /** Import a multi-line Betaflight `diff all` text block directly into the sandbox FC. */
  public importCliDiff(diffText: string, ctx: VirtualMspContext): { applied: number; log: string[] } {
    const lines = diffText.split(/\r?\n/);
    let applied = 0;
    const log: string[] = [];
    let workingCfg: BetaflightConfig = { ...ctx.betaflightConfig };

    const proxyCtx: VirtualMspContext = {
      ...ctx,
      get betaflightConfig() {
        return workingCfg;
      },
      onConfigChanged: (next) => {
        workingCfg = next;
      },
    };

    for (const raw of lines) {
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('board_name') || trimmed.startsWith('manufacturer_id')) {
        continue;
      }
      if (trimmed.toLowerCase() === 'save' || trimmed.toLowerCase() === 'exit') {
        continue;
      }
      const res = this.runCliCommand(trimmed, proxyCtx);
      if (res.configChanged) {
        applied++;
        log.push(`✓ ${res.output}`);
      }
    }

    if (applied > 0) {
      ctx.onConfigChanged?.(workingCfg);
      ctx.onSaveReboot?.();
    }
    return { applied, log };
  }
}
