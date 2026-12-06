import {
  HOLE_EDGE_SAFETY_MARGIN_MM,
  MAX_DIMENSION_MM,
  MIN_DIMENSION_MM,
} from '../../data/constants';
import { buildBezierFramePath, getFrameDefinition } from '../../data/frames';
import { getSymbolDefinition, type SymbolPrimitive } from '../../data/symbols';
import type {
  BezierPoint,
  DesignObject,
  FrameType,
  KeychainProject,
  SymbolObject,
  TextObject,
} from '../../types/design';
import {
  getObjectDimensionsMm,
  isPointInPolygon,
  minDistanceToPolygonEdge,
  sampleFramePolygon,
} from '../dimensions/validation';
import {
  getFontOption,
  loadOpenTypeFontWithMeta,
  textToCenteredSvgPathData,
} from '../typography/fontLoader';

interface Pt2D {
  x: number;
  y: number;
}

export interface AutoContourResult {
  points: BezierPoint[];
  suggestedHole: { x: number; y: number } | null;
  targetObjectPatches?: Record<string, Partial<DesignObject>>;
  restorePresetFrame?: {
    type: Exclude<FrameType, 'custom-bezier'>;
    cornerRadius: number;
    width?: number;
    height?: number;
    shiftX?: number;
    shiftY?: number;
  };
  adjustedCanvas?: {
    width: number;
    height: number;
    shiftX: number;
    shiftY: number;
  };
}

const INF = 1e12;
const round2 = (n: number) => Number(n.toFixed(2));

function hasNonAsciiChars(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 127) return true;
  }
  return false;
}

/**
 * 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher, O(n)).
 */
function edt1d(
  f: Float32Array,
  n: number,
  d: Float32Array,
  v: Int32Array,
  z: Float32Array
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q++) {
    if (f[q] >= INF * 0.5) continue;
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
    while (k > 0 && s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
    }
    if (k === 0 && s <= z[0]) {
      v[0] = q;
      z[1] = INF;
    } else {
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
  }

  let idx = 0;
  for (let q = 0; q < n; q++) {
    while (z[idx + 1] < q) {
      idx++;
    }
    const dx = q - v[idx];
    d[q] = dx * dx + f[v[idx]];
  }
}

/**
 * Computes exact 2D squared Euclidean distance from every pixel to nearest foreground pixel (mask[i] === 1).
 */
function computeDistanceSq2D(mask: Uint8Array, w: number, h: number): Float32Array {
  const fCol = new Float32Array(h);
  const dCol = new Float32Array(h);
  const vCol = new Int32Array(h);
  const zCol = new Float32Array(h + 1);

  const g = new Float32Array(w * h);

  for (let x = 0; x < w; x++) {
    let hasFg = false;
    for (let y = 0; y < h; y++) {
      const val = mask[y * w + x] === 1 ? 0 : INF;
      fCol[y] = val;
      if (val === 0) hasFg = true;
    }
    if (!hasFg) {
      for (let y = 0; y < h; y++) g[y * w + x] = INF;
      continue;
    }
    edt1d(fCol, h, dCol, vCol, zCol);
    for (let y = 0; y < h; y++) {
      g[y * w + x] = dCol[y];
    }
  }

  const fRow = new Float32Array(w);
  const dRow = new Float32Array(w);
  const vRow = new Int32Array(w);
  const zRow = new Float32Array(w + 1);
  const out = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    let hasFinite = false;
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      const val = g[rowOffset + x];
      fRow[x] = val;
      if (val < INF * 0.5) hasFinite = true;
    }
    if (!hasFinite) {
      for (let x = 0; x < w; x++) out[rowOffset + x] = INF;
      continue;
    }
    edt1d(fRow, w, dRow, vRow, zRow);
    for (let x = 0; x < w; x++) {
      out[rowOffset + x] = dRow[x];
    }
  }

  return out;
}

function dilateMaskExact(mask: Uint8Array, w: number, h: number, radiusPx: number): Uint8Array {
  if (radiusPx <= 0.1) return new Uint8Array(mask);
  const distSq = computeDistanceSq2D(mask, w, h);
  const rSq = radiusPx * radiusPx;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (distSq[i] <= rSq) out[i] = 1;
  }
  return out;
}

function erodeMaskExact(mask: Uint8Array, w: number, h: number, radiusPx: number): Uint8Array {
  if (radiusPx <= 0.1) return new Uint8Array(mask);
  const inv = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || mask[idx] === 0) {
        inv[idx] = 1;
      }
    }
  }
  const distSq = computeDistanceSq2D(inv, w, h);
  const rSq = radiusPx * radiusPx;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (distSq[i] > rSq) out[i] = 1;
  }
  return out;
}

function stampCapsule(
  mask: Uint8Array,
  w: number,
  h: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radiusPx: number
): void {
  const minX = Math.max(1, Math.floor(Math.min(ax, bx) - radiusPx - 1));
  const maxX = Math.min(w - 2, Math.ceil(Math.max(ax, bx) + radiusPx + 1));
  const minY = Math.max(1, Math.floor(Math.min(ay, by) - radiusPx - 1));
  const maxY = Math.min(h - 2, Math.ceil(Math.max(ay, by) + radiusPx + 1));
  const rSq = radiusPx * radiusPx;
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let t = 0;
      if (abLenSq > 1e-6) {
        t = Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / abLenSq));
      }
      const px = ax + t * abx;
      const py = ay + t * aby;
      const dx = x - px;
      const dy = y - py;
      if (dx * dx + dy * dy <= rSq) {
        mask[y * w + x] = 1;
      }
    }
  }
}

/**
 * Ensures all foreground islands are merged into a single connected component
 * while keeping individual contours as tight as possible.
 */
