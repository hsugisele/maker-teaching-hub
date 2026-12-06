import type { BezierPoint } from '../../types/design';

const fmt = (n: number) => Number(n.toFixed(4));
const round2 = (n: number) => Number(n.toFixed(2));

export function buildOpenBezierPath(points: BezierPoint[]): string {
  if (points.length === 0) return '';
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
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
  return parts.join(' ');
}

export function buildSegmentPreviewPath(
  from: BezierPoint,
  to: { x: number; y: number }
): string {
  if (!from.handleOut) {
    return `M ${fmt(from.x)} ${fmt(from.y)} L ${fmt(to.x)} ${fmt(to.y)}`;
  }
  const cp1x = from.x + from.handleOut.dx;
  const cp1y = from.y + from.handleOut.dy;
  return `M ${fmt(from.x)} ${fmt(from.y)} C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(to.x)} ${fmt(to.y)}, ${fmt(to.x)} ${fmt(to.y)}`;
}

export function getBezierSegmentMidpoint(
  p0: BezierPoint,
  p1: BezierPoint
): { x: number; y: number } {
  const c1x = p0.x + (p0.handleOut?.dx ?? 0);
  const c1y = p0.y + (p0.handleOut?.dy ?? 0);
  const c2x = p1.x + (p1.handleIn?.dx ?? 0);
  const c2y = p1.y + (p1.handleIn?.dy ?? 0);

  // De Casteljau at t = 0.5
  const x = (p0.x + 3 * c1x + 3 * c2x + p1.x) / 8;
  const y = (p0.y + 3 * c1y + 3 * c2y + p1.y) / 8;
  return { x: round2(x), y: round2(y) };
}

export function insertBezierNodeAtSegment(
  points: BezierPoint[],
  segIndex: number
): BezierPoint[] {
  const n = points.length;
  if (n < 2) return points;
  const nextIdx = (segIndex + 1) % n;
  const p0 = points[segIndex];
  const p1 = points[nextIdx];

  const isStraight = !p0.handleOut && !p1.handleIn;
  if (isStraight) {
    const mid: BezierPoint = {
      x: round2((p0.x + p1.x) / 2),
      y: round2((p0.y + p1.y) / 2),
      handleIn: null,
      handleOut: null,
    };
    const copy = [...points];
    copy.splice(segIndex + 1, 0, mid);
    return copy;
  }

  const c1x = p0.x + (p0.handleOut?.dx ?? 0);
  const c1y = p0.y + (p0.handleOut?.dy ?? 0);
  const c2x = p1.x + (p1.handleIn?.dx ?? 0);
  const c2y = p1.y + (p1.handleIn?.dy ?? 0);

  const m01x = (p0.x + c1x) / 2;
  const m01y = (p0.y + c1y) / 2;
  const m12x = (c1x + c2x) / 2;
  const m12y = (c1y + c2y) / 2;
  const m23x = (c2x + p1.x) / 2;
  const m23y = (c2y + p1.y) / 2;

  const m012x = (m01x + m12x) / 2;
  const m012y = (m01y + m12y) / 2;
  const m123x = (m12x + m23x) / 2;
  const m123y = (m12y + m23y) / 2;

  const midX = (m012x + m123x) / 2;
  const midY = (m012y + m123y) / 2;

  const updatedP0: BezierPoint = {
    ...p0,
    handleOut: { dx: round2(m01x - p0.x), dy: round2(m01y - p0.y) },
  };
  const updatedP1: BezierPoint = {
    ...p1,
    handleIn: { dx: round2(m23x - p1.x), dy: round2(m23y - p1.y) },
  };
  const midNode: BezierPoint = {
    x: round2(midX),
    y: round2(midY),
    handleIn: { dx: round2(m012x - midX), dy: round2(m012y - midY) },
    handleOut: { dx: round2(m123x - midX), dy: round2(m123y - midY) },
  };

  const copy = points.map((pt, idx) => {
    if (idx === segIndex) return updatedP0;
    if (idx === nextIdx) return updatedP1;
    return pt;
  });
  copy.splice(segIndex + 1, 0, midNode);
  return copy;
}

export function toggleBezierNodeSmooth(
  points: BezierPoint[],
  idx: number,
  closed = true
): BezierPoint[] {
  const n = points.length;
  if (idx < 0 || idx >= n || n < 2) return points;
  const curr = points[idx];
  const hasHandles = Boolean(curr.handleIn || curr.handleOut);

  if (hasHandles) {
    return points.map((pt, i) =>
      i === idx ? { ...pt, handleIn: null, handleOut: null } : pt
    );
  }

  let vx: number;
  let vy: number;
  let dPrev: number;
  let dNext: number;

  if (!closed && idx === 0) {
    const next = points[1];
    vx = next.x - curr.x;
    vy = next.y - curr.y;
    dNext = Math.hypot(vx, vy);
    dPrev = dNext;
  } else if (!closed && idx === n - 1) {
    const prev = points[n - 2];
    vx = curr.x - prev.x;
    vy = curr.y - prev.y;
    dPrev = Math.hypot(vx, vy);
    dNext = dPrev;
  } else {
    const prev = points[(idx - 1 + n) % n];
    const next = points[(idx + 1) % n];
    vx = next.x - prev.x;
    vy = next.y - prev.y;
    dPrev = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    dNext = Math.hypot(next.x - curr.x, next.y - curr.y);
  }

  const len = Math.hypot(vx, vy) || 1;
  const ux = vx / len;
  const uy = vy / len;

  const inLen = Math.max(1.5, Math.min(10, dPrev * 0.28));
  const outLen = Math.max(1.5, Math.min(10, dNext * 0.28));

  return points.map((pt, i) =>
    i === idx
      ? {
          ...pt,
          handleIn:
            !closed && idx === 0
              ? null
              : { dx: round2(-ux * inLen), dy: round2(-uy * inLen) },
          handleOut:
            !closed && idx === n - 1
              ? null
              : { dx: round2(ux * outLen), dy: round2(uy * outLen) },
        }
      : pt
  );
}

export function scaleBezierPoints(
  points: BezierPoint[] | undefined,
  sx: number,
  sy: number
): BezierPoint[] | undefined {
  if (!points) return undefined;
  return points.map((pt) => ({
    x: round2(pt.x * sx),
    y: round2(pt.y * sy),
    handleIn: pt.handleIn
      ? { dx: round2(pt.handleIn.dx * sx), dy: round2(pt.handleIn.dy * sy) }
      : null,
    handleOut: pt.handleOut
      ? { dx: round2(pt.handleOut.dx * sx), dy: round2(pt.handleOut.dy * sy) }
      : null,
  }));
}
