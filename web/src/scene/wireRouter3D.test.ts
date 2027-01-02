import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FULL_BUILD_REFERENCE_WIRES } from '../game/levels';
import {
  DEFAULT_HARDWARE_SELECTION,
  FC_BOARD_PROFILES,
  getEffectivePadLocalPos,
  HARDWARE_CATALOG,
  PAD_BY_ID,
  STACK_HOLE_OFFSET,
  WIRE_GAUGE_META,
} from '../sim/hardwareCatalog';
import {
  computeFpvWirePath,
  pointInsideBox,
  type ObstacleBox,
} from './wireRouter3D';

function buildCatalogObstacles(layout: 'spread' | 'stack'): ObstacleBox[] {
  const fcProfile = FC_BOARD_PROFILES[DEFAULT_HARDWARE_SELECTION.fcBoardId];
  const boxes: ObstacleBox[] = HARDWARE_CATALOG.map((comp) => {
    const pos = layout === 'spread' ? comp.spreadPos : comp.stackPos;
    const size = comp.id === 'fc' ? fcProfile.size : comp.size;
    return {
      id: comp.id,
      componentId: comp.id,
      minX: pos.x - size.x * 0.5,
      maxX: pos.x + size.x * 0.5,
      minY: pos.y - size.y * 0.5,
      maxY: pos.y + size.y * 0.5,
      minZ: pos.z - size.z * 0.5,
      maxZ: pos.z + size.z * 0.5,
    };
  });

  if (layout === 'stack') {
    const s = STACK_HOLE_OFFSET;
    [
      [-s, -s],
      [s, -s],
      [-s, s],
      [s, s],
    ].forEach(([ox, oz], idx) => {
      boxes.push({
        id: `standoff_${idx}`,
        componentId: 'standoff',
        minX: ox - 0.18,
        maxX: ox + 0.18,
        minY: 0.16,
        maxY: 1.7,
        minZ: oz - 0.18,
        maxZ: oz + 0.18,
      });
    });
  }
  return boxes;
}

function getWorldPad(padId: string, layout: 'spread' | 'stack') {
  const pad = PAD_BY_ID[padId]!;
  const comp = HARDWARE_CATALOG.find((c) => c.id === pad.componentId)!;
  const base = layout === 'spread' ? comp.spreadPos : comp.stackPos;
  const local = getEffectivePadLocalPos(padId, DEFAULT_HARDWARE_SELECTION);
  return { x: base.x + local.x, y: base.y + local.y, z: base.z + local.z };
}