function ensureSingleConnectedMask(
  rawMask: Uint8Array,
  w: number,
  h: number,
  paddingPx: number
): Uint8Array {
  const workingRaw = new Uint8Array(rawMask);

  for (let iter = 0; iter < 28; iter++) {
    const dilated = dilateMaskExact(workingRaw, w, h, paddingPx);
    const labels = new Int32Array(w * h);
    const comps: { id: number; boundary: { x: number; y: number }[]; count: number }[] = [];
    const queue = new Int32Array(w * h);

    let compId = 0;
    for (let i = 0; i < w * h; i++) {
      if (dilated[i] === 1 && labels[i] === 0) {
        compId++;
        let head = 0;
        let tail = 0;
        labels[i] = compId;
        queue[tail++] = i;
        const boundary: { x: number; y: number }[] = [];
        let count = 0;

        while (head < tail) {
          const idx = queue[head++];
          count++;
          const x = idx % w;
          const y = (idx - x) / w;

          let isEdge = false;
          const neighbors = [
            x > 0 ? idx - 1 : -1,
            x < w - 1 ? idx + 1 : -1,
            y > 0 ? idx - w : -1,
            y < h - 1 ? idx + w : -1,
          ];
          for (const nIdx of neighbors) {
            if (nIdx === -1) {
              isEdge = true;
            } else if (dilated[nIdx] === 0) {
              isEdge = true;
            } else if (labels[nIdx] === 0) {
              labels[nIdx] = compId;
              queue[tail++] = nIdx;
            }
          }
          if (isEdge && boundary.length < 2200) {
            boundary.push({ x, y });
          }
        }

        comps.push({ id: compId, boundary, count });
      }
    }

    if (comps.length <= 1) {
      return dilated;
    }

    comps.sort((a, b) => b.count - a.count);
    const main = comps[0];
    if (!main || main.boundary.length === 0) break;
    let bestA: { x: number; y: number } | undefined;
    let bestB: { x: number; y: number } | undefined;
    let bestDistSq = Infinity;

    const mainStep = Math.max(1, Math.floor(main.boundary.length / 320));
    for (let cIdx = 1; cIdx < comps.length; cIdx++) {
      const other = comps[cIdx];
      if (!other || other.boundary.length === 0) continue;
      const otherStep = Math.max(1, Math.floor(other.boundary.length / 240));
      for (let i = 0; i < main.boundary.length; i += mainStep) {
        const pa = main.boundary[i];
        for (let j = 0; j < other.boundary.length; j += otherStep) {
          const pb = other.boundary[j];
          const dSq = (pa.x - pb.x) ** 2 + (pa.y - pb.y) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestA = pa;
            bestB = pb;
          }
        }
      }
    }

    if (!bestA || !bestB) break;

    stampCapsule(
      workingRaw,
      w,
      h,
      bestA.x,
      bestA.y,
      bestB.x,
      bestB.y,
      Math.max(1.2, paddingPx * 0.14)
    );
  }

  return dilateMaskExact(workingRaw, w, h, paddingPx);
}

/**
 * Fills any enclosed internal holes so outer contour tracing yields one clean outer boundary.
 */
