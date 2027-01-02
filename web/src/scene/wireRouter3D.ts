/* 3D — Obstacle-Aware FPV Cable Management & Spread-to-Stack Wire Router
   Pure, DOM-free 3D geometric router that keeps every silicone wire clear of
   solid PCB slabs, M3 brass standoffs, LiPo pack, capacitor, motors, and
   peripherals in both Spread bench view and assembled Stack view. */

import type { ComponentId, Vec3 } from '../sim/types';

export interface ObstacleBox {
  id: string;
  componentId: ComponentId | 'standoff';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface WireRouteRequest {
  fromComponentId: ComponentId;
  toComponentId: ComponentId;
  start: Vec3;
  end: Vec3;
  pairKey: string;
  laneOffset: number;
  radius: number;
  stackBlend: number;
  waypoints?: Vec3[];
  obstacles: ObstacleBox[];
}

export interface RoutedWirePath {
  controlPoints: Vec3[];
  /** Preferred normalized parameter (0..1) where a cable-tie collar looks cleanest */
  tieT: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Strict interior check of a 3D point against an obstacle box expanded by margin */
export function pointInsideBox(p: Vec3, box: ObstacleBox, margin = 0): boolean {
  return (
    p.x > box.minX - margin &&
    p.x < box.maxX + margin &&
    p.y > box.minY - margin &&
    p.y < box.maxY + margin &&
    p.z > box.minZ - margin &&
    p.z < box.maxZ + margin
  );
}

/** Exact slab-method 3D segment vs. AABB intersection test */
export function segmentIntersectsBox(a: Vec3, b: Vec3, box: ObstacleBox, margin = 0): boolean {
  const minX = box.minX - margin;
  const maxX = box.maxX + margin;
  const minY = box.minY - margin;
  const maxY = box.maxY + margin;
  const minZ = box.minZ - margin;
  const maxZ = box.maxZ + margin;

  let tMin = 0;
  let tMax = 1;

  const checkAxis = (p0: number, p1: number, lo: number, hi: number): boolean => {
    const d = p1 - p0;
    if (Math.abs(d) < 1e-8) {
      return p0 > lo && p0 < hi;
    }
    let t1 = (lo - p0) / d;
    let t2 = (hi - p0) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin < tMax;
  };

  if (!checkAxis(a.x, b.x, minX, maxX)) return false;
  if (!checkAxis(a.y, b.y, minY, maxY)) return false;
  if (!checkAxis(a.z, b.z, minZ, maxZ)) return false;
  return tMax > tMin && tMax > 0.001 && tMin < 0.999;
}

/** Push a single intermediate point cleanly outside an obstacle box along the minimum-escape axis */
function pushPointOutOfBox(p: Vec3, box: ObstacleBox, margin: number): Vec3 {
  if (!pointInsideBox(p, box, margin)) return p;
  const minX = box.minX - margin;
  const maxX = box.maxX + margin;
  const minY = box.minY - margin;
  const maxY = box.maxY + margin;
  const minZ = box.minZ - margin;
  const maxZ = box.maxZ + margin;

  const dLeft = Math.abs(p.x - minX);
  const dRight = Math.abs(maxX - p.x);
  const dBack = Math.abs(maxZ - p.z);
  const dFront = Math.abs(p.z - minZ);
  const dTop = Math.abs(maxY - p.y);
  const dBottom = box.minY > 0.6 ? Math.abs(p.y - minY) : Number.POSITIVE_INFINITY;

  const best = Math.min(dLeft, dRight, dBack, dFront, dTop, dBottom);
  if (best === dLeft) return { x: minX, y: p.y, z: p.z };
  if (best === dRight) return { x: maxX, y: p.y, z: p.z };
  if (best === dFront) return { x: p.x, y: p.y, z: minZ };
  if (best === dBack) return { x: p.x, y: p.y, z: maxZ };
  if (best === dBottom) return { x: p.x, y: minY, z: p.z };
  return { x: p.x, y: maxY, z: p.z };
}

function polylineLength(pts: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(
      pts[i].x - pts[i - 1].x,
      pts[i].y - pts[i - 1].y,
      pts[i].z - pts[i - 1].z,
    );
  }
  return total;
}

function countSegmentCollisions(pts: Vec3[], obstacles: ObstacleBox[], margin: number): number {
  let hits = 0;
  // Skip first & last short solder-stub segments touching the endpoint pads themselves
  for (let i = 1; i < pts.length - 2; i++) {
    for (const obs of obstacles) {
      if (segmentIntersectsBox(pts[i], pts[i + 1], obs, margin)) {
        hits++;
      }
    }
  }
  return hits;
}

/** Route any intermediate segment around blocking solid obstacles using real FPV perimeter corridors */
function detourAroundObstacles(
  pts: Vec3[],
  obstacles: ObstacleBox[],
  margin: number,
  laneShift: number,
): Vec3[] {
  if (pts.length < 4 || obstacles.length === 0) return pts;

  // 1. Push any interior control points directly out of obstacle interiors
  let current = pts.map((p, idx) => {
    if (idx === 0 || idx === pts.length - 1) return { ...p };
    let out = { ...p };
    for (let pass = 0; pass < 3; pass++) {
      for (const obs of obstacles) {
        out = pushPointOutOfBox(out, obs, margin);
      }
    }
    return out;
  });

  // 2. If any interior segment still cuts through a solid component box, detour cleanly around its perimeter
  for (let iter = 0; iter < 3; iter++) {
    let modified = false;
    const nextPts: Vec3[] = [current[0]];

    for (let i = 0; i < current.length - 1; i++) {
      const a = current[i];
      const b = current[i + 1];
      const isEndpointStub = i === 0 || i === current.length - 2;

      if (!isEndpointStub) {
        const blocker = obstacles.find((obs) => segmentIntersectsBox(a, b, obs, margin));
        if (blocker) {
          const pad = margin + 0.16 + Math.abs(laneShift) * 0.08;
          const midY = (a.y + b.y) * 0.5;
          const safeSideY = clamp(midY, Math.max(0.24, blocker.minY), blocker.maxY + 0.25);

          // Candidate real-world FPV detours around the blocking component: Left, Right, Front, Rear, Over-Top
          const candidates: Vec3[][] = [
            // Left perimeter (-X)
            [
              { x: blocker.minX - pad, y: safeSideY, z: clamp(a.z, blocker.minZ - pad, blocker.maxZ + pad) },
              { x: blocker.minX - pad, y: safeSideY, z: clamp(b.z, blocker.minZ - pad, blocker.maxZ + pad) },
            ],
            // Right perimeter (+X)
            [
              { x: blocker.maxX + pad, y: safeSideY, z: clamp(a.z, blocker.minZ - pad, blocker.maxZ + pad) },
              { x: blocker.maxX + pad, y: safeSideY, z: clamp(b.z, blocker.minZ - pad, blocker.maxZ + pad) },
            ],
            // Front perimeter (-Z)
            [
              { x: clamp(a.x, blocker.minX - pad, blocker.maxX + pad), y: safeSideY, z: blocker.minZ - pad },
              { x: clamp(b.x, blocker.minX - pad, blocker.maxX + pad), y: safeSideY, z: blocker.minZ - pad },
            ],
            // Rear perimeter (+Z)
            [
              { x: clamp(a.x, blocker.minX - pad, blocker.maxX + pad), y: safeSideY, z: blocker.maxZ + pad },
              { x: clamp(b.x, blocker.minX - pad, blocker.maxX + pad), y: safeSideY, z: blocker.maxZ + pad },
            ],
            // Over-top clearance (when routing over a low board)
            [
              { x: lerp(a.x, b.x, 0.35), y: blocker.maxY + pad + 0.08, z: lerp(a.z, b.z, 0.35) },
              { x: lerp(a.x, b.x, 0.65), y: blocker.maxY + pad + 0.08, z: lerp(a.z, b.z, 0.65) },
            ],
          ];

          // Under-FC cavity option when blocker is elevated (like the stacked FC at y >= 1.34)
          if (blocker.minY > 0.85) {
            candidates.push([
              { x: lerp(a.x, b.x, 0.35), y: blocker.minY - pad - 0.05, z: lerp(a.z, b.z, 0.35) },
              { x: lerp(a.x, b.x, 0.65), y: blocker.minY - pad - 0.05, z: lerp(a.z, b.z, 0.65) },
            ]);
          }

          let bestCand = candidates[0];
          let bestScore = Number.POSITIVE_INFINITY;
          for (const cand of candidates) {
            const testChain = [a, ...cand, b];
            let hits = 0;
            for (let k = 0; k < testChain.length - 1; k++) {
              for (const obs of obstacles) {
                if (segmentIntersectsBox(testChain[k], testChain[k + 1], obs, margin * 0.8)) {
                  hits++;
                }
              }
            }
            const score = hits * 1000 + polylineLength(testChain);
            if (score < bestScore) {
              bestScore = score;
              bestCand = cand;
            }
          }

          for (const wp of bestCand) {
            const prev = nextPts[nextPts.length - 1];
            if (Math.hypot(wp.x - prev.x, wp.y - prev.y, wp.z - prev.z) > 0.06) {
              nextPts.push(wp);
            }
          }
          modified = true;
        }
      }

      nextPts.push(b);
    }

    current = nextPts;
    if (!modified) break;
  }

  return current;
}

/** Build a clean, zero-clipping FPV wire path tailored to real drone cable corridors */
export function computeFpvWirePath(req: WireRouteRequest): RoutedWirePath {
  const { start, end, pairKey, laneOffset, radius, stackBlend, waypoints, obstacles } = req;
  const fcBox = obstacles.find((o) => o.componentId === 'fc');
  const escBox = obstacles.find((o) => o.componentId === 'esc');
  const clearance = Math.max(0.08, radius + 0.05);

  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const horizDist = Math.hypot(dx, dz);
  const perpX = horizDist > 0.05 ? -dz / horizDist : 1;
  const perpZ = horizDist > 0.05 ? dx / horizDist : 0;

  // Non-endpoint solid obstacles that this wire must strictly avoid
  const foreignObstacles = obstacles.filter(
    (o) =>
      o.componentId !== req.fromComponentId &&
      o.componentId !== req.toComponentId,
  );

  // 1. Main XT60 Power & Low-ESR Capacitor Leads (battery|esc, cap|esc)
  //    CRITICAL REAL-WORLD RULE: Exit horizontally STRAIGHT BACK at ESC height strictly BELOW the stacked FC!
  if (pairKey === 'battery|esc' || pairKey === 'cap|esc') {
    const startIsEsc = req.fromComponentId === 'esc';
    const escEnd = startIsEsc ? start : end;
    const extEnd = startIsEsc ? end : start;
    const escTopY = escBox ? escBox.maxY : escEnd.y;
    const fcBottomY = fcBox && stackBlend > 0.15 ? fcBox.minY : Number.POSITIVE_INFINITY;
    const fcRearZ = fcBox ? fcBox.maxZ : escEnd.z + 0.5;

    // Keep power leads strictly underneath the FC PCB (y ~ 0.54) until cleanly past FC rear edge (+Z)
    const lowRunY = Math.min(escTopY + 0.16, fcBottomY - clearance - 0.14);
    const clearRearZ = Math.max(escEnd.z + 0.48, lerp(escEnd.z + 0.55, fcRearZ + 0.58, stackBlend));
    const latOffset = laneOffset * 0.14;

    const ordered: Vec3[] = [
      { ...escEnd },
      // Tiny horizontal rear exit off the ESC solder pad (never shoots vertically into FC!)
      { x: escEnd.x, y: lowRunY, z: escEnd.z + 0.28 },
      // Flat corridor strictly underneath FC overhang until past FC rear edge
      { x: lerp(escEnd.x, extEnd.x, 0.35) + latOffset * 0.3, y: lowRunY, z: clearRearZ },
      // Smooth rise ONLY in open air behind the FC stack toward XT60 / Cap lead
      {
        x: lerp(escEnd.x, extEnd.x, 0.78) + latOffset * 0.2,
        y: Math.max(lowRunY, lerp(lowRunY, extEnd.y + 0.12, 0.72)),
        z: lerp(clearRearZ, extEnd.z, 0.65),
      },
      { ...extEnd },
    ];

    const finalPts = startIsEsc ? ordered : ordered.reverse();
    return { controlPoints: finalPts, tieT: 0.55 };
  }

  // 2. ESC <-> FC 8-Pin JST-SH Stack Ribbon Harness (esc|fc)
  //    CRITICAL REAL-WORLD RULE:
  //    - In Spread: low clean parallel ribbon across open bench space between ESC and FC.
  //    - In Stack: rises cleanly off ESC front pads into the OPEN INTER-BOARD AIR CAVITY
  //      (y = 0.96, strictly above ESC top 0.41 & XT60 leads 0.54, strictly below FC bottom 1.34,
  //      strictly inside M3 standoffs at x = ±1.65), runs flat through the cavity, exits behind
  //      FC rear edge (z = fcMaxZ + 0.34), and curls neatly up onto FC top pads — ZERO PCB PIERCING!
  if (pairKey === 'esc|fc') {
    const startIsEsc = req.fromComponentId === 'esc';
    const escPt = startIsEsc ? start : end;
    const fcPt = startIsEsc ? end : start;

    const escTopY = escBox ? escBox.maxY : escPt.y;
    const fcBottomY = fcBox ? fcBox.minY : fcPt.y - 0.22;
    const fcTopY = fcBox ? fcBox.maxY : fcPt.y;
    const fcRearZ = fcBox ? fcBox.maxZ : fcPt.z + 0.25;

    // Inter-board tunnel height: safely ABOVE XT60 leads (0.54) and safely BELOW FC underside (1.34)
    const cavityY =
      fcBottomY > escTopY + 0.4
        ? lerp(escTopY + 0.28, fcBottomY - 0.24, 0.66)
        : Math.max(escTopY, fcTopY) + 0.26;
    const spreadY = Math.max(escPt.y, fcPt.y) + 0.28 + Math.abs(laneOffset) * 0.012;
    const tunnelY = lerp(spreadY, cavityY, stackBlend);
    const rearLoopZ = lerp((escPt.z + fcPt.z) * 0.5, fcRearZ + 0.26 + Math.abs(laneOffset) * 0.01, stackBlend);

    // Keep X strictly aligned with pads (no crossing, well inside ±1.65 brass standoffs!)
    const midX = (escPt.x + fcPt.x) * 0.5;
    const ordered: Vec3[] =
      stackBlend < 0.08
        ? [
            { ...escPt },
            { x: escPt.x, y: escPt.y + 0.14, z: lerp(escPt.z, fcPt.z, 0.18) },
            { x: midX, y: spreadY, z: (escPt.z + fcPt.z) * 0.5 },
            { x: fcPt.x, y: fcPt.y + 0.14, z: lerp(fcPt.z, escPt.z, 0.18) },
            { ...fcPt },
          ]
        : [
            { ...escPt },
            // Rise straight off ESC front JST pads into the open inter-board air cavity (ZERO ESC PCB piercing!)
            { x: escPt.x, y: tunnelY, z: escPt.z + 0.12 },
            // Run flat & parallel through the open center of the stack between the 4 brass standoffs
            { x: midX, y: tunnelY, z: lerp((escPt.z + fcPt.z) * 0.5, 0.2, stackBlend) },
            // Exit cleanly out the rear air gap ABOVE the XT60 leads and BELOW the FC rear edge
            { x: fcPt.x, y: tunnelY, z: rearLoopZ },
            // Clean tight JST-SH C-bend rising around the outside of the FC rear edge
            { x: fcPt.x, y: lerp(spreadY, fcTopY + 0.14, stackBlend), z: rearLoopZ - 0.06 },
            { ...fcPt },
          ];

    const finalPts = startIsEsc ? ordered : ordered.reverse();
    return { controlPoints: finalPts, tieT: stackBlend > 0.5 ? 0.52 : 0.5 };
  }

  // 3. Brushless Motor 3-Phase Arm-Hugging Bundles (esc|motor1..4)
  //    Exit horizontally off ESC side pads, drop neatly onto the top surface of the carbon arm,
  //    and hug the diagonal arm in crisp parallel lanes all the way to the motor bell!
  if (pairKey.includes('motor')) {
    const startIsEsc = req.fromComponentId === 'esc';
    const escPt = startIsEsc ? start : end;
    const motPt = startIsEsc ? end : start;
    const sideSign = motPt.x >= 0 ? 1 : -1;
    const armRunY = lerp(0.36, 0.26, stackBlend);
    const latSpacing = 0.135;
    const latX = perpX * laneOffset * latSpacing;
    const latZ = perpZ * laneOffset * latSpacing;

    const exitX = escPt.x + sideSign * 0.32;
    const q1 = {
      x: exitX,
      y: Math.max(escPt.y + 0.06, armRunY),
      z: lerp(escPt.z, motPt.z, 0.16),
    };
    const mid = {
      x: lerp(exitX, motPt.x, 0.5) + latX,
      y: armRunY + Math.abs(laneOffset) * 0.015,
      z: lerp(escPt.z, motPt.z, 0.52) + latZ,
    };
    const q3 = {
      x: lerp(exitX, motPt.x, 0.82) + latX * 0.55,
      y: Math.max(motPt.y + 0.08, armRunY),
      z: lerp(escPt.z, motPt.z, 0.84) + latZ * 0.55,
    };

    const ordered = detourAroundObstacles(
      [{ ...escPt }, q1, mid, q3, { ...motPt }],
      foreignObstacles,
      clearance,
      laneOffset,
    );
    return { controlPoints: startIsEsc ? ordered : ordered.reverse(), tieT: 0.52 };
  }

  // 4. All Peripheral & Custom Wires (ELRS, GPS, Camera, VTX, Servo, LEDs, Buzzer, arbitrary user routes)
  //    Dedicated vertical clearance tiers + automatic 3D perimeter obstacle detouring!
  const tierLift = pairKey.includes('camera')
    ? 0.38
    : pairKey.includes('servo')
      ? 0.44
      : pairKey.includes('elrs')
        ? 0.48
        : pairKey.includes('vtx')
          ? 0.58
          : pairKey.includes('gps')
            ? 0.7
            : 0.52;

  const latSpacing = 0.125;
  const latX = perpX * laneOffset * latSpacing;
  const latZ = perpZ * laneOffset * latSpacing;

  // Compute smart perimeter-hugging guide points instead of blindly cutting over board centers
  const baseTopY = Math.max(start.y, end.y);
  const cruiseY =
    baseTopY +
    tierLift * lerp(0.95, 0.62, stackBlend) +
    Math.min(0.32, horizDist * 0.035) +
    Math.abs(laneOffset) * 0.025;

  let basePoints: Vec3[];

  if (waypoints && waypoints.length > 0 && stackBlend < 0.88) {
    // Respect custom user-drawn bench waypoints in Spread view, blending smoothly as Stack engages
    const autoMid = {
      x: (start.x + end.x) * 0.5 + latX,
      y: cruiseY,
      z: (start.z + end.z) * 0.5 + latZ,
    };
    const blendedWps = waypoints.map((wp) => ({
      x: lerp(wp.x, autoMid.x, stackBlend),
      y: lerp(Math.max(wp.y, 0.58 + Math.abs(laneOffset) * 0.05), autoMid.y, stackBlend),
      z: lerp(wp.z, autoMid.z, stackBlend),
    }));
    basePoints = [
      { ...start },
      { x: start.x, y: Math.max(start.y + 0.18, 0.52), z: start.z },
      ...blendedWps,
      { x: end.x, y: Math.max(end.y + 0.18, 0.52), z: end.z },
      { ...end },
    ];
  } else if (stackBlend > 0.45 && pairKey.includes('gps') && fcBox) {
    // In Stack view, GPS sits on rear-left elevated TPU mast (-2.05, 2.15, 3.55):
    // Route cleanly around the FC left perimeter edge instead of cutting diagonally across the FC MCU!
    const leftEdgeX = fcBox.minX - 0.34 - Math.abs(laneOffset) * 0.09;
    const perimeterY = lerp(Math.max(start.y, end.y) + 0.18, Math.max(fcBox.maxY + 0.24, end.y + 0.14), 0.7);
    const startIsFc = req.fromComponentId === 'fc';
    const fcPt = startIsFc ? start : end;
    const gpsPt = startIsFc ? end : start;
    const ordered: Vec3[] = [
      { ...fcPt },
      { x: fcPt.x, y: fcPt.y + 0.2, z: fcPt.z },
      { x: leftEdgeX, y: perimeterY, z: Math.min(fcPt.z, fcBox.minZ + 0.4) },
      { x: leftEdgeX, y: perimeterY, z: Math.max(gpsPt.z - 0.4, fcBox.maxZ + 0.25) },
      { x: gpsPt.x, y: gpsPt.y + 0.18, z: gpsPt.z },
      { ...gpsPt },
    ];
    basePoints = startIsFc ? ordered : ordered.reverse();
  } else {
    // Standard clean 5-point peripheral corridor
    basePoints = [
      { ...start },
      { x: start.x + latX * 0.25, y: Math.max(start.y + 0.18, cruiseY * 0.88), z: start.z + latZ * 0.25 },
      { x: (start.x + end.x) * 0.5 + latX, y: cruiseY, z: (start.z + end.z) * 0.5 + latZ },
      { x: end.x + latX * 0.25, y: Math.max(end.y + 0.18, cruiseY * 0.88), z: end.z + latZ * 0.25 },
      { ...end },
    ];
  }

  // Run 3D obstacle-avoidance detour solver against ALL non-endpoint solid components & standoffs!
  const routed = detourAroundObstacles(basePoints, foreignObstacles, clearance, laneOffset);

  // Final safety check: if any collision remains on a long cross-bench wire, lift cleanly above the tallest obstacle
  if (countSegmentCollisions(routed, foreignObstacles, clearance * 0.7) > 0) {
    const maxObsY = foreignObstacles.reduce((acc, o) => Math.max(acc, o.maxY), cruiseY);
    const highY = maxObsY + clearance + 0.22 + Math.abs(laneOffset) * 0.04;
    for (let i = 1; i < routed.length - 1; i++) {
      routed[i] = { x: routed[i].x, y: Math.max(routed[i].y, highY), z: routed[i].z };
    }
  }

  return { controlPoints: routed, tieT: 0.5 };
}
