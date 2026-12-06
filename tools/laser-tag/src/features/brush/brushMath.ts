import type { BezierPoint, CustomSymbolAsset } from '../../types/design';
import { buildOpenBezierPath } from '../bezier/bezierMath';

export interface BrushPoint {
  x: number;
  y: number;
}

export interface BrushStroke {
  points: BrushPoint[];
  strokeWidthMm: number;
}

export type PatternStrokeItem =
  | {
      id: string;
      kind: 'freehand';
      points: BrushPoint[];
      strokeWidthMm: number;
      filled?: boolean;
    }
  | {
      id: string;
      kind: 'bezier';
      points: BezierPoint[];
      closed: boolean;
      filled: boolean;
      strokeWidthMm: number;
    };

const fmt = (n: number) => Number(n.toFixed(2));

export function nextStrokeId(prefix = 'stroke'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Converts a sampled freehand polyline into a smooth SVG path using quadratic midpoint smoothing.
 */
export function buildSmoothBrushPath(points: BrushPoint[], closed = false): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${fmt(p.x)} ${fmt(p.y)} L ${fmt(p.x + 0.05)} ${fmt(p.y)}`;
  }
  if (points.length === 2) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[1].x)} ${fmt(points[1].y)}${
      closed ? ' Z' : ''
    }`;
  }

  if (closed) {
    const n = points.length;
    const firstMidX = (points[n - 1].x + points[0].x) / 2;
    const firstMidY = (points[n - 1].y + points[0].y) / 2;
    const parts: string[] = [`M ${fmt(firstMidX)} ${fmt(firstMidY)}`];
    for (let i = 0; i < n; i++) {
      const curr = points[i];
      const next = points[(i + 1) % n];
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      parts.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(midX)} ${fmt(midY)}`);
    }
    parts.push('Z');
    return parts.join(' ');
  }

  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    parts.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(midX)} ${fmt(midY)}`);
  }
  const last = points[points.length - 1];
  parts.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return parts.join(' ');
}

export function buildClosedPatternBezierPath(points: BezierPoint[]): string {
  if (points.length === 0) return '';
  if (points.length < 3) return buildOpenBezierPath(points);

  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    if (!curr.handleOut && !next.handleIn) {
      parts.push(`L ${fmt(next.x)} ${fmt(next.y)}`);
    } else {
      const cp1x = curr.x + (curr.handleOut?.dx ?? 0);
      const cp1y = curr.y + (curr.handleOut?.dy ?? 0);
      const cp2x = next.x + (next.handleIn?.dx ?? 0);
      const cp2y = next.y + (next.handleIn?.dy ?? 0);
      parts.push(
        `C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(next.x)} ${fmt(next.y)}`
      );
    }
  }
  parts.push('Z');
  return parts.join(' ');
}

export function buildPatternBezierPath(points: BezierPoint[], closed: boolean): string {
  return closed ? buildClosedPatternBezierPath(points) : buildOpenBezierPath(points);
}

/**
 * Samples a Bezier stroke into dense 2D points (in mm) for bounding-box, hit-testing & eraser geometry.
 */
export function samplePatternBezierPoints(points: BezierPoint[], closed: boolean): BrushPoint[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ x: points[0].x, y: points[0].y }];

  const segCount = closed ? points.length : points.length - 1;
  const out: BrushPoint[] = [{ x: points[0].x, y: points[0].y }];

  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % points.length];
    const c1x = p0.x + (p0.handleOut?.dx ?? 0);
    const c1y = p0.y + (p0.handleOut?.dy ?? 0);
    const c2x = p1.x + (p1.handleIn?.dx ?? 0);
    const c2y = p1.y + (p1.handleIn?.dy ?? 0);

    const estLen =
      Math.hypot(c1x - p0.x, c1y - p0.y) +
      Math.hypot(c2x - c1x, c2y - c1y) +
      Math.hypot(p1.x - c2x, p1.y - c2y);
    const steps = Math.max(8, Math.min(80, Math.ceil(estLen / 0.25)));

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      const x =
        mt * mt * mt * p0.x +
        3 * mt * mt * t * c1x +
        3 * mt * t * t * c2x +
        t * t * t * p1.x;
      const y =
        mt * mt * mt * p0.y +
        3 * mt * mt * t * c1y +
        3 * mt * t * t * c2y +
        t * t * t * p1.y;
      out.push({ x: fmt(x), y: fmt(y) });
    }
  }

  return out;
}