function fillInteriorHoles(mask: Uint8Array, w: number, h: number): Uint8Array {
  const outside = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  for (let x = 0; x < w; x++) {
    if (mask[x] === 0 && outside[x] === 0) {
      outside[x] = 1;
      queue[tail++] = x;
    }
    const bottomIdx = (h - 1) * w + x;
    if (mask[bottomIdx] === 0 && outside[bottomIdx] === 0) {
      outside[bottomIdx] = 1;
      queue[tail++] = bottomIdx;
    }
  }
  for (let y = 0; y < h; y++) {
    const leftIdx = y * w;
    if (mask[leftIdx] === 0 && outside[leftIdx] === 0) {
      outside[leftIdx] = 1;
      queue[tail++] = leftIdx;
    }
    const rightIdx = y * w + (w - 1);
    if (mask[rightIdx] === 0 && outside[rightIdx] === 0) {
      outside[rightIdx] = 1;
      queue[tail++] = rightIdx;
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) {
      const n = idx - 1;
      if (mask[n] === 0 && outside[n] === 0) {
        outside[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x < w - 1) {
      const n = idx + 1;
      if (mask[n] === 0 && outside[n] === 0) {
        outside[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - w;
      if (mask[n] === 0 && outside[n] === 0) {
        outside[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y < h - 1) {
      const n = idx + w;
      if (mask[n] === 0 && outside[n] === 0) {
        outside[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    out[i] = outside[i] === 1 ? 0 : 1;
  }
  return out;
}

function traceMaskOuterContour(mask: Uint8Array, w: number, h: number): Pt2D[] {
  let startX = -1;
  let startY = -1;
  outer: for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (mask[y * w + x] === 1) {
        startX = x;
        startY = y;
        break outer;
      }
    }
  }
  if (startX === -1) return [];

  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
  ];

  const boundary: Pt2D[] = [{ x: startX, y: startY }];
  let cx = startX;
  let cy = startY;
  let enterDir = 0;
  const maxSteps = w * h * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let i = 0; i < 8; i++) {
      const dir = (enterDir + i) % 8;
      const nx = cx + dirs[dir][0];
      const ny = cy + dirs[dir][1];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx] === 1) {
        if (nx === startX && ny === startY && boundary.length > 3) {
          return boundary;
        }
        boundary.push({ x: nx, y: ny });
        cx = nx;
        cy = ny;
        enterDir = (dir + 5) % 8;
        found = true;
        break;
      }
    }
    if (!found) break;
  }

  return boundary;
}

function distToSegment(pt: Pt2D, a: Pt2D, b: Pt2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

function rdpSimplify(points: Pt2D[], epsilon: number): Pt2D[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let maxIdx = 0;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const d = distToSegment(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, maxIdx + 1), epsilon);
    const right = rdpSimplify(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Lightly denoises pixel stair-stepping on dense raw boundary points (~0.1mm step)
 * without collapsing real shape peaks or valleys.
 */
function denoisePixelStairs(points: Pt2D[], passes = 2): Pt2D[] {
  let curr = points;
  for (let p = 0; p < passes; p++) {
    const n = curr.length;
    if (n < 6) break;
    const next: Pt2D[] = [];
    for (let i = 0; i < n; i++) {
      const a = curr[(i - 1 + n) % n];
      const b = curr[i];
      const c = curr[(i + 1) % n];
      next.push({
        x: 0.2 * a.x + 0.6 * b.x + 0.2 * c.x,
        y: 0.2 * a.y + 0.6 * b.y + 0.2 * c.y,
      });
    }
    curr = next;
  }
  return curr;
}

/**
 * Splits long straight spans and ensures the circular arc around the hanging hole
 * has balanced segment spacing (~2.2mm) so the hole ear renders as a smooth circle.
 */
function refineContourAndHoleArc(
  points: Pt2D[],
  holeCenter: Pt2D | null,
  tabRadius: number
): Pt2D[] {
  const n = points.length;
  if (n < 3) return points;

  const out: Pt2D[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];

    let ptA = a;
    if (holeCenter) {
      const dA = Math.hypot(a.x - holeCenter.x, a.y - holeCenter.y);
      if (Math.abs(dA - tabRadius) <= 0.45 && dA > 0.1) {
        // Gently snap crown vertices onto exact circular radius for a crisp arc
        const ux = (a.x - holeCenter.x) / dA;
        const uy = (a.y - holeCenter.y) / dA;
        ptA = {
          x: a.x * 0.25 + (holeCenter.x + ux * tabRadius) * 0.75,
          y: a.y * 0.25 + (holeCenter.y + uy * tabRadius) * 0.75,
        };
      }
    }
    out.push(ptA);

    const nearHoleSeg =
      holeCenter &&
      (Math.hypot(a.x - holeCenter.x, a.y - holeCenter.y) <= tabRadius + 1.2 ||
        Math.hypot(b.x - holeCenter.x, b.y - holeCenter.y) <= tabRadius + 1.2);
    const maxSeg = nearHoleSeg ? 2.2 : 7.5;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);

    if (dist > maxSeg) {
      const parts = Math.ceil(dist / maxSeg);
      for (let k = 1; k < parts; k++) {
        const t = k / parts;
        const mid = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        };
        if (holeCenter && nearHoleSeg) {
          const dm = Math.hypot(mid.x - holeCenter.x, mid.y - holeCenter.y);
          if (dm < tabRadius && dm > 0.1) {
            // Keep interpolated arc points outside/on the true circular arc
            const ux = (mid.x - holeCenter.x) / dm;
            const uy = (mid.y - holeCenter.y) / dm;
            out.push({
              x: holeCenter.x + ux * tabRadius,
              y: holeCenter.y + uy * tabRadius,
            });
            continue;
          }
        }
        out.push(mid);
      }
    }
  }
  return out;
}

/**
 * Fits curvature-adaptive G1 cubic Bezier handles:
 * - Tight & faithful to original image/text contours along the artwork body
 * - Smooth circular arc & rounded neck fillets around the hanging hole
 */
function fitContourWithCircularHoleArc(
  points: Pt2D[],
  holeCenter: Pt2D | null,
  tabRadius: number,
  preserveSharpCorners = false
): BezierPoint[] {
  const n = points.length;
  if (n < 3) return [];

  return points.map((curr, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const dPrev = Math.hypot(v1x, v1y);
    const dNext = Math.hypot(v2x, v2y);

    const distToHole = holeCenter
      ? Math.hypot(curr.x - holeCenter.x, curr.y - holeCenter.y)
      : Infinity;

    // 1. Circular crown around the hanging hole: use true circle tangent!
    if (holeCenter && Math.abs(distToHole - tabRadius) <= 0.45 && distToHole > 0.2) {
      const rx = (curr.x - holeCenter.x) / distToHole;
      const ry = (curr.y - holeCenter.y) / distToHole;
      // Tangent perpendicular to radius vector, oriented with traversal direction (next - prev)
      let tx = -ry;
      let ty = rx;
      const chordX = next.x - prev.x;
      const chordY = next.y - prev.y;
      if (tx * chordX + ty * chordY < 0) {
        tx = -tx;
        ty = -ty;
      }
      const inLen = Math.min(3.5, dPrev * 0.33);
      const outLen = Math.min(3.5, dNext * 0.33);
      return {
        x: round2(curr.x),
        y: round2(curr.y),
        handleIn: { dx: round2(-tx * inLen), dy: round2(-ty * inLen) },
        handleOut: { dx: round2(tx * outLen), dy: round2(ty * outLen) },
      };
    }

    // 2. Smooth neck transition near the hanging hole
    if (holeCenter && distToHole <= tabRadius + 2.0) {
      const vx = next.x - prev.x;
      const vy = next.y - prev.y;
      const len = Math.hypot(vx, vy) || 1;
      const ux = vx / len;
      const uy = vy / len;
      const inLen = Math.min(2.6, dPrev * 0.25);
      const outLen = Math.min(2.6, dNext * 0.25);
      return {
        x: round2(curr.x),
        y: round2(curr.y),
        handleIn: { dx: round2(-ux * inLen), dy: round2(-uy * inLen) },
        handleOut: { dx: round2(ux * outLen), dy: round2(uy * outLen) },
      };
    }

    // 3. Artwork / preset-frame body: tight shape-hugging curvature-adaptive handles
    const dot =
      (v1x * v2x + v1y * v2y) / (Math.max(1e-6, dPrev) * Math.max(1e-6, dNext));

    const sharpThreshold = preserveSharpCorners ? 0.55 : -0.25;
    if (dot < sharpThreshold) {
      return {
        x: round2(curr.x),
        y: round2(curr.y),
        handleIn: null,
        handleOut: null,
      };
    }

    const vx = next.x - prev.x;
    const vy = next.y - prev.y;
    const len = Math.hypot(vx, vy) || 1;
    const ux = vx / len;
    const uy = vy / len;

    const factor = dot > 0.65 ? 0.24 : dot > 0.2 ? 0.17 : 0.11;
    const maxHandleMm = dot > 0.65 ? 3.8 : dot > 0.2 ? 2.2 : 1.1;

    const inLen = Math.min(maxHandleMm, dPrev * factor);
    const outLen = Math.min(maxHandleMm, dNext * factor);

    return {
      x: round2(curr.x),
      y: round2(curr.y),
      handleIn: { dx: round2(-ux * inLen), dy: round2(-uy * inLen) },
      handleOut: { dx: round2(ux * outLen), dy: round2(uy * outLen) },
    };
  });
}

function drawBuiltinPrimitiveToCtx(
  ctx: CanvasRenderingContext2D,
  prim: SymbolPrimitive,
  obj: SymbolObject
): void {
  const avgScale = (obj.width + obj.height) / 200;
  const strokeInNorm = Math.max(1.2, obj.strokeWidth / Math.max(avgScale, 0.01));
  const useFill = prim.forceFill ? true : prim.forceStroke ? false : obj.filled;

  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = strokeInNorm;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (prim.tag === 'path') {
    const path = new Path2D(String(prim.attrs.d));
    if (useFill) ctx.fill(path);
    else ctx.stroke(path);
    return;
  }

  if (prim.tag === 'circle') {
    const cx = Number(prim.attrs.cx);
    const cy = Number(prim.attrs.cy);
    const r = Number(prim.attrs.r);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (useFill) ctx.fill();
    else ctx.stroke();
    return;
  }

  if (prim.tag === 'rect') {
    const x = Number(prim.attrs.x);
    const y = Number(prim.attrs.y);
    const w = Number(prim.attrs.width);
    const h = Number(prim.attrs.height);
    const rx = Number(prim.attrs.rx ?? 0);
    ctx.beginPath();
    if (rx > 0 && typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rx);
    } else {
      ctx.rect(x, y, w, h);
    }
    if (useFill) ctx.fill();
    else ctx.stroke();
    return;
  }

  if (prim.tag === 'line') {
    ctx.beginPath();
    ctx.moveTo(Number(prim.attrs.x1), Number(prim.attrs.y1));
    ctx.lineTo(Number(prim.attrs.x2), Number(prim.attrs.y2));
    ctx.stroke();
    return;
  }

  if (prim.tag === 'polygon') {
    const pairs = String(prim.attrs.points)
      .trim()
      .split(/[\s]+/)
      .map((pair) => pair.split(',').map(Number))
      .filter((xy) => xy.length === 2 && xy.every(Number.isFinite));
    if (pairs.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(pairs[0][0], pairs[0][1]);
      for (let i = 1; i < pairs.length; i++) {
        ctx.lineTo(pairs[i][0], pairs[i][1]);
      }
      ctx.closePath();
      if (useFill) ctx.fill();
      else ctx.stroke();
    }
  }
}

