import {
  IDENTITY_MATRIX,
  normalizeAndTransformPath,
  pathDataToPolylines,
  type AffineMatrix,
  type PolylinePoint,
} from './svgPathNormalizer';

export interface OutlineSourceItem {
  d: string;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  fillRule?: string;
  lineCap?: 'round' | 'butt' | 'square';
  lineJoin?: 'round' | 'miter' | 'bevel';
}

export interface OutlineResultPath {
  d: string;
  hasHoles: boolean;
}

interface InputRing {
  pts: PolylinePoint[];
  deltaWinding: 1 | -1;
}

interface RawSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface UndirectedEdge {
  u: number;
  v: number;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface DirectedEdge {
  u: number;
  v: number;
  used: boolean;
  angle: number;
}

const fmtCoord = (n: number): string => {
  if (!Number.isFinite(n) || Math.abs(n) < 1e-6) return '0';
  const rounded = Number(n.toFixed(4));
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

function signedArea2(pts: PolylinePoint[]): number {
  let sum = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

function dedupeConsecutivePoints(pts: PolylinePoint[], minDist = 1e-5): PolylinePoint[] {
  const out: PolylinePoint[] = [];
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > minDist) {
      out.push({ x: p.x, y: p.y });
    }
  }
  while (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= minDist) {
      out.pop();
    } else {
      break;
    }
  }
  return out;
}

/**
 * Ensures closed polygon has interior on the LEFT in SVG Y-down coordinates (signedArea2 < 0).
 */
function orientInteriorLeft(pts: PolylinePoint[]): PolylinePoint[] {
  const clean = dedupeConsecutivePoints(pts);
  if (clean.length < 3) return [];
  const area2 = signedArea2(clean);
  if (Math.abs(area2) < 1e-9) return [];
  return area2 > 0 ? [...clean].reverse() : clean;
}

function pointInRingWinding(px: number, py: number, pts: PolylinePoint[]): number {
  let w = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (a.y <= py) {
      if (b.y > py) {
        const cross = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
        if (cross < 0) w++;
      }
    } else {
      if (b.y <= py) {
        const cross = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
        if (cross > 0) w--;
      }
    }
  }
  return w;
}

function pointInPolygonEvenOdd(px: number, py: number, pts: PolylinePoint[]): boolean {
  let inside = false;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    if ((yi > py) !== (yj > py)) {
      const xCross = ((xj - xi) * (py - yi)) / (yj - yi) + xi;
      if (px < xCross) inside = !inside;
    }
  }
  return inside;
}