function resamplePolyline(points: BrushPoint[], maxStepMm = 0.25): BrushPoint[] {
  if (points.length <= 1) return points;
  const out: BrushPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist <= maxStepMm) {
      out.push(b);
    } else {
      const segs = Math.ceil(dist / maxStepMm);
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        out.push({
          x: fmt(a.x + (b.x - a.x) * t),
          y: fmt(a.y + (b.y - a.y) * t),
        });
      }
    }
  }
  return out;
}

function isPointInPolygon(pt: BrushPoint, poly: BrushPoint[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(pt: BrushPoint, a: BrushPoint, b: BrushPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  const px = a.x + t * dx;
  const py = a.y + t * dy;
  return Math.hypot(pt.x - px, pt.y - py);
}

function minDistToPolyline(pt: BrushPoint, poly: BrushPoint[], closed = false): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return Math.hypot(pt.x - poly[0].x, pt.y - poly[0].y);
  let best = Infinity;
  const count = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < count; i++) {
    const d = distToSegment(pt, poly[i], poly[(i + 1) % poly.length]);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Finds the topmost Bezier curve item near `pt` for selecting in Curve Edit mode.
 */
export function findPatternBezierHit(
  items: PatternStrokeItem[],
  pt: BrushPoint,
  maxDistMm = 2.4
): string | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind !== 'bezier') continue;
    const sampled = samplePatternBezierPoints(item.points, item.closed);
    if (
      minDistToPolyline(pt, sampled, item.closed) <=
      Math.max(maxDistMm, item.strokeWidthMm * 0.7 + 1.2)
    ) {
      return item.id;
    }
    if (item.closed && isPointInPolygon(pt, sampled)) {
      return item.id;
    }
  }
  return null;
}

/**
 * Erases portions of freehand or Bezier strokes inside the circular eraser footprint,
 * splitting untouched segments into crisp surviving vector strokes.
 */
export function erasePatternStrokes(
  items: PatternStrokeItem[],
  center: BrushPoint,
  eraserRadiusMm: number
): PatternStrokeItem[] {
  const result: PatternStrokeItem[] = [];

  for (const item of items) {
    const basePts =
      item.kind === 'freehand'
        ? item.points
        : samplePatternBezierPoints(item.points, item.closed);

    if (basePts.length === 0) continue;

    // Fast AABB rejection
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of basePts) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }

    const effectiveR = eraserRadiusMm + item.strokeWidthMm * 0.35;
    if (
      center.x + effectiveR < minX ||
      center.x - effectiveR > maxX ||
      center.y + effectiveR < minY ||
      center.y - effectiveR > maxY
    ) {
      result.push(item);
      continue;
    }

    const isFilled =
      (item.kind === 'bezier' && item.closed && item.filled) ||
      (item.kind === 'freehand' && Boolean(item.filled) && item.points.length >= 3);

    const densePts = resamplePolyline(basePts, 0.25);

    let hitBoundary = false;
    for (const pt of densePts) {
      if (Math.hypot(pt.x - center.x, pt.y - center.y) <= effectiveR) {
        hitBoundary = true;
        break;
      }
    }

    if (isFilled) {
      const hitInside = isPointInPolygon(center, densePts);
      if (!hitBoundary && !hitInside) {
        result.push(item);
        continue;
      }
      if (item.id.startsWith('fill-')) {
        // Flood-fill generated region: erase cleanly when touched
        continue;
      }
      if (!hitBoundary && hitInside) {
        // User clicked inside a filled stroke shape -> remove its fill while keeping outline
        result.push({ ...item, filled: false });
        continue;
      }
    } else if (!hitBoundary) {
      result.push(item);
      continue;
    }

    if (densePts.length === 1) {
      continue;
    }

    // Split into contiguous outside runs
    const runs: BrushPoint[][] = [];
    let current: BrushPoint[] = [];

    for (const pt of densePts) {
      const inside = Math.hypot(pt.x - center.x, pt.y - center.y) <= effectiveR;
      if (inside) {
        if (current.length >= 2) {
          runs.push(current);
        }
        current = [];
      } else {
        current.push(pt);
      }
    }
    if (current.length >= 2) {
      runs.push(current);
    }

    for (const run of runs) {
      result.push({
        id: nextStrokeId('erased'),
        kind: 'freehand',
        points: run,
        strokeWidthMm: item.strokeWidthMm,
      });
    }
  }

  return result;
}