async function renderCustomSvgToCtx(
  ctx: CanvasRenderingContext2D,
  obj: SymbolObject
): Promise<boolean> {
  if (!obj.customSvg) return false;
  const [vx, vy, vw, vh] = obj.customSvg.viewBox;
  const cleanInner = obj.customSvg.innerSvg.replace(/currentColor/gi, '#000000');
  const pxW = Math.max(96, Math.min(800, Math.round(obj.width * 16)));
  const pxH = Math.max(96, Math.min(800, Math.round(obj.height * 16)));
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${pxW}" height="${pxH}" color="#000000" preserveAspectRatio="none">${cleanInner}</svg>`;
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('SVG image load failed'));
      image.src = dataUrl;
    });
    ctx.drawImage(img, -obj.width / 2, -obj.height / 2, obj.width, obj.height);
    return true;
  } catch {
    return false;
  }
}

async function renderTextObjectToCtx(
  ctx: CanvasRenderingContext2D,
  textObj: TextObject,
  dims: { width: number; height: number }
): Promise<void> {
  const needsCjk = hasNonAsciiChars(textObj.content);
  const { font, hasNativeBold, hasNativeItalic } = await loadOpenTypeFontWithMeta(
    textObj.fontId,
    textObj.bold,
    textObj.italic,
    needsCjk
  );

  if (font) {
    try {
      const useSyntheticItalic = textObj.italic && !hasNativeItalic;
      const useSyntheticBold = textObj.bold && !hasNativeBold;
      const pathRes = textToCenteredSvgPathData(font, textObj, {
        syntheticItalic: useSyntheticItalic,
      });
      if (pathRes && pathRes.d) {
        const p2d = new Path2D(pathRes.d);
        ctx.fillStyle = '#000000';
        ctx.fill(p2d);
        if (useSyntheticBold || !textObj.filled) {
          const boldExtra = useSyntheticBold ? Math.max(0.28, textObj.fontSize * 0.055) : 0;
          const baseStroke = !textObj.filled ? Math.max(0.4, textObj.strokeWidth) : 0;
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = Math.max(boldExtra, baseStroke + boldExtra * 0.65);
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke(p2d);
        }
        return;
      }
    } catch {
      // Fall through cleanly to Canvas2D font rendering
    }
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const fontOpt = getFontOption(textObj.fontId);
  const lines = textObj.content.split(/\r?\n/);
  const fontScale = 12;
  const lineHeight = textObj.fontSize * (textObj.lineHeight ?? 1.25) * fontScale;
  const letterSpacingPx = (textObj.letterSpacing ?? 0) * fontScale;
  const totalH = (lines.length - 1) * lineHeight;

  const weight = textObj.bold ? '700' : '400';
  const style = textObj.italic ? 'italic' : 'normal';
  ctx.save();
  ctx.scale(1 / fontScale, 1 / fontScale);
  ctx.font = `${style} ${weight} ${textObj.fontSize * fontScale}px ${fontOpt.cssFamily}`;
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(0.45, textObj.strokeWidth) * fontScale;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.textBaseline = 'middle';

  const xShift =
    textObj.align === 'left'
      ? (-dims.width / 2 + 0.4) * fontScale
      : textObj.align === 'right'
      ? (dims.width / 2 - 0.4) * fontScale
      : 0;

  lines.forEach((line, i) => {
    const y = -totalH / 2 + i * lineHeight;
    const textLine = line || ' ';

    if (Math.abs(letterSpacingPx) < 0.05 * fontScale) {
      ctx.textAlign = textObj.align;
      ctx.fillText(textLine, xShift, y);
      if (!textObj.filled) ctx.strokeText(textLine, xShift, y);
      return;
    }

    const chars = Array.from(textLine);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalLineW =
      widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * letterSpacingPx;

    let cursorX =
      textObj.align === 'left'
        ? xShift
        : textObj.align === 'right'
        ? xShift - totalLineW
        : xShift - totalLineW / 2;

    ctx.textAlign = 'left';
    chars.forEach((ch, cIdx) => {
      ctx.fillText(ch, cursorX, y);
      if (!textObj.filled) ctx.strokeText(ch, cursorX, y);
      cursorX += widths[cIdx] + letterSpacingPx;
    });
  });
  ctx.restore();
}

function chooseCanvasTransform(
  contourPoints: BezierPoint[],
  hole: { x: number; y: number } | null,
  project: KeychainProject
): {
  points: BezierPoint[];
  suggestedHole: { x: number; y: number } | null;
  adjustedCanvas?: { width: number; height: number; shiftX: number; shiftY: number };
} {
  const pathData = buildBezierFramePath(contourPoints, project.width, project.height);
  const poly = sampleFramePolygon(pathData, 160);
  const ptsToMeasure = poly.length >= 3 ? poly : contourPoints;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of ptsToMeasure) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const cW = maxX - minX;
  const cH = maxY - minY;
  const edgePad = 2.0;

  const fitsCurrent =
    minX >= 1.2 &&
    minY >= 1.2 &&
    maxX <= project.width - 1.2 &&
    maxY <= project.height - 1.2;

  if (fitsCurrent) {
    return {
      points: contourPoints,
      suggestedHole: hole,
    };
  }

  const nextWidth = Math.min(
    MAX_DIMENSION_MM,
    Math.max(MIN_DIMENSION_MM, project.width, Math.ceil(cW + edgePad * 2))
  );
  const nextHeight = Math.min(
    MAX_DIMENSION_MM,
    Math.max(MIN_DIMENSION_MM, project.height, Math.ceil(cH + edgePad * 2))
  );

  const cCenterX = (minX + maxX) / 2;
  const cCenterY = (minY + maxY) / 2;
  const shiftX = round2(nextWidth / 2 - cCenterX);
  const shiftY = round2(nextHeight / 2 - cCenterY);

  const clampX = (x: number) => round2(Math.max(1.2, Math.min(nextWidth - 1.2, x)));
  const clampY = (y: number) => round2(Math.max(1.2, Math.min(nextHeight - 1.2, y)));

  const shiftedPoints = contourPoints.map((pt) => ({
    x: clampX(pt.x + shiftX),
    y: clampY(pt.y + shiftY),
    handleIn: pt.handleIn ?? null,
    handleOut: pt.handleOut ?? null,
  }));

  const shiftedHole = hole
    ? { x: round2(hole.x + shiftX), y: round2(hole.y + shiftY) }
    : null;

  return {
    points: shiftedPoints,
    suggestedHole: shiftedHole,
    adjustedCanvas: {
      width: nextWidth,
      height: nextHeight,
      shiftX,
      shiftY,
    },
  };
}