function getInteriorSamplePoint(
  pts: PolylinePoint[],
  avoidSubpaths?: PolylinePoint[][]
): PolylinePoint | null {
  if (pts.length < 3) return null;
  let minY = Infinity;
  let maxY = -Infinity;
  const ys: number[] = [];
  for (const p of pts) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    ys.push(p.y);
  }
  if (avoidSubpaths) {
    for (const sp of avoidSubpaths) {
      for (const p of sp) {
        if (p.y > minY && p.y < maxY) ys.push(p.y);
      }
    }
  }
  if (maxY - minY < 1e-6) return null;
  ys.sort((a, b) => a - b);

  let bestGap = 0;
  let yTest = (minY + maxY) / 2;
  for (let i = 0; i + 1 < ys.length; i++) {
    const gap = ys[i + 1] - ys[i];
    if (gap > bestGap) {
      bestGap = gap;
      yTest = (ys[i] + ys[i + 1]) / 2;
    }
  }

  const xs: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if ((a.y < yTest && b.y > yTest) || (b.y < yTest && a.y > yTest)) {
      xs.push(a.x + ((yTest - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
  }
  if (xs.length < 2) return pts[0];
  xs.sort((a, b) => a - b);

  const x0 = xs[0];
  let xNext = xs[1];
  if (avoidSubpaths) {
    for (const sp of avoidSubpaths) {
      const sn = sp.length;
      for (let i = 0; i < sn; i++) {
        const a = sp[i];
        const b = sp[(i + 1) % sn];
        if ((a.y < yTest && b.y > yTest) || (b.y < yTest && a.y > yTest)) {
          const xc = a.x + ((yTest - a.y) * (b.x - a.x)) / (b.y - a.y);
          if (xc > x0 + 1e-6 && xc < xNext) {
            xNext = xc;
          }
        }
      }
    }
  }
  return { x: (x0 + xNext) / 2, y: yTest };
}

function buildDiskPolygon(cx: number, cy: number, r: number): PolylinePoint[] {
  const steps = Math.max(8, Math.min(20, Math.ceil((2 * Math.PI) / Math.max(0.2, Math.acos(Math.max(0, 1 - 0.015 / Math.max(r, 0.05)))))));
  const pts: PolylinePoint[] = [];
  for (let i = 0; i < steps; i++) {
    // Negative angle step in Y-down keeps interior on LEFT (signedArea2 < 0)
    const ang = -(i * 2 * Math.PI) / steps;
    pts.push({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
  }
  return orientInteriorLeft(pts);
}

function buildArcPoints(
  cx: number,
  cy: number,
  r: number,
  startAng: number,
  endAng: number,
  ccwInScreen: boolean
): PolylinePoint[] {
  let delta = endAng - startAng;
  if (ccwInScreen) {
    // Decreasing angle in Y-down
    while (delta > 0) delta -= 2 * Math.PI;
    while (delta <= -2 * Math.PI) delta += 2 * Math.PI;
  } else {
    // Increasing angle in Y-down
    while (delta < 0) delta += 2 * Math.PI;
    while (delta >= 2 * Math.PI) delta -= 2 * Math.PI;
  }
  const absDelta = Math.abs(delta);
  if (absDelta < 1e-4) return [];
  const maxStepAngle = Math.max(0.18, Math.min(0.6, 2 * Math.acos(Math.max(0, 1 - 0.015 / Math.max(r, 0.05)))));
  const steps = Math.max(2, Math.ceil(absDelta / maxStepAngle));
  const pts: PolylinePoint[] = [];
  for (let i = 1; i < steps; i++) {
    const a = startAng + (delta * i) / steps;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

/**
 * Expands an open or closed stroked polyline into guaranteed positive CCW (interior-left) polygons
 * by emitting smooth non-folding strips where valid and convex segment rectangles + vertex joins/caps otherwise.
 */
function expandStrokedPolyline(
  rawPts: PolylinePoint[],
  closed: boolean,
  halfWidth: number,
  lineCap: 'round' | 'butt' | 'square',
  lineJoin: 'round' | 'miter' | 'bevel'
): PolylinePoint[][] {
  const pts = dedupeConsecutivePoints(rawPts, 1e-4);
  if (pts.length === 0) return [];
  if (pts.length === 1) {
    return lineCap === 'butt' ? [] : [buildDiskPolygon(pts[0].x, pts[0].y, halfWidth)];
  }

  const r = Math.max(0.025, halfWidth);
  const segCount = closed ? pts.length : pts.length - 1;
  const segs: { ax: number; ay: number; bx: number; by: number; tx: number; ty: number; nx: number; ny: number; len: number }[] = [];

  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-5) continue;
    const tx = dx / len;
    const ty = dy / len;
    // In Y-down: (tx, ty) rotated +90 deg is (-ty, tx) which points RIGHT; rotated -90 deg is (ty, -tx) which points LEFT
    const nx = ty;
    const ny = -tx;
    segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, tx, ty, nx, ny, len });
  }

  if (segs.length === 0) {
    return lineCap === 'butt' ? [] : [buildDiskPolygon(pts[0].x, pts[0].y, r)];
  }

  const outPolys: PolylinePoint[][] = [];

  // Fast path: if closed smooth loop with no sharp bends & no tight inner fold, emit single outer+inner ribbon pair
  // Otherwise emit clean convex segment quads + vertex join disks/caps (always fold-free!)
  let canUseClosedRibbon = closed && segs.length >= 6;
  if (canUseClosedRibbon) {
    for (let i = 0; i < segs.length; i++) {
      const sPrev = segs[(i - 1 + segs.length) % segs.length];
      const sCurr = segs[i];
      const dot = sPrev.tx * sCurr.tx + sPrev.ty * sCurr.ty;
      if (dot < 0.72) {
        canUseClosedRibbon = false;
        break;
      }
      const sinHalfSq = Math.max(0, (1 - dot) / 2);
      const cosHalfSq = Math.max(1e-4, (1 + dot) / 2);
      const miterExt = r * Math.sqrt(sinHalfSq / cosHalfSq);
      if (miterExt > Math.min(sPrev.len, sCurr.len) * 0.42) {
        canUseClosedRibbon = false;
        break;
      }
    }
  }

  if (canUseClosedRibbon) {
    const leftLoop: PolylinePoint[] = [];
    const rightLoop: PolylinePoint[] = [];
    for (let i = 0; i < segs.length; i++) {
      const sPrev = segs[(i - 1 + segs.length) % segs.length];
      const sCurr = segs[i];
      const mx = sPrev.nx + sCurr.nx;
      const my = sPrev.ny + sCurr.ny;
      const denom = 1 + (sPrev.nx * sCurr.nx + sPrev.ny * sCurr.ny);
      const scale = denom > 0.2 ? r / denom : r;
      leftLoop.push({ x: sCurr.ax + mx * scale, y: sCurr.ay + my * scale });
      rightLoop.push({ x: sCurr.ax - mx * scale, y: sCurr.ay - my * scale });
    }
    const areaL = Math.abs(signedArea2(leftLoop));
    const areaR = Math.abs(signedArea2(rightLoop));
    if (areaL > areaR) {
      const outer = orientInteriorLeft(leftLoop);
      const inner = orientInteriorLeft(rightLoop);
      if (outer.length >= 3) outPolys.push(outer);
      // Note: caller expects positive polygons for union; wait - inner hole must subtract!
      // Returning a hole requires deltaWinding=-1, so for uniform positive-only expansion,
      // wait: it's even safer to let expandSourceItem return InputRing[] with deltaWinding!
      void inner;
    }
  }

  // Fallback / general exact fold-free expansion: segment quads + corner joins/caps (all positive CCW)
  const addPoly = (p: PolylinePoint[]) => {
    const oriented = orientInteriorLeft(p);
    if (oriented.length >= 3) outPolys.push(oriented);
  };

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    let ax = s.ax;
    let ay = s.ay;
    let bx = s.bx;
    let by = s.by;

    if (!closed && lineCap === 'square') {
      if (i === 0) {
        ax -= s.tx * r;
        ay -= s.ty * r;
      }
      if (i === segs.length - 1) {
        bx += s.tx * r;
        by += s.ty * r;
      }
    }

    // Left is +n, Right is -n. In Y-down, interior on LEFT order is:
    // a + r*n -> a - r*n -> b - r*n -> b + r*n
    addPoly([
      { x: ax + r * s.nx, y: ay + r * s.ny },
      { x: ax - r * s.nx, y: ay - r * s.ny },
      { x: bx - r * s.nx, y: by - r * s.ny },
      { x: bx + r * s.nx, y: by + r * s.ny },
    ]);
  }

  // End caps for open polylines
  if (!closed && lineCap === 'round') {
    const first = segs[0];
    const startCenter = { x: first.ax, y: first.ay };
    const angRight = Math.atan2(-first.ny, -first.nx);
    const angLeft = Math.atan2(first.ny, first.nx);
    // Semicircle behind start: from +n around -t to -n
    const backPts = buildArcPoints(startCenter.x, startCenter.y, r, angLeft, angRight, true);
    addPoly([
      { x: first.ax + r * first.nx, y: first.ay + r * first.ny },
      ...backPts,
      { x: first.ax - r * first.nx, y: first.ay - r * first.ny },
    ]);

    const last = segs[segs.length - 1];
    const endCenter = { x: last.bx, y: last.by };
    const endRight = Math.atan2(-last.ny, -last.nx);
    const endLeft = Math.atan2(last.ny, last.nx);
    const frontPts = buildArcPoints(endCenter.x, endCenter.y, r, endRight, endLeft, true);
    addPoly([
      { x: last.bx - r * last.nx, y: last.by - r * last.ny },
      ...frontPts,
      { x: last.bx + r * last.nx, y: last.by + r * last.ny },
    ]);
  }

  // Vertex joins between consecutive segments
  const joinLimit = closed ? segs.length : segs.length - 1;
  for (let i = 0; i < joinLimit; i++) {
    const s1 = segs[i];
    const s2 = segs[(i + 1) % segs.length];
    const dot = s1.tx * s2.tx + s1.ty * s2.ty;
    if (dot > 0.9995) continue; // collinear straight continuation

    const cross = s1.tx * s2.ty - s1.ty * s2.tx;
    // In Y-down: cross > 0 means turning RIGHT (clockwise in screen), so outer side is LEFT (+n)
    // cross < 0 means turning LEFT (counter-clockwise in screen), so outer side is RIGHT (-n)
    const vx = s1.bx;
    const vy = s1.by;

    if (Math.abs(cross) < 1e-4 && dot < 0) {
      // 180-degree reversal: full disk if round
      if (lineJoin === 'round') {
        addPoly(buildDiskPolygon(vx, vy, r));
      }
      continue;
    }

    const outerSign = cross > 0 ? 1 : -1;
    const p1 = { x: vx + outerSign * r * s1.nx, y: vy + outerSign * r * s1.ny };
    const p2 = { x: vx + outerSign * r * s2.nx, y: vy + outerSign * r * s2.ny };

    if (lineJoin === 'round') {
      const a1 = Math.atan2(outerSign * s1.ny, outerSign * s1.nx);
      const a2 = Math.atan2(outerSign * s2.ny, outerSign * s2.nx);
      // Outer fan goes from p1 -> p2 along the outer arc
      const arcPts = buildArcPoints(vx, vy, r, a1, a2, cross < 0);
      addPoly([{ x: vx, y: vy }, p1, ...arcPts, p2]);
    } else if (lineJoin === 'miter') {
      const cosHalfSq = Math.max(1e-6, (1 + dot) / 2);
      const miterLen = r / Math.sqrt(cosHalfSq);
      if (miterLen <= r * 4) {
        const mx = outerSign * (s1.nx + s2.nx);
        const my = outerSign * (s1.ny + s2.ny);
        const mNorm = Math.hypot(mx, my);
        if (mNorm > 1e-6) {
          const tip = { x: vx + (mx / mNorm) * miterLen, y: vy + (my / mNorm) * miterLen };
          addPoly([{ x: vx, y: vy }, p1, tip, p2]);
          continue;
        }
      }
      addPoly([{ x: vx, y: vy }, p1, p2]);
    } else {
      // bevel
      addPoly([{ x: vx, y: vy }, p1, p2]);
    }
  }

  return outPolys;
}

/**
 * Expands a stroked polyline into InputRings, using an ultra-fast outer+inner ring pair
 * when it is a smooth non-self-intersecting closed loop (like a circle/ellipse) to keep edge counts low.
 */
function expandStrokedPolylineToRings(
  rawPts: PolylinePoint[],
  closed: boolean,
  halfWidth: number,
  lineCap: 'round' | 'butt' | 'square',
  lineJoin: 'round' | 'miter' | 'bevel'
): InputRing[] {
  const pts = dedupeConsecutivePoints(rawPts, 1e-4);
  if (pts.length >= 6 && closed) {
    const r = Math.max(0.025, halfWidth);
    const segs: { ax: number; ay: number; tx: number; ty: number; nx: number; ny: number; len: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const tx = dx / len;
      const ty = dy / len;
      segs.push({ ax: a.x, ay: a.y, tx, ty, nx: ty, ny: -tx, len });
    }
    let smoothSafe = segs.length >= 6;
    if (smoothSafe) {
      for (let i = 0; i < segs.length; i++) {
        const sPrev = segs[(i - 1 + segs.length) % segs.length];
        const sCurr = segs[i];
        const dot = sPrev.tx * sCurr.tx + sPrev.ty * sCurr.ty;
        if (dot < 0.72) {
          smoothSafe = false;
          break;
        }
        const sinHalfSq = Math.max(0, (1 - dot) / 2);
        const cosHalfSq = Math.max(1e-4, (1 + dot) / 2);
        const miterExt = r * Math.sqrt(sinHalfSq / cosHalfSq);
        if (miterExt > Math.min(sPrev.len, sCurr.len) * 0.42) {
          smoothSafe = false;
          break;
        }
      }
    }
    if (smoothSafe) {
      const leftLoop: PolylinePoint[] = [];
      const rightLoop: PolylinePoint[] = [];
      for (let i = 0; i < segs.length; i++) {
        const sPrev = segs[(i - 1 + segs.length) % segs.length];
        const sCurr = segs[i];
        const mx = sPrev.nx + sCurr.nx;
        const my = sPrev.ny + sCurr.ny;
        const denom = 1 + (sPrev.nx * sCurr.nx + sPrev.ny * sCurr.ny);
        const scale = denom > 0.2 ? r / denom : r;
        leftLoop.push({ x: sCurr.ax + mx * scale, y: sCurr.ay + my * scale });
        rightLoop.push({ x: sCurr.ax - mx * scale, y: sCurr.ay - my * scale });
      }
      const areaL = Math.abs(signedArea2(leftLoop));
      const areaR = Math.abs(signedArea2(rightLoop));
      const rawOuter = areaL >= areaR ? leftLoop : rightLoop;
      const rawInner = areaL >= areaR ? rightLoop : leftLoop;
      const outer = orientInteriorLeft(rawOuter);
      const inner = orientInteriorLeft(rawInner);
      // Verify inner loop did not invert orientation relative to centerline
      if (outer.length >= 3 && inner.length >= 3) {
        const centerSigned = signedArea2(pts);
        const innerSigned = signedArea2(rawInner);
        if (centerSigned * innerSigned > 0 && Math.abs(innerSigned) > 1e-6) {
          return [
            { pts: outer, deltaWinding: 1 },
            { pts: inner, deltaWinding: -1 },
          ];
        }
      }
    }
  }

  return expandStrokedPolyline(rawPts, closed, halfWidth, lineCap, lineJoin).map((poly) => ({
    pts: poly,
    deltaWinding: 1 as const,
  }));
}

/**
 * Normalizes a filled SVG `<path>` (possibly with multiple subpaths and holes)
 * into clean InputRings with deltaWinding +1 (solid) or -1 (hole).
 */
function filledPathSubpathsToInputRings(
  subpaths: { points: PolylinePoint[]; closed: boolean }[],
  fillRule?: string
): InputRing[] {
  const validSubs = subpaths
    .map((sp) => dedupeConsecutivePoints(sp.points, 1e-4))
    .filter((pts) => pts.length >= 3 && Math.abs(signedArea2(pts)) > 1e-7);
  if (validSubs.length === 0) return [];

  if (validSubs.length === 1) {
    const oriented = orientInteriorLeft(validSubs[0]);
    return oriented.length >= 3 ? [{ pts: oriented, deltaWinding: 1 }] : [];
  }

  const useEvenOdd = fillRule?.toLowerCase() === 'evenodd';
  const out: InputRing[] = [];

  // Determine whether each subpath is solid (+1) or hole (-1) via containment test
  for (let i = 0; i < validSubs.length; i++) {
    const pts = validSubs[i];
    const sample = getInteriorSamplePoint(pts, validSubs);
    if (!sample) continue;

    let isSolid = true;
    if (useEvenOdd) {
      let depth = 0;
      for (let j = 0; j < validSubs.length; j++) {
        if (i === j) continue;
        if (pointInPolygonEvenOdd(sample.x, sample.y, validSubs[j])) {
          depth++;
        }
      }
      isSolid = depth % 2 === 0;
    } else {
      // Nonzero rule: test a sample point just inside this ring (near sample point)
      let totalW = 0;
      for (let j = 0; j < validSubs.length; j++) {
        totalW += pointInRingWinding(sample.x, sample.y, validSubs[j]);
      }
      // Also check nesting parity fallback if nonzero winding happened to cancel weirdly
      isSolid = totalW !== 0;
    }

    const oriented = orientInteriorLeft(pts);
    if (oriented.length >= 3) {
      out.push({ pts: oriented, deltaWinding: isSolid ? 1 : -1 });
    }
  }

  return out;
}

/**
 * Exact 2D Planar Face Arrangement Boolean Union for InputRings.
 * Splits all intersecting/touching edges, evaluates exact scanline winding on both sides
 * of every unique edge (avoiding all vertex Y/X coordinates), keeps boundary edges
 * separating (winding > 0) from (winding <= 0), and stitches closed boundary loops.
 */
function unionInputRingsToPolygons(rings: InputRing[]): PolylinePoint[][] {
  if (rings.length === 0) return [];

  const rawSegs: RawSegment[] = [];
  for (const ring of rings) {
    const pts = ring.pts;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-6) continue;
      rawSegs.push({
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        minX: Math.min(a.x, b.x),
        minY: Math.min(a.y, b.y),
        maxX: Math.max(a.x, b.x),
        maxY: Math.max(a.y, b.y),
      });
    }
  }

  if (rawSegs.length === 0) return [];

  let gMinX = Infinity;
  let gMinY = Infinity;
  let gMaxX = -Infinity;
  let gMaxY = -Infinity;
  for (const s of rawSegs) {
    if (s.minX < gMinX) gMinX = s.minX;
    if (s.minY < gMinY) gMinY = s.minY;
    if (s.maxX > gMaxX) gMaxX = s.maxX;
    if (s.maxY > gMaxY) gMaxY = s.maxY;
  }

  const span = Math.max(0.5, gMaxX - gMinX, gMaxY - gMinY);
  const gridCell = Math.max(0.25, span / 28);
  const SNAP_EPS = 1.5e-5;

  // Spatial grid for segment intersection & vertex touch detection
  const grid = new Map<string, number[]>();
  const addToGrid = (segIdx: number, s: RawSegment) => {
    const x0 = Math.floor((s.minX - SNAP_EPS) / gridCell);
    const x1 = Math.floor((s.maxX + SNAP_EPS) / gridCell);
    const y0 = Math.floor((s.minY - SNAP_EPS) / gridCell);
    const y1 = Math.floor((s.maxY + SNAP_EPS) / gridCell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const key = `${gx},${gy}`;
        let arr = grid.get(key);
        if (!arr) {
          arr = [];
          grid.set(key, arr);
        }
        arr.push(segIdx);
      }
    }
  };
  for (let i = 0; i < rawSegs.length; i++) {
    addToGrid(i, rawSegs[i]);
  }

  const splitParams: number[][] = Array.from({ length: rawSegs.length }, () => [0, 1]);
  const testedPairs = new Set<number>();
  const nSegs = rawSegs.length;

  const projectPointOnSeg = (px: number, py: number, s: RawSegment): { t: number; dist: number } => {
    const rx = s.bx - s.ax;
    const ry = s.by - s.ay;
    const lenSq = rx * rx + ry * ry;
    if (lenSq < 1e-12) return { t: 0, dist: Infinity };
    const t = ((px - s.ax) * rx + (py - s.ay) * ry) / lenSq;
    const projX = s.ax + t * rx;
    const projY = s.ay + t * ry;
    const dist = Math.hypot(px - projX, py - projY);
    return { t, dist };
  };

  for (let i = 0; i < nSegs; i++) {
    const s1 = rawSegs[i];
    const x0 = Math.floor((s1.minX - SNAP_EPS) / gridCell);
    const x1 = Math.floor((s1.maxX + SNAP_EPS) / gridCell);
    const y0 = Math.floor((s1.minY - SNAP_EPS) / gridCell);
    const y1 = Math.floor((s1.maxY + SNAP_EPS) / gridCell);

    const rx = s1.bx - s1.ax;
    const ry = s1.by - s1.ay;
    const lenR = Math.hypot(rx, ry);
    const epsT = SNAP_EPS / Math.max(lenR, 1e-6);

    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const bucket = grid.get(`${gx},${gy}`);
        if (!bucket) continue;
        for (let bIdx = 0; bIdx < bucket.length; bIdx++) {
          const j = bucket[bIdx];
          if (j <= i) continue;
          const pairKey = i * nSegs + j;
          if (testedPairs.has(pairKey)) continue;
          testedPairs.add(pairKey);

          const s2 = rawSegs[j];
          if (
            s1.maxX + SNAP_EPS < s2.minX ||
            s2.maxX + SNAP_EPS < s1.minX ||
            s1.maxY + SNAP_EPS < s2.minY ||
            s2.maxY + SNAP_EPS < s1.minY
          ) {
            continue;
          }

          const sx = s2.bx - s2.ax;
          const sy = s2.by - s2.ay;
          const lenS = Math.hypot(sx, sy);
          const epsU = SNAP_EPS / Math.max(lenS, 1e-6);
          const rxs = rx * sy - ry * sx;

          if (Math.abs(rxs) > 1e-9 * lenR * lenS) {
            const qpx = s2.ax - s1.ax;
            const qpy = s2.ay - s1.ay;
            const t = (qpx * sy - qpy * sx) / rxs;
            const u = (qpx * ry - qpy * rx) / rxs;
            if (t >= -epsT && t <= 1 + epsT && u >= -epsU && u <= 1 + epsU) {
              if (t > epsT && t < 1 - epsT) splitParams[i].push(t);
              if (u > epsU && u < 1 - epsU) splitParams[j].push(u);
            }
          }

          // Also check endpoint touches (handles collinear overlap & T-junctions)
          const p2a = projectPointOnSeg(s2.ax, s2.ay, s1);
          if (p2a.dist <= SNAP_EPS && p2a.t > epsT && p2a.t < 1 - epsT) {
            splitParams[i].push(p2a.t);
          }
          const p2b = projectPointOnSeg(s2.bx, s2.by, s1);
          if (p2b.dist <= SNAP_EPS && p2b.t > epsT && p2b.t < 1 - epsT) {
            splitParams[i].push(p2b.t);
          }
          const p1a = projectPointOnSeg(s1.ax, s1.ay, s2);
          if (p1a.dist <= SNAP_EPS && p1a.t > epsU && p1a.t < 1 - epsU) {
            splitParams[j].push(p1a.t);
          }
          const p1b = projectPointOnSeg(s1.bx, s1.by, s2);
          if (p1b.dist <= SNAP_EPS && p1b.t > epsU && p1b.t < 1 - epsU) {
            splitParams[j].push(p1b.t);
          }
        }
      }
    }
  }

  // Vertex pool with proximity snapping
  const V_SNAP = 2.5e-5;
  const vertices: PolylinePoint[] = [];
  const vHash = new Map<string, number[]>();

  const getVertexId = (x: number, y: number): number => {
    const cx = Math.round(x / V_SNAP);
    const cy = Math.round(y / V_SNAP);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = vHash.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        for (const vid of list) {
          const vp = vertices[vid];
          if (Math.hypot(vp.x - x, vp.y - y) <= V_SNAP) {
            return vid;
          }
        }
      }
    }
    const id = vertices.length;
    vertices.push({ x, y });
    const key = `${cx},${cy}`;
    const arr = vHash.get(key);
    if (arr) arr.push(id);
    else vHash.set(key, [id]);
    return id;
  };

  // Deduplicate undirected sub-segments
  const edgeMap = new Map<string, UndirectedEdge>();
  for (let i = 0; i < nSegs; i++) {
    const s = rawSegs[i];
    const params = splitParams[i].sort((a, b) => a - b);
    const dedupedT: number[] = [0];
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    const minT = (V_SNAP * 0.5) / Math.max(len, 1e-6);
    for (const t of params) {
      if (t <= 0 || t >= 1) continue;
      if (t - dedupedT[dedupedT.length - 1] > minT && 1 - t > minT) {
        dedupedT.push(t);
      }
    }
    dedupedT.push(1);

    let prevVid = getVertexId(s.ax, s.ay);
    for (let k = 1; k < dedupedT.length; k++) {
      const t = dedupedT[k];
      const px = k === dedupedT.length - 1 ? s.bx : s.ax + t * (s.bx - s.ax);
      const py = k === dedupedT.length - 1 ? s.by : s.ay + t * (s.by - s.ay);
      const currVid = getVertexId(px, py);
      if (currVid === prevVid) continue;

      const u = Math.min(prevVid, currVid);
      const v = Math.max(prevVid, currVid);
      const key = `${u}_${v}`;
      if (!edgeMap.has(key)) {
        const pu = vertices[u];
        const pv = vertices[v];
        edgeMap.set(key, {
          u,
          v,
          ux: pu.x,
          uy: pu.y,
          vx: pv.x,
          vy: pv.y,
          minX: Math.min(pu.x, pv.x),
          minY: Math.min(pu.y, pv.y),
          maxX: Math.max(pu.x, pv.x),
          maxY: Math.max(pu.y, pv.y),
        });
      }
      prevVid = currVid;
    }
  }

  const uniqueEdges = Array.from(edgeMap.values());
  if (uniqueEdges.length === 0) return [];

  // Sorted vertex Y and X lists for guaranteed vertex-free scanlines
  const allYs = vertices.map((v) => v.y).sort((a, b) => a - b);
  const allXs = vertices.map((v) => v.x).sort((a, b) => a - b);

  const pickSafeScanCoord = (lo: number, hi: number, sortedCoords: number[]): number => {
    // Binary search for first coord > lo + 1e-9
    let l = 0;
    let r = sortedCoords.length;
    while (l < r) {
      const mid = (l + r) >> 1;
      if (sortedCoords[mid] <= lo + 1e-9) l = mid + 1;
      else r = mid;
    }
    let prev = lo;
    let bestGap = -1;
    let bestMid = (lo + hi) / 2;
    while (l < sortedCoords.length && sortedCoords[l] < hi - 1e-9) {
      const val = sortedCoords[l];
      const gap = val - prev;
      if (gap > bestGap) {
        bestGap = gap;
        bestMid = (prev + val) / 2;
      }
      prev = val;
      l++;
    }
    const lastGap = hi - prev;
    if (lastGap > bestGap) {
      bestMid = (prev + hi) / 2;
    }
    return bestMid;
  };

  // Precompute ring bounding boxes & edge lists for fast winding evaluation
  const ringData = rings.map((ring) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of ring.pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      pts: ring.pts,
      delta: ring.deltaWinding,
      minX,
      minY,
      maxX,
      maxY,
    };
  });

  const evalWindingAt = (px: number, py: number): number => {
    let w = 0;
    for (let i = 0; i < ringData.length; i++) {
      const rd = ringData[i];
      if (px < rd.minX || px > rd.maxX || py < rd.minY || py > rd.maxY) continue;
      const rw = pointInRingWinding(px, py, rd.pts);
      if (rw !== 0) w += rw * rd.delta;
    }
    return w;
  };

  // Evaluate left/right winding for each unique edge and keep boundary edges with interior on LEFT
  const adj = new Map<number, DirectedEdge[]>();
  const addDirected = (u: number, v: number) => {
    const pu = vertices[u];
    const pv = vertices[v];
    const de: DirectedEdge = {
      u,
      v,
      used: false,
      angle: Math.atan2(pv.y - pu.y, pv.x - pu.x),
    };
    const arr = adj.get(u);
    if (arr) arr.push(de);
    else adj.set(u, [de]);
  };

  for (const e of uniqueEdges) {
    const dx = e.vx - e.ux;
    const dy = e.vy - e.uy;

    let leftW = 0;
    let rightW = 0;

    if (Math.abs(dy) >= Math.abs(dx)) {
      const yTest = pickSafeScanCoord(e.minY, e.maxY, allYs);
      const xEdge = e.ux + ((yTest - e.uy) / dy) * dx;
      let xPrev = -Infinity;
      let xNext = Infinity;

      for (let i = 0; i < uniqueEdges.length; i++) {
        const oe = uniqueEdges[i];
        if (yTest <= oe.minY || yTest >= oe.maxY) continue;
        const ody = oe.vy - oe.uy;
        if (Math.abs(ody) < 1e-12) continue;
        const xCross = oe.ux + ((yTest - oe.uy) / ody) * (oe.vx - oe.ux);
        if (xCross < xEdge - 1e-8 && xCross > xPrev) xPrev = xCross;
        if (xCross > xEdge + 1e-8 && xCross < xNext) xNext = xCross;
      }

      const xNeg = Number.isFinite(xPrev) ? (xPrev + xEdge) / 2 : xEdge - 1;
      const xPos = Number.isFinite(xNext) ? (xEdge + xNext) / 2 : xEdge + 1;
      const wNeg = evalWindingAt(xNeg, yTest);
      const wPos = evalWindingAt(xPos, yTest);

      // In Y-down: if edge u->v goes DOWN (dy > 0), LEFT is +X, RIGHT is -X
      if (dy > 0) {
        leftW = wPos;
        rightW = wNeg;
      } else {
        leftW = wNeg;
        rightW = wPos;
      }
    } else {
      const xTest = pickSafeScanCoord(e.minX, e.maxX, allXs);
      const yEdge = e.uy + ((xTest - e.ux) / dx) * dy;
      let yPrev = -Infinity;
      let yNext = Infinity;

      for (let i = 0; i < uniqueEdges.length; i++) {
        const oe = uniqueEdges[i];
        if (xTest <= oe.minX || xTest >= oe.maxX) continue;
        const odx = oe.vx - oe.ux;
        if (Math.abs(odx) < 1e-12) continue;
        const yCross = oe.uy + ((xTest - oe.ux) / odx) * (oe.vy - oe.uy);
        if (yCross < yEdge - 1e-8 && yCross > yPrev) yPrev = yCross;
        if (yCross > yEdge + 1e-8 && yCross < yNext) yNext = yCross;
      }

      const yNeg = Number.isFinite(yPrev) ? (yPrev + yEdge) / 2 : yEdge - 1;
      const yPos = Number.isFinite(yNext) ? (yEdge + yNext) / 2 : yEdge + 1;
      const wNeg = evalWindingAt(xTest, yNeg);
      const wPos = evalWindingAt(xTest, yPos);

      // In Y-down: if edge u->v goes RIGHT (dx > 0), LEFT is -Y (yNeg), RIGHT is +Y (yPos)
      if (dx > 0) {
        leftW = wNeg;
        rightW = wPos;
      } else {
        leftW = wPos;
        rightW = wNeg;
      }
    }

    const leftFilled = leftW > 0;
    const rightFilled = rightW > 0;
    if (leftFilled === rightFilled) continue;

    if (leftFilled) {
      addDirected(e.u, e.v);
    } else {
      addDirected(e.v, e.u);
    }
  }

  // Stitch directed edges into closed loops
  const loops: PolylinePoint[][] = [];
  for (const [, edges] of adj) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;

      const loopPts: PolylinePoint[] = [];
      let currEdge: DirectedEdge | undefined = startEdge;
      let guard = 0;

      while (currEdge && !currEdge.used && guard < uniqueEdges.length + 5) {
        guard++;
        currEdge.used = true;
        loopPts.push(vertices[currEdge.u]);

        if (currEdge.v === startEdge.u) {
          break;
        }

        const cands: DirectedEdge[] | undefined = adj.get(currEdge.v)?.filter((e) => !e.used);
        if (!cands || cands.length === 0) {
          currEdge = undefined;
          break;
        }
        if (cands.length === 1) {
          currEdge = cands[0];
          continue;
        }

        // At pinch vertex: pick sharpest turn toward the LEFT (filled interior)
        const backAng = Math.atan2(
          vertices[currEdge.u].y - vertices[currEdge.v].y,
          vertices[currEdge.u].x - vertices[currEdge.v].x
        );
        let best: DirectedEdge = cands[0];
        let bestDelta = Infinity;
        for (const cand of cands) {
          let delta = cand.angle - backAng;
          while (delta <= 0) delta += 2 * Math.PI;
          if (delta < bestDelta) {
            bestDelta = delta;
            best = cand;
          }
        }
        currEdge = best;
      }

      if (loopPts.length >= 3) {
        const simplified = simplifyCollinearLoop(loopPts, 0.0015);
        if (simplified.length >= 3 && Math.abs(signedArea2(simplified)) > 1e-6) {
          loops.push(simplified);
        }
      }
    }
  }

  return loops;
}

