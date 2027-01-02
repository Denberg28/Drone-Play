#!/usr/bin/env node
/**
 * Drone Build — Zero-Dependency Desktop MSP WebSocket & TCP Relay
 * Links the actual browser Betaflight Configurator (https://app.betaflight.com)
 * or Betaflight Desktop App (tcp://127.0.0.1:5761) directly to a Drone Build
 * browser tab running the Virtual MSP Flight Controller!
 *
 * Usage:
 *   node scripts/msp-ws-relay.mjs
 *
 * Endpoints:
 *   - Drone Build tab connects as FC:           ws://127.0.0.1:5761/fc
 *   - app.betaflight.com Manual Connection:     ws://127.0.0.1:5761/serial
 *   - Betaflight Desktop App Manual Connection: tcp://127.0.0.1:5761
 */

import crypto from 'node:crypto';
import net from 'node:net';

const PORT = Number(process.env.MSP_PORT || 5761);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

let fcClient = null;
let bfClient = null;

function wsAccept(key) {
  return crypto.createHash('sha1').update(key.trim() + WS_GUID).digest('base64');
}

function encodeWsBinary(buf) {
  const len = buf.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x82, len]);
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x82;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x82;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, buf]);
}

function attachWsDecoder(socket, onPayload) {
  let acc = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    acc = Buffer.concat([acc, chunk]);
    while (acc.length >= 2) {
      const opcode = acc[0] & 0x0f;
      const masked = (acc[1] & 0x80) !== 0;
      let len = acc[1] & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (acc.length < 4) return;
        len = acc.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (acc.length < 10) return;
        len = Number(acc.readBigUInt64BE(2));
        offset = 10;
      }
      const total = offset + (masked ? 4 : 0) + len;
      if (acc.length < total) return;

      const mask = masked ? acc.subarray(offset, offset + 4) : null;
      const dataStart = offset + (masked ? 4 : 0);
      const payload = Buffer.from(acc.subarray(dataStart, total));
      acc = acc.subarray(total);

      if (mask) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      }
      if (opcode === 0x8) {
        socket.end();
        return;
      }
      if (opcode === 0x9) {
        socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload]));
        continue;
      }
      if ((opcode === 0x1 || opcode === 0x2 || opcode === 0x0) && payload.length > 0) {
        onPayload(payload);
      }
    }
  });
}

function sendTo(peer, bytes) {
  if (!peer || peer.socket.destroyed) return;
  if (peer.mode === 'ws') {
    peer.socket.write(encodeWsBinary(bytes));
  } else {
    peer.socket.write(bytes);
  }
}

const server = net.createServer((socket) => {
  socket.setNoDelay(true);
  socket.once('data', (firstChunk) => {
    const head = firstChunk.toString('ascii', 0, Math.min(firstChunk.length, 4096));
    if (head.startsWith('GET ')) {
      const pathMatch = head.match(/^GET\s+([^\s]+)/);
      const keyMatch = head.match(/sec-websocket-key:\s*([^\r\n]+)/i);
      const reqPath = pathMatch ? pathMatch[1] : '/serial';
      if (!keyMatch) {
        socket.end('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n\r\nDrone Build MSP Relay Ready\r\n');
        return;
      }
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${wsAccept(keyMatch[1])}\r\n\r\n`,
      );
      const peer = { socket, mode: 'ws' };
      if (reqPath === '/fc') {
        fcClient?.socket.destroy();
        fcClient = peer;
        console.log('[Relay] Drone Build Virtual FC connected (/fc)');
        attachWsDecoder(socket, (payload) => sendTo(bfClient, payload));
        socket.on('close', () => {
          if (fcClient === peer) fcClient = null;
          console.log('[Relay] Drone Build Virtual FC disconnected');
        });
      } else {
        bfClient?.socket.destroy();
        bfClient = peer;
        console.log(`[Relay] Betaflight Web Client connected (${reqPath})`);
        attachWsDecoder(socket, (payload) => sendTo(fcClient, payload));
        socket.on('close', () => {
          if (bfClient === peer) bfClient = null;
          console.log('[Relay] Betaflight Web Client disconnected');
        });
      }
    } else {
      // Raw TCP Betaflight client (tcp://127.0.0.1:5761)
      const peer = { socket, mode: 'tcp' };
      bfClient?.socket.destroy();
      bfClient = peer;
      console.log('[Relay] Betaflight TCP Client connected');
      sendTo(fcClient, firstChunk);
      socket.on('data', (chunk) => sendTo(fcClient, chunk));
      socket.on('close', () => {
        if (bfClient === peer) bfClient = null;
        console.log('[Relay] Betaflight TCP Client disconnected');
      });
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Drone Build MSP Relay listening on 127.0.0.1:${PORT}`);
  console.log(`  1. In Drone Build -> Betaflight -> Live Link -> Click START BRIDGE`);
  console.log(`  2. In https://app.betaflight.com -> Manual Connection -> ws://127.0.0.1:${PORT}/serial`);
});