/**
 * Generates a tight-fitting, laser-ready `custom-bezier` cut contour around
 * one target object or multiple objects, with a smooth circular hanging-hole arc
 * that automatically adapts to either an auto-placed top hole or the user's custom hole position.
 */
export async function generateSmoothContourFrame(params: {
  project: KeychainProject;
  targetObject?: DesignObject;
  targetObjects?: DesignObject[];
  paddingMm?: number;
  useCurrentHolePosition?: boolean;
}): Promise<AutoContourResult> {
  const {
    project,
    paddingMm = 2.2,
    useCurrentHolePosition = false,
  } = params;

  const sourceList = params.targetObjects
    ? params.targetObjects
    : params.targetObject
    ? [params.targetObject]
    : project.objects;

  if (sourceList.length === 0) {
    throw new Error('畫布上尚無圖案或文字物件');
  }

  const targetObjectPatches: Record<string, Partial<DesignObject>> = {};
  const workingObjects: DesignObject[] = sourceList.map((obj) => {
    const rawDims = getObjectDimensionsMm(obj);
    const holeExtraH = project.hole.enabled ? project.hole.diameter + 4.5 : 0;
    const maxAllowedW = MAX_DIMENSION_MM - paddingMm * 2 - 4;
    const maxAllowedH = MAX_DIMENSION_MM - paddingMm * 2 - holeExtraH - 4;

    if (rawDims.width > maxAllowedW || rawDims.height > maxAllowedH) {
      const shrink = Math.min(maxAllowedW / rawDims.width, maxAllowedH / rawDims.height);
      if (obj.type === 'symbol') {
        const w = round2(Math.max(2, obj.width * shrink));
        const h = round2(Math.max(2, obj.height * shrink));
        targetObjectPatches[obj.id] = { width: w, height: h };
        return { ...obj, width: w, height: h };
      } else {
        const fs = round2(Math.max(2.5, obj.fontSize * shrink));
        targetObjectPatches[obj.id] = { fontSize: fs };
        return { ...obj, fontSize: fs };
      }
    }
    return obj;
  });

  const holeDia = project.hole.diameter;
  const holeR = holeDia / 2;
  const safeTabRadius = holeR + HOLE_EDGE_SAFETY_MARGIN_MM + 0.65;
  const microClosingMm = 0.55;

  // Compute combined world bounding box of all target objects (+ custom hole if locked)
  let worldMinX = Infinity;
  let worldMinY = Infinity;
  let worldMaxX = -Infinity;
  let worldMaxY = -Infinity;

  for (const obj of workingObjects) {
    const dims = getObjectDimensionsMm(obj);
    const rad = (obj.rotation * Math.PI) / 180;
    const rotW =
      Math.abs(dims.width * Math.cos(rad)) + Math.abs(dims.height * Math.sin(rad));
    const rotH =
      Math.abs(dims.width * Math.sin(rad)) + Math.abs(dims.height * Math.cos(rad));
    worldMinX = Math.min(worldMinX, obj.x - rotW / 2);
    worldMaxX = Math.max(worldMaxX, obj.x + rotW / 2);
    worldMinY = Math.min(worldMinY, obj.y - rotH / 2);
    worldMaxY = Math.max(worldMaxY, obj.y + rotH / 2);
  }

  if (useCurrentHolePosition && project.hole.enabled) {
    worldMinX = Math.min(worldMinX, project.hole.x - safeTabRadius - 1);
    worldMaxX = Math.max(worldMaxX, project.hole.x + safeTabRadius + 1);
    worldMinY = Math.min(worldMinY, project.hole.y - safeTabRadius - 1);
    worldMaxY = Math.max(worldMaxY, project.hole.y + safeTabRadius + 1);
  }

  const worldCenterX = (worldMinX + worldMaxX) / 2;
  const worldCenterY = (worldMinY + worldMaxY) / 2;
  const spanW = Math.max(8, worldMaxX - worldMinX);
  const spanH = Math.max(8, worldMaxY - worldMinY);

  const hasStyledText = workingObjects.some(
    (o) => o.type === 'text' && (o.bold || o.italic)
  );
  const marginMm = paddingMm + safeTabRadius * 2 + microClosingMm + (hasStyledText ? 9 : 6);
  const localW = Math.max(18, spanW + marginMm * 2);
  const localH = Math.max(18, spanH + marginMm * 2);
  const pxPerMm = Math.min(14, Math.max(6.5, 680 / Math.max(localW, localH)));

  const bmpW = Math.max(64, Math.round(localW * pxPerMm));
  const bmpH = Math.max(64, Math.round(localH * pxPerMm));
  const originXmm = localW / 2;
  const originYmm =
    localH / 2 + (!useCurrentHolePosition && project.hole.enabled ? safeTabRadius * 0.42 : 0);

  const canvas = document.createElement('canvas');
  canvas.width = bmpW;
  canvas.height = bmpH;
  const ctx = canvas.getContext('2d');

  const firstObj = workingObjects[0];
  if (!ctx) {
    const hw = spanW / 2 + paddingMm;
    const hh = spanH / 2 + paddingMm;
    const fallbackPts = fitContourWithCircularHoleArc(
      [
        { x: worldCenterX - hw, y: worldCenterY - hh },
        { x: worldCenterX + hw, y: worldCenterY - hh },
        { x: worldCenterX + hw, y: worldCenterY + hh },
        { x: worldCenterX - hw, y: worldCenterY + hh },
      ],
      null,
      safeTabRadius
    );
    return {
      points: fallbackPts,
      suggestedHole: project.hole.enabled
        ? useCurrentHolePosition
          ? { x: project.hole.x, y: project.hole.y }
          : { x: round2(worldCenterX), y: round2(worldCenterY - hh + holeR + 1.8) }
        : null,
      targetObjectPatches:
        Object.keys(targetObjectPatches).length > 0 ? targetObjectPatches : undefined,
    };
  }

  ctx.clearRect(0, 0, bmpW, bmpH);
  for (const obj of workingObjects) {
    const dims = getObjectDimensionsMm(obj);
    const rad = (obj.rotation * Math.PI) / 180;
    const lx = originXmm + (obj.x - worldCenterX);
    const ly = originYmm + (obj.y - worldCenterY);

    ctx.save();
    ctx.scale(pxPerMm, pxPerMm);
    ctx.translate(lx, ly);
    ctx.rotate(rad);

    if (obj.type === 'symbol') {
      if (obj.shape === 'custom-svg' && obj.customSvg) {
        const ok = await renderCustomSvgToCtx(ctx, obj);
        if (!ok) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
        }
      } else {
        const symDef = getSymbolDefinition(obj.shape);
        const sx = obj.width / 100;
        const sy = obj.height / 100;
        ctx.save();
        ctx.scale(sx, sy);
        ctx.translate(-50, -50);
        for (const prim of symDef.primitives) {
          drawBuiltinPrimitiveToCtx(ctx, prim, obj);
        }
        ctx.restore();
      }
    } else {
      await renderTextObjectToCtx(ctx, obj, dims);
    }
    ctx.restore();
  }

  const imgData = ctx.getImageData(0, 0, bmpW, bmpH).data;
  const rawMask = new Uint8Array(bmpW * bmpH);
  let minPxX = bmpW;
  let maxPxX = -1;
  let minPxY = bmpH;
  let maxPxY = -1;

  for (let y = 0; y < bmpH; y++) {
    for (let x = 0; x < bmpW; x++) {
      if (imgData[(y * bmpW + x) * 4 + 3] >= 28) {
        rawMask[y * bmpW + x] = 1;
        if (x < minPxX) minPxX = x;
        if (x > maxPxX) maxPxX = x;
        if (y < minPxY) minPxY = y;
        if (y > maxPxY) maxPxY = y;
      }
    }
  }

  if (maxPxX < 0) {
    const dims = getObjectDimensionsMm(firstObj);
    const bx1 = Math.round((originXmm - Math.max(3, dims.width / 2)) * pxPerMm);
    const bx2 = Math.round((originXmm + Math.max(3, dims.width / 2)) * pxPerMm);
    const by1 = Math.round((originYmm - Math.max(3, dims.height / 2)) * pxPerMm);
    const by2 = Math.round((originYmm + Math.max(3, dims.height / 2)) * pxPerMm);
    for (let y = Math.max(1, by1); y <= Math.min(bmpH - 2, by2); y++) {
      for (let x = Math.max(1, bx1); x <= Math.min(bmpW - 2, bx2); x++) {
        rawMask[y * bmpW + x] = 1;
      }
    }
    minPxX = Math.max(1, bx1);
    maxPxX = Math.min(bmpW - 2, bx2);
    minPxY = Math.max(1, by1);
    maxPxY = Math.min(bmpH - 2, by2);
  }

  const paddingPx = paddingMm * pxPerMm;
  let mask = ensureSingleConnectedMask(rawMask, bmpW, bmpH, paddingPx);

  // Subtle closing ONLY to remove tiny <1mm pinholes while keeping valleys and concavities intact
  const closePx = microClosingMm * pxPerMm;
  mask = erodeMaskExact(dilateMaskExact(mask, bmpW, bmpH, closePx), bmpW, bmpH, closePx);

  // Place or preserve hanging hole, then integrate circular arc ear + smooth connecting neck
  let localHoleMm: Pt2D | null = null;
  if (project.hole.enabled) {
    let hxPx: number;
    let hyPx: number;
    let stemTargetX: number;
    let stemTargetY: number;

    if (useCurrentHolePosition) {
      const holeLocalXmm = originXmm + (project.hole.x - worldCenterX);
      const holeLocalYmm = originYmm + (project.hole.y - worldCenterY);
      localHoleMm = { x: holeLocalXmm, y: holeLocalYmm };
      hxPx = holeLocalXmm * pxPerMm;
      hyPx = holeLocalYmm * pxPerMm;

      // Find nearest pixel on the dilated mask so the circular hole ear connects cleanly
      let bestDistSq = Infinity;
      stemTargetX = (minPxX + maxPxX) / 2;
      stemTargetY = (minPxY + maxPxY) / 2;
      const step = Math.max(1, Math.floor(Math.max(bmpW, bmpH) / 140));
      for (let y = 1; y < bmpH - 1; y += step) {
        for (let x = 1; x < bmpW - 1; x += step) {
          if (mask[y * bmpW + x] === 1) {
            const dSq = (x - hxPx) ** 2 + (y - hyPx) ** 2;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              stemTargetX = x;
              stemTargetY = y;
            }
          }
        }
      }
      // Step slightly deeper inside the mask so neck blends smoothly
      const dx = stemTargetX - hxPx;
      const dy = stemTargetY - hyPx;
      const dLen = Math.hypot(dx, dy) || 1;
      stemTargetX += (dx / dLen) * Math.min(paddingPx * 0.65, 16);
      stemTargetY += (dy / dLen) * Math.min(paddingPx * 0.65, 16);
    } else {
      const centerPxX = Math.round((minPxX + maxPxX) / 2);
      const stripHalfPx = Math.round(safeTabRadius * 0.75 * pxPerMm);
      let localTopPxY = bmpH;
      stemTargetX = centerPxX;
      stemTargetY = minPxY;

      for (let y = minPxY; y <= maxPxY; y++) {
        for (
          let x = Math.max(minPxX, centerPxX - stripHalfPx);
          x <= Math.min(maxPxX, centerPxX + stripHalfPx);
          x++
        ) {
          if (rawMask[y * bmpW + x] === 1) {
            localTopPxY = y;
            stemTargetX = x;
            stemTargetY = y + paddingPx * 0.45;
            break;
          }
        }
        if (localTopPxY < bmpH) break;
      }
      if (localTopPxY >= bmpH) localTopPxY = minPxY;

      const holeLocalXmm = centerPxX / pxPerMm;
      const holeLocalYmm = localTopPxY / pxPerMm - (holeR + 1.0);
      localHoleMm = { x: holeLocalXmm, y: holeLocalYmm };
      hxPx = holeLocalXmm * pxPerMm;
      hyPx = holeLocalYmm * pxPerMm;
    }

    const tabRadiusPx = safeTabRadius * pxPerMm;
    // Stamp circular hole ear + tapered connecting neck
    stampCapsule(mask, bmpW, bmpH, hxPx, hyPx, hxPx, hyPx, tabRadiusPx);
    stampCapsule(
      mask,
      bmpW,
      bmpH,
      hxPx,
      hyPx,
      stemTargetX,
      stemTargetY,
      tabRadiusPx * 0.74
    );
  }

  mask = fillInteriorHoles(mask, bmpW, bmpH);

  const contourPx = traceMaskOuterContour(mask, bmpW, bmpH);
  if (contourPx.length < 6) {
    const hw = spanW / 2 + paddingMm;
    const hh = spanH / 2 + paddingMm;
    const fallbackPts = fitContourWithCircularHoleArc(
      [
        { x: worldCenterX - hw, y: worldCenterY - hh },
        { x: worldCenterX + hw, y: worldCenterY - hh },
        { x: worldCenterX + hw, y: worldCenterY + hh },
        { x: worldCenterX - hw, y: worldCenterY + hh },
      ],
      null,
      safeTabRadius
    );
    return {
      points: fallbackPts,
      suggestedHole: project.hole.enabled
        ? useCurrentHolePosition
          ? { x: project.hole.x, y: project.hole.y }
          : { x: round2(worldCenterX), y: round2(worldCenterY - hh + holeR + 1.8) }
        : null,
      targetObjectPatches:
        Object.keys(targetObjectPatches).length > 0 ? targetObjectPatches : undefined,
    };
  }

  const toWorldMm = (p: Pt2D): Pt2D => ({
    x: p.x / pxPerMm - originXmm + worldCenterX,
    y: p.y / pxPerMm - originYmm + worldCenterY,
  });

  const holeWorldMm: Pt2D | null = localHoleMm
    ? {
        x: round2(localHoleMm.x - originXmm + worldCenterX),
        y: round2(localHoleMm.y - originYmm + worldCenterY),
      }
    : null;

  const rawPolyMm = denoisePixelStairs(contourPx.map(toWorldMm), 2);
  let eps = 0.14;
  let simplified = rdpSimplify([...rawPolyMm, rawPolyMm[0]], eps);
  if (simplified.length > 3) simplified.pop();

  while (simplified.length > 62 && eps < 0.45) {
    eps += 0.05;
    simplified = rdpSimplify([...rawPolyMm, rawPolyMm[0]], eps);
    if (simplified.length > 3) simplified.pop();
  }

  const refined = refineContourAndHoleArc(simplified, holeWorldMm, safeTabRadius);
  let bezierPoints = fitContourWithCircularHoleArc(refined, holeWorldMm, safeTabRadius);
  if (bezierPoints.length < 3) {
    const hw = spanW / 2 + paddingMm;
    const hh = spanH / 2 + paddingMm;
    bezierPoints = fitContourWithCircularHoleArc(
      [
        { x: worldCenterX - hw, y: worldCenterY - hh },
        { x: worldCenterX + hw, y: worldCenterY - hh },
        { x: worldCenterX + hw, y: worldCenterY + hh },
        { x: worldCenterX - hw, y: worldCenterY + hh },
      ],
      holeWorldMm,
      safeTabRadius
    );
  }

  let finalHole: { x: number; y: number } | null = holeWorldMm;
  if (project.hole.enabled && holeWorldMm && !useCurrentHolePosition) {
    const pathData = buildBezierFramePath(bezierPoints, project.width, project.height);
    const poly = sampleFramePolygon(pathData, 180);
    const minSafeDist = holeR + HOLE_EDGE_SAFETY_MARGIN_MM;

    if (
      poly.length >= 3 &&
      (!isPointInPolygon(holeWorldMm, poly) ||
        minDistanceToPolygonEdge(holeWorldMm, poly) < minSafeDist)
    ) {
      let best: { x: number; y: number } | null = null;
      let bestScore = -Infinity;
      for (let dy = -3; dy <= 12; dy += 0.35) {
        const probe = { x: holeWorldMm.x, y: holeWorldMm.y + dy };
        if (isPointInPolygon(probe, poly)) {
          const edgeDist = minDistanceToPolygonEdge(probe, poly);
          if (edgeDist >= minSafeDist) {
            best = { x: round2(probe.x), y: round2(probe.y) };
            break;
          }
          if (edgeDist > bestScore) {
            bestScore = edgeDist;
            best = { x: round2(probe.x), y: round2(probe.y) };
          }
        }
      }
      finalHole = best ?? holeWorldMm;
    }
  }

  const fitted = chooseCanvasTransform(bezierPoints, finalHole, project);
  return {
    points: fitted.points,
    suggestedHole: fitted.suggestedHole,
    targetObjectPatches:
      Object.keys(targetObjectPatches).length > 0 ? targetObjectPatches : undefined,
    adjustedCanvas: fitted.adjustedCanvas,
  };
}