function rdpSimplify(points: BrushPoint[], epsilon: number): BrushPoint[] {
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

function traceMaskOuterContour(
  mask: Uint8Array,
  w: number,
  h: number
): { x: number; y: number }[] {
  // Find top-most, left-most filled pixel
  let startX = -1;
  let startY = -1;
  outer: for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] === 1) {
        startX = x;
        startY = y;
        break outer;
      }
    }
  }
  if (startX === -1) return [];

  // 8-neighborhood clockwise starting from West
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

  const boundary: { x: number; y: number }[] = [{ x: startX, y: startY }];
  let cx = startX;
  let cy = startY;
  let enterDir = 0; // came from empty west pixel
  const maxSteps = w * h * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let i = 0; i < 8; i++) {
      const dir = (enterDir + i) % 8;
      const nx = cx + dirs[dir][0];
      const ny = cy + dirs[dir][1];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx] === 1) {
        if (nx === startX && ny === startY && boundary.length > 2) {
          return boundary;
        }
        boundary.push({ x: nx, y: ny });
        cx = nx;
        cy = ny;
        enterDir = (dir + 5) % 8; // backtrack direction + 1
        found = true;
        break;
      }
    }
    if (!found) break;
  }

  return boundary;
}

function floodFillEnclosedRegion(
  items: PatternStrokeItem[],
  pt: BrushPoint,
  canvasWidthMm: number,
  canvasHeightMm: number
): BrushPoint[] | null {
  if (typeof document === 'undefined' || items.length === 0) return null;

  const maxDim = 560;
  const scale = Math.max(4, Math.min(8, maxDim / Math.max(canvasWidthMm, canvasHeightMm, 1)));
  const w = Math.max(20, Math.round(canvasWidthMm * scale));
  const h = Math.max(20, Math.round(canvasHeightMm * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const item of items) {
    if (item.kind === 'freehand') {
      const isFilled = Boolean(item.filled) && item.points.length >= 3;
      const d = buildSmoothBrushPath(item.points, isFilled);
      if (!d) continue;
      const path = new Path2D(d);
      if (isFilled) {
        ctx.fill(path);
      } else {
        ctx.lineWidth = Math.max(0.45, item.strokeWidthMm);
        ctx.stroke(path);
      }
    } else {
      const d = buildPatternBezierPath(item.points, item.closed);
      if (!d) continue;
      const path = new Path2D(d);
      if (item.closed && item.filled) {
        ctx.fill(path);
      } else {
        ctx.lineWidth = Math.max(0.45, item.strokeWidthMm);
        ctx.stroke(path);
      }
    }
  }

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const isWall = (x: number, y: number) => imgData[(y * w + x) * 4 + 3] >= 64;

  let sx = Math.min(w - 1, Math.max(0, Math.round(pt.x * scale)));
  let sy = Math.min(h - 1, Math.max(0, Math.round(pt.y * scale)));

  // If user clicked slightly on a thin stroke, nudge into nearby empty pixel
  if (isWall(sx, sy)) {
    let nudged = false;
    for (let r = 1; r <= 3 && !nudged; r++) {
      for (let dy = -r; dy <= r && !nudged; dy++) {
        for (let dx = -r; dx <= r && !nudged; dx++) {
          const nx = sx + dx;
          const ny = sy + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && !isWall(nx, ny)) {
            sx = nx;
            sy = ny;
            nudged = true;
          }
        }
      }
    }
    if (!nudged) return null;
  }

  const mask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const startIdx = sy * w + sx;
  mask[startIdx] = 1;
  queue[tail++] = startIdx;

  let touchedBorder = false;
  let count = 0;

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    count++;

    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
      touchedBorder = true;
      break;
    }

    const neighbors = [idx - 1, idx + 1, idx - w, idx + w];
    for (const nIdx of neighbors) {
      if (mask[nIdx] === 0) {
        const nx = nIdx % w;
        const ny = (nIdx - nx) / w;
        if (!isWall(nx, ny)) {
          mask[nIdx] = 1;
          queue[tail++] = nIdx;
        }
      }
    }
  }

  if (touchedBorder || count < 6) {
    return null;
  }

  const contourPx = traceMaskOuterContour(mask, w, h);
  if (contourPx.length < 3) return null;

  // Convert back to mm with subtle expansion toward stroke centerline so fill meets stroke cleanly
  let sumX = 0;
  let sumY = 0;
  const rawMm = contourPx.map((p) => {
    const x = (p.x + 0.5) / scale;
    const y = (p.y + 0.5) / scale;
    sumX += x;
    sumY += y;
    return { x, y };
  });
  const cx = sumX / rawMm.length;
  const cy = sumY / rawMm.length;
  const expandMm = 0.16;
  const expanded = rawMm.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    return {
      x: fmt(p.x + (dx / dist) * expandMm),
      y: fmt(p.y + (dy / dist) * expandMm),
    };
  });

  const simplified = rdpSimplify([...expanded, expanded[0]], 0.16);
  if (simplified.length > 3) {
    simplified.pop();
  }
  return simplified.length >= 3 ? simplified : expanded;
}