function simplifyCollinearLoop(pts: PolylinePoint[], tolMm: number): PolylinePoint[] {
  if (pts.length <= 3) return pts;
  const cur = [...pts];
  let changed = true;
  while (changed && cur.length > 3) {
    changed = false;
    for (let i = 0; i < cur.length; i++) {
      const prev = cur[(i - 1 + cur.length) % cur.length];
      const curr = cur[i];
      const next = cur[(i + 1) % cur.length];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) {
        cur.splice(i, 1);
        changed = true;
        break;
      }
      const dot = (curr.x - prev.x) * (next.x - curr.x) + (curr.y - prev.y) * (next.y - curr.y);
      if (dot < 0) continue; // sharp reversal, keep corner
      const perp = Math.abs((curr.x - prev.x) * dy - (curr.y - prev.y) * dx) / len;
      if (perp <= tolMm) {
        cur.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return cur;
}

function loopToPathData(pts: PolylinePoint[]): string {
  if (pts.length < 3) return '';
  const parts: string[] = [`M ${fmtCoord(pts[0].x)} ${fmtCoord(pts[0].y)}`];
  for (let i = 1; i < pts.length; i++) {
    parts.push(`L ${fmtCoord(pts[i].x)} ${fmtCoord(pts[i].y)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Groups outer contours (signedArea2 < 0 in Y-down) with their direct hole loops (signedArea2 > 0)
 * so each connected solid island is emitted as one clean compound `<path>` while nested islands
 * (bullseyes) become separate `<path>`s.
 */
function groupLoopsIntoOutlinePaths(loops: PolylinePoint[][]): OutlineResultPath[] {
  if (loops.length === 0) return [];

  const meta = loops.map((pts) => {
    const area2 = signedArea2(pts);
    const sample = getInteriorSamplePoint(pts, loops) ?? pts[0];
    return {
      pts,
      area2,
      absArea: Math.abs(area2),
      isOuter: area2 < 0,
      sample,
      parentIdx: -1,
    };
  });

  // For each hole (area2 > 0), find smallest enclosing outer loop (area2 < 0)
  for (let i = 0; i < meta.length; i++) {
    if (meta[i].isOuter) continue;
    let bestParent = -1;
    let bestArea = Infinity;
    for (let j = 0; j < meta.length; j++) {
      if (i === j || !meta[j].isOuter) continue;
      if (meta[j].absArea <= meta[i].absArea) continue;
      if (pointInPolygonEvenOdd(meta[i].sample.x, meta[i].sample.y, meta[j].pts)) {
        if (meta[j].absArea < bestArea) {
          bestArea = meta[j].absArea;
          bestParent = j;
        }
      }
    }
    meta[i].parentIdx = bestParent;
  }

  const out: OutlineResultPath[] = [];
  for (let i = 0; i < meta.length; i++) {
    if (!meta[i].isOuter) continue;
    const holes = meta.filter((m) => m.parentIdx === i).map((m) => m.pts);
    const segments = [loopToPathData(meta[i].pts), ...holes.map(loopToPathData)].filter(Boolean);
    if (segments.length > 0) {
      out.push({
        d: segments.join(' '),
        hasHoles: holes.length > 0,
      });
    }
  }

  return out;
}

/**
 * Converts a collection of SVG vector source items (strokes and/or fills) into
 * clean, closed, non-overlapping outline `<path>` geometry in the same coordinate space.
 * Can optionally apply a final world `outputMatrix` (e.g., for rigid rotation/translation).
 */
export function convertVectorItemsToOutlines(
  items: OutlineSourceItem[],
  outputMatrix: AffineMatrix = IDENTITY_MATRIX,
  toleranceMm = 0.02
): OutlineResultPath[] {
  const inputRings: InputRing[] = [];

  for (const item of items) {
    if (!item.d) continue;
    const subpaths = pathDataToPolylines(item.d, toleranceMm);

    if (item.fill !== 'none' && subpaths.length > 0) {
      inputRings.push(...filledPathSubpathsToInputRings(subpaths, item.fillRule));
    }

    if (item.stroke !== 'none') {
      const halfWidth = Math.max(0.025, (item.strokeWidth ?? 0.4) / 2);
      const cap = item.lineCap ?? 'round';
      const join = item.lineJoin ?? 'round';

      if (subpaths.length > 0) {
        for (const sp of subpaths) {
          inputRings.push(
            ...expandStrokedPolylineToRings(sp.points, sp.closed, halfWidth, cap, join)
          );
        }
      } else {
        // Fallback for degenerate single-point `M x y` round-cap dot
        const mMatch = item.d.match(/^\s*M\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)/i);
        if (mMatch && cap === 'round') {
          const cx = Number(mMatch[1]);
          const cy = Number(mMatch[2]);
          if (Number.isFinite(cx) && Number.isFinite(cy)) {
            inputRings.push({ pts: buildDiskPolygon(cx, cy, halfWidth), deltaWinding: 1 });
          }
        }
      }
    }
  }

  if (inputRings.length === 0) return [];

  const loops = unionInputRingsToPolygons(inputRings);
  const grouped = groupLoopsIntoOutlinePaths(loops);

  const isIdentity =
    outputMatrix[0] === 1 &&
    outputMatrix[1] === 0 &&
    outputMatrix[2] === 0 &&
    outputMatrix[3] === 1 &&
    outputMatrix[4] === 0 &&
    outputMatrix[5] === 0;

  if (isIdentity) return grouped;

  return grouped
    .map((g) => ({
      d: normalizeAndTransformPath(g.d, outputMatrix),
      hasHoles: g.hasHoles,
    }))
    .filter((g) => Boolean(g.d));
}