/**
 * Adjusts a preset frame (or manually drawn Bezier frame) to smoothly accommodate
 * a moved hanging hole without replacing the frame with object contours.
 */
export function generatePresetFrameWithHoleContour(
  project: KeychainProject
): AutoContourResult {
  const presetOrigin =
    project.frame.type === 'custom-bezier' &&
    project.frame.contourOrigin?.mode === 'preset-frame'
      ? project.frame.contourOrigin
      : null;

  const baseType: FrameType =
    project.frame.type !== 'custom-bezier'
      ? project.frame.type
      : presetOrigin
      ? presetOrigin.baseFrameType
      : 'custom-bezier';

  const baseCornerRadius = presetOrigin
    ? presetOrigin.cornerRadius
    : project.frame.cornerRadius;
  const baseWidth = presetOrigin?.baseWidth ?? project.width;
  const baseHeight = presetOrigin?.baseHeight ?? project.height;
  const offsetX = presetOrigin?.offsetX ?? 0;
  const offsetY = presetOrigin?.offsetY ?? 0;

  const baseDef = getFrameDefinition(baseType);
  const basePathData = baseDef.getPath(
    baseWidth,
    baseHeight,
    baseCornerRadius,
    project.frame.customBezierPoints
  );

  const holeR = project.hole.diameter / 2;
  const safeTabRadius = holeR + HOLE_EDGE_SAFETY_MARGIN_MM + 0.65;
  const holePt = { x: project.hole.x, y: project.hole.y };

  if (baseType !== 'custom-bezier' && project.hole.enabled) {
    const polyLocal = sampleFramePolygon(basePathData, 200);
    const polyWorld =
      offsetX !== 0 || offsetY !== 0
        ? polyLocal.map((p) => ({ x: p.x + offsetX, y: p.y + offsetY }))
        : polyLocal;
    const minSafeDist = holeR + HOLE_EDGE_SAFETY_MARGIN_MM;
    if (
      polyWorld.length >= 3 &&
      isPointInPolygon(holePt, polyWorld) &&
      minDistanceToPolygonEdge(holePt, polyWorld) >= minSafeDist
    ) {
      return {
        points: [],
        suggestedHole: {
          x: round2(holePt.x - offsetX),
          y: round2(holePt.y - offsetY),
        },
        restorePresetFrame: {
          type: baseType,
          cornerRadius: baseCornerRadius,
          width: baseWidth,
          height: baseHeight,
          shiftX: round2(-offsetX),
          shiftY: round2(-offsetY),
        },
      };
    }
  }

  let worldMinX = offsetX;
  let worldMinY = offsetY;
  let worldMaxX = offsetX + baseWidth;
  let worldMaxY = offsetY + baseHeight;

  if (project.hole.enabled) {
    worldMinX = Math.min(worldMinX, holePt.x - safeTabRadius - 1);
    worldMaxX = Math.max(worldMaxX, holePt.x + safeTabRadius + 1);
    worldMinY = Math.min(worldMinY, holePt.y - safeTabRadius - 1);
    worldMaxY = Math.max(worldMaxY, holePt.y + safeTabRadius + 1);
  }

  const worldCenterX = (worldMinX + worldMaxX) / 2;
  const worldCenterY = (worldMinY + worldMaxY) / 2;
  const spanW = Math.max(10, worldMaxX - worldMinX);
  const spanH = Math.max(10, worldMaxY - worldMinY);

  const marginMm = 5;
  const localW = spanW + marginMm * 2;
  const localH = spanH + marginMm * 2;
  const pxPerMm = Math.min(14, Math.max(7, 680 / Math.max(localW, localH)));

  const bmpW = Math.max(64, Math.round(localW * pxPerMm));
  const bmpH = Math.max(64, Math.round(localH * pxPerMm));
  const originXmm = localW / 2;
  const originYmm = localH / 2;

  const canvas = document.createElement('canvas');
  canvas.width = bmpW;
  canvas.height = bmpH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('無法建立外框運算畫布');
  }

  ctx.clearRect(0, 0, bmpW, bmpH);
  ctx.save();
  ctx.scale(pxPerMm, pxPerMm);
  ctx.translate(originXmm - worldCenterX + offsetX, originYmm - worldCenterY + offsetY);
  ctx.fillStyle = '#000000';
  ctx.fill(new Path2D(basePathData));
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, bmpW, bmpH).data;
  const mask = new Uint8Array(bmpW * bmpH);
  for (let i = 0; i < bmpW * bmpH; i++) {
    if (imgData[i * 4 + 3] >= 28) mask[i] = 1;
  }

  let holeWorldMm: Pt2D | null = null;
  if (project.hole.enabled) {
    holeWorldMm = holePt;
    const hxPx = (originXmm + (holePt.x - worldCenterX)) * pxPerMm;
    const hyPx = (originYmm + (holePt.y - worldCenterY)) * pxPerMm;

    let bestDistSq = Infinity;
    let stemTargetX = bmpW / 2;
    let stemTargetY = bmpH / 2;
    const step = Math.max(1, Math.floor(Math.max(bmpW, bmpH) / 160));
    for (let y = 1; y < bmpH - 1; y += step) {
      for (let x = 1; x < bmpW - 1; x += step) {
        if (mask[y * bmpW + x] === 1) {
          const dSq = (x - hxPx) ** 2 + (y - hyPx) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            stemTargetX = x;
            stemTargetY = y;
          }
        }
      }
    }

    const dx = stemTargetX - hxPx;
    const dy = stemTargetY - hyPx;
    const dLen = Math.hypot(dx, dy) || 1;
    stemTargetX += (dx / dLen) * Math.min(2.5 * pxPerMm, 20);
    stemTargetY += (dy / dLen) * Math.min(2.5 * pxPerMm, 20);

    const tabRadiusPx = safeTabRadius * pxPerMm;
    stampCapsule(mask, bmpW, bmpH, hxPx, hyPx, hxPx, hyPx, tabRadiusPx);
    stampCapsule(
      mask,
      bmpW,
      bmpH,
      hxPx,
      hyPx,
      stemTargetX,
      stemTargetY,
      tabRadiusPx * 0.78
    );
  }

  const closedMask = fillInteriorHoles(mask, bmpW, bmpH);
  const contourPx = traceMaskOuterContour(closedMask, bmpW, bmpH);
  if (contourPx.length < 6) {
    throw new Error('無法取得有效外框輪廓');
  }

  const toWorldMm = (p: Pt2D): Pt2D => ({
    x: p.x / pxPerMm - originXmm + worldCenterX,
    y: p.y / pxPerMm - originYmm + worldCenterY,
  });

  const rawPolyMm = denoisePixelStairs(contourPx.map(toWorldMm), 2);
  let eps = 0.12;
  let simplified = rdpSimplify([...rawPolyMm, rawPolyMm[0]], eps);
  if (simplified.length > 4) simplified.pop();

  while (simplified.length > 64 && eps < 0.45) {
    eps += 0.05;
    simplified = rdpSimplify([...rawPolyMm, rawPolyMm[0]], eps);
    if (simplified.length > 4) simplified.pop();
  }

  const refined = refineContourAndHoleArc(simplified, holeWorldMm, safeTabRadius);
  const bezierPoints = fitContourWithCircularHoleArc(
    refined,
    holeWorldMm,
    safeTabRadius,
    true
  );

  // Measure actual bounds so preset frames anchored at [0..width] aren't needlessly expanded
  const ptsToMeasure = sampleFramePolygon(
    buildBezierFramePath(bezierPoints, project.width, project.height),
    160
  );
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of ptsToMeasure) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const fitsCurrentCanvas =
    minX >= -0.35 &&
    minY >= -0.35 &&
    maxX <= project.width + 0.35 &&
    maxY <= project.height + 0.35;

  if (fitsCurrentCanvas) {
    const clampX = (x: number) => round2(Math.max(0, Math.min(project.width, x)));
    const clampY = (y: number) => round2(Math.max(0, Math.min(project.height, y)));
    return {
      points: bezierPoints.map((pt) => ({
        x: clampX(pt.x),
        y: clampY(pt.y),
        handleIn: pt.handleIn ?? null,
        handleOut: pt.handleOut ?? null,
      })),
      suggestedHole: holeWorldMm,
    };
  }

  const pad = 0.5;
  const shiftX = minX < 0 ? round2(-minX + pad) : 0;
  const shiftY = minY < 0 ? round2(-minY + pad) : 0;
  const nextWidth = Math.min(
    MAX_DIMENSION_MM,
    Math.max(MIN_DIMENSION_MM, project.width + shiftX, Math.ceil(maxX + shiftX + pad))
  );
  const nextHeight = Math.min(
    MAX_DIMENSION_MM,
    Math.max(MIN_DIMENSION_MM, project.height + shiftY, Math.ceil(maxY + shiftY + pad))
  );

  const clampX = (x: number) => round2(Math.max(0, Math.min(nextWidth, x)));
  const clampY = (y: number) => round2(Math.max(0, Math.min(nextHeight, y)));

  return {
    points: bezierPoints.map((pt) => ({
      x: clampX(pt.x + shiftX),
      y: clampY(pt.y + shiftY),
      handleIn: pt.handleIn ?? null,
      handleOut: pt.handleOut ?? null,
    })),
    suggestedHole: holeWorldMm
      ? { x: round2(holeWorldMm.x + shiftX), y: round2(holeWorldMm.y + shiftY) }
      : null,
    adjustedCanvas: {
      width: nextWidth,
      height: nextHeight,
      shiftX,
      shiftY,
    },
  };
}