/**
 * Paint Bucket fill tool:
 * 1) Toggles fill on existing closed shapes or stroke loops when unobstructed.
 * 2) Removes generated flood-fill polygons if clicked again.
 * 3) Falls back to bounded vector flood-fill for multi-stroke enclosed regions.
 */
export function paintBucketFillPattern(
  items: PatternStrokeItem[],
  pt: BrushPoint,
  canvasWidthMm: number,
  canvasHeightMm: number
): { items: PatternStrokeItem[]; changed: boolean; message?: string } {
  if (items.length === 0) {
    return { items, changed: false, message: '畫布尚無圖形，請先繪製封閉線條再使用油漆桶' };
  }

  // 1. Check if clicking inside an already-filled shape (topmost first) to unfill/remove it
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const isFilled =
      (item.kind === 'bezier' && item.closed && item.filled) ||
      (item.kind === 'freehand' && Boolean(item.filled) && item.points.length >= 3);
    if (!isFilled) continue;

    const poly =
      item.kind === 'freehand'
        ? item.points
        : samplePatternBezierPoints(item.points, true);
    if (isPointInPolygon(pt, poly)) {
      if (item.id.startsWith('fill-')) {
        return {
          items: items.filter((s) => s.id !== item.id),
          changed: true,
        };
      }
      return {
        items: items.map((s) => (s.id === item.id ? { ...s, filled: false } : s)),
        changed: true,
      };
    }
  }

  // 2. Check if clicking on/inside a single unobstructed closed or nearly-closed shape
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const sampled =
      item.kind === 'freehand'
        ? item.points
        : samplePatternBezierPoints(item.points, item.closed);
    if (sampled.length < 3) continue;

    const endGap = Math.hypot(
      sampled[0].x - sampled[sampled.length - 1].x,
      sampled[0].y - sampled[sampled.length - 1].y
    );
    const isClosedEnough =
      (item.kind === 'bezier' && item.closed) || endGap <= 5.0;

    const hitInside = isClosedEnough && isPointInPolygon(pt, sampled);
    const hitStroke =
      minDistToPolyline(pt, sampled, item.kind === 'bezier' ? item.closed : false) <=
      Math.max(1.8, item.strokeWidthMm * 0.8 + 1.0);

    if (hitInside || hitStroke) {
      // Ensure no *other* stroke passes inside this polygon (if split, let flood-fill handle exact sub-region)
      const splitByAnotherStroke =
        hitInside &&
        items.some((other) => {
          if (other.id === item.id || other.id.startsWith('fill-')) return false;
          const otherPts =
            other.kind === 'freehand'
              ? other.points
              : samplePatternBezierPoints(other.points, other.closed);
          return otherPts.some((op) => isPointInPolygon(op, sampled));
        });

      if (!splitByAnotherStroke) {
        if (item.kind === 'bezier') {
          return {
            items: items.map((s) =>
              s.id === item.id && s.kind === 'bezier'
                ? { ...s, closed: true, filled: true }
                : s
            ),
            changed: true,
          };
        }
        return {
          items: items.map((s) =>
            s.id === item.id && s.kind === 'freehand' ? { ...s, filled: true } : s
          ),
          changed: true,
        };
      }
    }
  }

  // 3. Multi-stroke or split bounded flood-fill -> simplified vector polygon
  const filledPoly = floodFillEnclosedRegion(items, pt, canvasWidthMm, canvasHeightMm);
  if (filledPoly) {
    const fillItem: PatternStrokeItem = {
      id: nextStrokeId('fill'),
      kind: 'freehand',
      points: filledPoly,
      strokeWidthMm: 0.6,
      filled: true,
    };
    return {
      items: [...items, fillItem],
      changed: true,
    };
  }

  return {
    items,
    changed: false,
    message: '點擊位置未完全封閉，無法進行油漆桶填滿',
  };
}