describe('wireRouter3D — Obstacle-Aware FPV Cable Routing & Zero PCB Clipping', () => {
  it('routes Stack XT60 12 AWG battery leads strictly BELOW the FC PCB with zero piercing', () => {
    const obstacles = buildCatalogObstacles('stack');
    const fcBox = obstacles.find((o) => o.componentId === 'fc')!;

    for (const [fromId, toId, lane] of [
      ['battery:neg', 'esc:bat_neg', -0.5],
      ['battery:pos', 'esc:bat_pos', 0.5],
    ] as const) {
      const routed = computeFpvWirePath({
        fromComponentId: 'battery',
        toComponentId: 'esc',
        start: getWorldPad(fromId, 'stack'),
        end: getWorldPad(toId, 'stack'),
        pairKey: 'battery|esc',
        laneOffset: lane,
        radius: 0.095,
        stackBlend: 1,
        obstacles,
      });

      const curve = new THREE.CatmullRomCurve3(
        routed.controlPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
        false,
        'centripetal',
        0.25,
      );
      const samples = curve.getPoints(36);

      for (const pt of samples) {
        // Must NEVER enter the solid FC PCB volume
        expect(pointInsideBox(pt, fcBox, 0.05)).toBe(false);
        // Everywhere underneath the FC overhang (z <= fcBox.maxZ), must stay well below FC bottom (1.34)
        if (pt.z <= fcBox.maxZ + 0.1) {
          expect(pt.y).toBeLessThan(fcBox.minY - 0.3);
        }
      }
    }
  });

  it('routes Stack ESC<->FC 8-pin JST-SH ribbon cleanly through the inter-board air cavity without piercing ESC, FC, or colliding with XT60 leads', () => {
    const obstacles = buildCatalogObstacles('stack');
    const fcBox = obstacles.find((o) => o.componentId === 'fc')!;
    const escBox = obstacles.find((o) => o.componentId === 'esc')!;
    const standoffs = obstacles.filter((o) => o.componentId === 'standoff');

    const escFcPairs: [string, string][] = [
      ['esc:tel', 'fc:tel'],
      ['esc:curr', 'fc:curr'],
      ['esc:sig_m4', 'fc:m4'],
      ['esc:sig_m3', 'fc:m3'],
      ['esc:sig_m2', 'fc:m2'],
      ['esc:sig_m1', 'fc:m1'],
      ['esc:vbat_out', 'fc:vbat'],
      ['esc:gnd_out', 'fc:gnd'],
    ];

    escFcPairs.forEach(([escId, fcId], idx) => {
      const routed = computeFpvWirePath({
        fromComponentId: 'esc',
        toComponentId: 'fc',
        start: getWorldPad(escId, 'stack'),
        end: getWorldPad(fcId, 'stack'),
        pairKey: 'esc|fc',
        laneOffset: idx - 3.5,
        radius: 0.044,
        stackBlend: 1,
        obstacles,
      });

      const curve = new THREE.CatmullRomCurve3(
        routed.controlPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
        false,
        'centripetal',
        0.25,
      );
      const samples = curve.getPoints(40);

      // Ignore the very first & last 2 samples touching the solder pads themselves
      for (let i = 2; i < samples.length - 2; i++) {
        const pt = samples[i];
        // Must NEVER stab down into the solid ESC PCB
        expect(pointInsideBox(pt, escBox, -0.01)).toBe(false);
        // Must NEVER pierce the solid FC PCB interior
        expect(pointInsideBox(pt, fcBox, -0.01)).toBe(false);
        // Must NEVER clip through any M3 brass standoff
        for (const so of standoffs) {
          expect(pointInsideBox(pt, so, 0.02)).toBe(false);
        }
        // In the rear XT60 exit zone (z in [1.6, 2.5]), ribbon must stay well ABOVE XT60 power leads (y <= 0.58)
        if (pt.z >= 1.6 && pt.z <= 2.5 && pt.y < fcBox.minY) {
          expect(pt.y).toBeGreaterThan(0.75);
        }
      }
    });
  });

  it('keeps the entire 13-part Master Reference build clear of foreign component interiors in both Spread and Stack', () => {
    for (const layout of ['spread', 'stack'] as const) {
      const obstacles = buildCatalogObstacles(layout);
      const stackBlend = layout === 'stack' ? 1 : 0;

      for (const wire of FULL_BUILD_REFERENCE_WIRES) {
        const fromPad = PAD_BY_ID[wire.fromPadId];
        const toPad = PAD_BY_ID[wire.toPadId];
        if (!fromPad || !toPad) continue;

        const pairKey = [fromPad.componentId, toPad.componentId].sort().join('|');
        const radius = wire.awg ? WIRE_GAUGE_META[wire.awg].radius : 0.048;
        const routed = computeFpvWirePath({
          fromComponentId: fromPad.componentId,
          toComponentId: toPad.componentId,
          start: getWorldPad(wire.fromPadId, layout),
          end: getWorldPad(wire.toPadId, layout),
          pairKey,
          laneOffset: 0,
          radius,
          stackBlend,
          obstacles,
        });

        const curve = new THREE.CatmullRomCurve3(
          routed.controlPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
          false,
          'centripetal',
          0.25,
        );
        const samples = curve.getPoints(32);
        const foreign = obstacles.filter(
          (o) =>
            o.componentId !== fromPad.componentId &&
            o.componentId !== toPad.componentId &&
            o.componentId !== 'standoff',
        );

        for (let i = 2; i < samples.length - 2; i++) {
          const pt = samples[i];
          for (const obs of foreign) {
            expect(
              pointInsideBox(pt, obs, -0.02),
              `${layout} wire ${wire.fromPadId}->${wire.toPadId} penetrated ${obs.id} at (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}, ${pt.z.toFixed(2)})`,
            ).toBe(false);
          }
        }
      }
    }
  });
});