export interface CompiledBrushDrawing {
  asset: CustomSymbolAsset;
  centerX: number;
  centerY: number;
  widthMm: number;
  heightMm: number;
}

/**
 * Compiles freehand & Bezier pattern strokes (in mm) into a reusable vector CustomSymbolAsset
 * while preserving the exact drawn position and physical mm dimensions.
 */
export function compilePatternDrawingToAsset(
  items: PatternStrokeItem[],
  name = '手繪圖案'
): CompiledBrushDrawing | null {
  const validItems = items.filter((item) =>
    item.kind === 'freehand' ? item.points.length > 0 : item.points.length >= 2
  );
  if (validItems.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxStroke = 0.6;

  for (const item of validItems) {
    if (item.strokeWidthMm > maxStroke) maxStroke = item.strokeWidthMm;
    const pts =
      item.kind === 'freehand'
        ? item.points
        : samplePatternBezierPoints(item.points, item.closed);
    for (const pt of pts) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!Number.isFinite(minX)) return null;

  const pad = Math.max(0.5, maxStroke * 0.6);
  const vx = fmt(minX - pad);
  const vy = fmt(minY - pad);
  const vw = fmt(Math.max(2.5, maxX - minX + pad * 2));
  const vh = fmt(Math.max(2.5, maxY - minY + pad * 2));

  const innerSvg = validItems
    .map((item) => {
      if (item.kind === 'freehand') {
        const isFilled = Boolean(item.filled) && item.points.length >= 3;
        const d = buildSmoothBrushPath(item.points, isFilled);
        if (isFilled) {
          return `<path d="${d}" fill="currentColor" stroke="none" />`;
        }
        return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${fmt(
          item.strokeWidthMm
        )}" stroke-linecap="round" stroke-linejoin="round" />`;
      }
      const d = buildPatternBezierPath(item.points, item.closed);
      if (item.closed && item.filled) {
        return `<path d="${d}" fill="currentColor" stroke="none" />`;
      }
      return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${fmt(
        item.strokeWidthMm
      )}" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('\n');

  const id = `brush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const asset: CustomSymbolAsset = {
    id,
    name,
    viewBox: [vx, vy, vw, vh],
    innerSvg,
    defaultWidthMm: vw,
    defaultHeightMm: vh,
    createdAt: Date.now(),
  };

  return {
    asset,
    centerX: fmt(vx + vw / 2),
    centerY: fmt(vy + vh / 2),
    widthMm: vw,
    heightMm: vh,
  };
}

export function compileBrushStrokesToAsset(
  strokes: BrushStroke[],
  name = '手繪圖案'
): CompiledBrushDrawing | null {
  return compilePatternDrawingToAsset(
    strokes.map((s) => ({
      id: nextStrokeId('brush'),
      kind: 'freehand',
      points: s.points,
      strokeWidthMm: s.strokeWidthMm,
    })),
    name
  );
}
