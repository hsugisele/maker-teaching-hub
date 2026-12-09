export type AffineMatrix = [number, number, number, number, number, number];

export const IDENTITY_MATRIX: AffineMatrix = [1, 0, 0, 1, 0, 0];

export function multiplyMatrices(m1: AffineMatrix, m2: AffineMatrix): AffineMatrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

export function translateMatrix(tx: number, ty: number): AffineMatrix {
  return [1, 0, 0, 1, tx, ty];
}

export function scaleMatrix(sx: number, sy: number): AffineMatrix {
  return [sx, 0, 0, sy, 0, 0];
}

export function rotateMatrix(deg: number, cx = 0, cy = 0): AffineMatrix {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot: AffineMatrix = [cos, sin, -sin, cos, 0, 0];
  if (cx === 0 && cy === 0) return rot;
  return multiplyMatrices(translateMatrix(cx, cy), multiplyMatrices(rot, translateMatrix(-cx, -cy)));
}

export function parseTransformAttr(attr: string | null | undefined): AffineMatrix {
  if (!attr || !attr.trim()) return IDENTITY_MATRIX;
  let current = IDENTITY_MATRIX;
  const fnRegex = /([a-zA-Z]+)\s*\(([^)]*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = fnRegex.exec(attr)) !== null) {
    const fn = match[1].toLowerCase();
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
      .filter(Number.isFinite);
    let next: AffineMatrix | null = null;
    if (fn === 'translate' && nums.length >= 1) {
      next = translateMatrix(nums[0], nums[1] ?? 0);
    } else if (fn === 'scale' && nums.length >= 1) {
      next = scaleMatrix(nums[0], nums[1] ?? nums[0]);
    } else if (fn === 'rotate' && nums.length >= 1) {
      next = rotateMatrix(nums[0], nums[1] ?? 0, nums[2] ?? 0);
    } else if (fn === 'matrix' && nums.length >= 6) {
      next = [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]];
    } else if (fn === 'skewx' && nums.length >= 1) {
      next = [1, 0, Math.tan((nums[0] * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewy' && nums.length >= 1) {
      next = [1, Math.tan((nums[0] * Math.PI) / 180), 0, 1, 0, 0];
    }
    if (next) {
      current = multiplyMatrices(current, next);
    }
  }
  return current;
}

export function getMatrixAvgScale(m: AffineMatrix): number {
  const sx = Math.hypot(m[0], m[1]);
  const sy = Math.hypot(m[2], m[3]);
  return Math.sqrt((sx * sx + sy * sy) / 2);
}

function fmtCoord(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) < 1e-6) return '0';
  const rounded = Number(n.toFixed(4));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function applyMatrix(m: AffineMatrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

interface PathToken {
  type: 'cmd' | 'num';
  value: string;
}

function tokenizePathData(d: string): PathToken[] {
  const tokens: PathToken[] = [];
  const len = d.length;
  let i = 0;

  while (i < len) {
    const ch = d[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ',') {
      i++;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      tokens.push({ type: 'cmd', value: ch });
      i++;
      continue;
    }
    const numMatch = d.slice(i).match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
    if (numMatch) {
      tokens.push({ type: 'num', value: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    i++;
  }
  return tokens;
}

function arcToCubicSegments(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number
): [number, number, number, number, number, number][] {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-7) {
    return [];
  }
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-7 || ry < 1e-7) {
    return [[x1, y1, x2, y2, x2, y2]];
  }

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const factor = (largeArc === sweep ? -1 : 1) * Math.sqrt(num / Math.max(den, 1e-18));

  const cxp = (factor * rx * y1p) / ry;
  const cyp = (factor * -ry * x1p) / rx;
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vecAngle(1, 0, ux, uy);
  let dTheta = vecAngle(ux, uy, vx, vy);
  if (sweep === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep === 1 && dTheta < 0) dTheta += 2 * Math.PI;

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta / 4);

  const mapUnit = (px: number, py: number): [number, number] => [
    cx + cosPhi * rx * px - sinPhi * ry * py,
    cy + sinPhi * rx * px + cosPhi * ry * py,
  ];

  const out: [number, number, number, number, number, number][] = [];
  for (let i = 0; i < segs; i++) {
    const t1 = theta1 + i * delta;
    const t2 = t1 + delta;
    const cos1 = Math.cos(t1);
    const sin1 = Math.sin(t1);
    const cos2 = Math.cos(t2);
    const sin2 = Math.sin(t2);

    const [c1x, c1y] = mapUnit(cos1 - alpha * sin1, sin1 + alpha * cos1);
    const [c2x, c2y] = mapUnit(cos2 + alpha * sin2, sin2 - alpha * cos2);
    const [ex, ey] = i === segs - 1 ? [x2, y2] : mapUnit(cos2, sin2);
    out.push([c1x, c1y, c2x, c2y, ex, ey]);
  }
  return out;
}

/**
 * Converts any SVG path `d` string (including relative commands, H/V, Q/T, S, and A arcs)
 * into clean, space-separated absolute M/L/C/Z commands with an affine transform baked in.
 * Compatible with legacy Windows CAD/laser importers (e.g., AutoLaser.exe).
 */
export function normalizeAndTransformPath(
  d: string,
  matrix: AffineMatrix = IDENTITY_MATRIX
): string {
  const tokens = tokenizePathData(d);
  if (tokens.length === 0) return '';

  const out: string[] = [];
  let idx = 0;
  let curCmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCubicX: number | null = null;
  let lastCubicY: number | null = null;
  let lastQuadX: number | null = null;
  let lastQuadY: number | null = null;

  const hasNum = () => idx < tokens.length && tokens[idx].type === 'num';
  const readNum = () => {
    const tok = tokens[idx++];
    return tok ? Number(tok.value) : 0;
  };
  const readArcFlag = (): number => {
    if (!hasNum()) return 0;
    const tok = tokens[idx++];
    const val = tok.value;
    // Handle compact arc flags like "01" or "10" tokenized together
    if (/^[01]{2,}$/.test(val)) {
      const first = Number(val[0]);
      tokens.splice(idx, 0, { type: 'num', value: val.slice(1) });
      return first;
    }
    if (/^[01](?:\.\d+|\d+)$/.test(val)) {
      const first = Number(val[0]);
      tokens.splice(idx, 0, { type: 'num', value: val.slice(1) });
      return first;
    }
    return Number(val) ? 1 : 0;
  };

  const emitM = (x: number, y: number) => {
    const [tx, ty] = applyMatrix(matrix, x, y);
    out.push(`M ${fmtCoord(tx)} ${fmtCoord(ty)}`);
  };
  const emitL = (x: number, y: number) => {
    const [tx, ty] = applyMatrix(matrix, x, y);
    out.push(`L ${fmtCoord(tx)} ${fmtCoord(ty)}`);
  };
  const emitC = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => {
    const [tx1, ty1] = applyMatrix(matrix, x1, y1);
    const [tx2, ty2] = applyMatrix(matrix, x2, y2);
    const [tx, ty] = applyMatrix(matrix, x, y);
    out.push(
      `C ${fmtCoord(tx1)} ${fmtCoord(ty1)} ${fmtCoord(tx2)} ${fmtCoord(ty2)} ${fmtCoord(tx)} ${fmtCoord(ty)}`
    );
  };

  while (idx < tokens.length) {
    if (tokens[idx].type === 'cmd') {
      curCmd = tokens[idx++].value;
    } else if (!curCmd) {
      idx++;
      continue;
    }

    if (curCmd === 'Z' || curCmd === 'z') {
      out.push('Z');
      cx = sx;
      cy = sy;
      lastCubicX = null;
      lastCubicY = null;
      lastQuadX = null;
      lastQuadY = null;
      curCmd = '';
      continue;
    }

    if (!hasNum()) {
      curCmd = '';
      continue;
    }

    const isRel = curCmd === curCmd.toLowerCase();
    const upper = curCmd.toUpperCase();

    if (upper === 'M') {
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      cx = x;
      cy = y;
      sx = x;
      sy = y;
      emitM(x, y);
      lastCubicX = null;
      lastCubicY = null;
      lastQuadX = null;
      lastQuadY = null;
      curCmd = isRel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      cx = x;
      cy = y;
      emitL(x, y);
      lastCubicX = null;
      lastCubicY = null;
      lastQuadX = null;
      lastQuadY = null;
    } else if (upper === 'H') {
      const x = readNum() + (isRel ? cx : 0);
      cx = x;
      emitL(cx, cy);
      lastCubicX = null;
      lastCubicY = null;
      lastQuadX = null;
      lastQuadY = null;
    } else if (upper === 'V') {
      const y = readNum() + (isRel ? cy : 0);
      cy = y;
      emitL(cx, cy);
      lastCubicX = null;
      lastCubicY = null;
      lastQuadX = null;
      lastQuadY = null;
    } else if (upper === 'C') {
      const x1 = readNum() + (isRel ? cx : 0);
      const y1 = readNum() + (isRel ? cy : 0);
      const x2 = readNum() + (isRel ? cx : 0);
      const y2 = readNum() + (isRel ? cy : 0);
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      emitC(x1, y1, x2, y2, x, y);
      lastCubicX = x2;
      lastCubicY = y2;
      lastQuadX = null;
      lastQuadY = null;
      cx = x;
      cy = y;
    } else if (upper === 'S') {
      const x1: number = lastCubicX !== null ? 2 * cx - lastCubicX : cx;
      const y1: number = lastCubicY !== null ? 2 * cy - lastCubicY : cy;
      const x2 = readNum() + (isRel ? cx : 0);
      const y2 = readNum() + (isRel ? cy : 0);
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      emitC(x1, y1, x2, y2, x, y);
      lastCubicX = x2;
      lastCubicY = y2;
      lastQuadX = null;
      lastQuadY = null;
      cx = x;
      cy = y;
    } else if (upper === 'Q') {
      const qx = readNum() + (isRel ? cx : 0);
      const qy = readNum() + (isRel ? cy : 0);
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      emitC(c1x, c1y, c2x, c2y, x, y);
      lastQuadX = qx;
      lastQuadY = qy;
      lastCubicX = null;
      lastCubicY = null;
      cx = x;
      cy = y;
    } else if (upper === 'T') {
      const qx: number = lastQuadX !== null ? 2 * cx - lastQuadX : cx;
      const qy: number = lastQuadY !== null ? 2 * cy - lastQuadY : cy;
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      emitC(c1x, c1y, c2x, c2y, x, y);
      lastQuadX = qx;
      lastQuadY = qy;
      lastCubicX = null;
      lastCubicY = null;
      cx = x;
      cy = y;
    } else if (upper === 'A') {
      const rx = readNum();
      const ry = readNum();
      const phi = readNum();
      const largeArc = readArcFlag();
      const sweep = readArcFlag();
      const x = readNum() + (isRel ? cx : 0);
      const y = readNum() + (isRel ? cy : 0);
      const segs = arcToCubicSegments(cx, cy, rx, ry, phi, largeArc, sweep, x, y);
      for (const [c1x, c1y, c2x, c2y, ex, ey] of segs) {
        emitC(c1x, c1y, c2x, c2y, ex, ey);
      }
      lastCubicX = null;
      lastCubicY = null;
      lastQuadX = null;
      lastQuadY = null;
      cx = x;
      cy = y;
    } else {
      idx++;
    }
  }

  return out.join(' ');
}

const CIRCLE_KAPPA = 0.5522847498;

export function ellipseToPathData(cx: number, cy: number, rx: number, ry: number): string {
  const kx = rx * CIRCLE_KAPPA;
  const ky = ry * CIRCLE_KAPPA;
  return [
    `M ${fmtCoord(cx)} ${fmtCoord(cy - ry)}`,
    `C ${fmtCoord(cx + kx)} ${fmtCoord(cy - ry)} ${fmtCoord(cx + rx)} ${fmtCoord(cy - ky)} ${fmtCoord(cx + rx)} ${fmtCoord(cy)}`,
    `C ${fmtCoord(cx + rx)} ${fmtCoord(cy + ky)} ${fmtCoord(cx + kx)} ${fmtCoord(cy + ry)} ${fmtCoord(cx)} ${fmtCoord(cy + ry)}`,
    `C ${fmtCoord(cx - kx)} ${fmtCoord(cy + ry)} ${fmtCoord(cx - rx)} ${fmtCoord(cy + ky)} ${fmtCoord(cx - rx)} ${fmtCoord(cy)}`,
    `C ${fmtCoord(cx - rx)} ${fmtCoord(cy - ky)} ${fmtCoord(cx - kx)} ${fmtCoord(cy - ry)} ${fmtCoord(cx)} ${fmtCoord(cy - ry)}`,
    'Z',
  ].join(' ');
}

export function rectToPathData(
  x: number,
  y: number,
  w: number,
  h: number,
  rxIn = 0,
  ryIn = 0
): string {
  const rx = Math.max(0, Math.min(rxIn || ryIn, w / 2));
  const ry = Math.max(0, Math.min(ryIn || rxIn, h / 2));
  if (rx <= 1e-4 || ry <= 1e-4) {
    return `M ${fmtCoord(x)} ${fmtCoord(y)} L ${fmtCoord(x + w)} ${fmtCoord(y)} L ${fmtCoord(x + w)} ${fmtCoord(y + h)} L ${fmtCoord(x)} ${fmtCoord(y + h)} Z`;
  }
  const kx = rx * CIRCLE_KAPPA;
  const ky = ry * CIRCLE_KAPPA;
  return [
    `M ${fmtCoord(x + rx)} ${fmtCoord(y)}`,
    `L ${fmtCoord(x + w - rx)} ${fmtCoord(y)}`,
    `C ${fmtCoord(x + w - rx + kx)} ${fmtCoord(y)} ${fmtCoord(x + w)} ${fmtCoord(y + ry - ky)} ${fmtCoord(x + w)} ${fmtCoord(y + ry)}`,
    `L ${fmtCoord(x + w)} ${fmtCoord(y + h - ry)}`,
    `C ${fmtCoord(x + w)} ${fmtCoord(y + h - ry + ky)} ${fmtCoord(x + w - rx + kx)} ${fmtCoord(y + h)} ${fmtCoord(x + w - rx)} ${fmtCoord(y + h)}`,
    `L ${fmtCoord(x + rx)} ${fmtCoord(y + h)}`,
    `C ${fmtCoord(x + rx - kx)} ${fmtCoord(y + h)} ${fmtCoord(x)} ${fmtCoord(y + h - ry + ky)} ${fmtCoord(x)} ${fmtCoord(y + h - ry)}`,
    `L ${fmtCoord(x)} ${fmtCoord(y + ry)}`,
    `C ${fmtCoord(x)} ${fmtCoord(y + ry - ky)} ${fmtCoord(x + rx - kx)} ${fmtCoord(y)} ${fmtCoord(x + rx)} ${fmtCoord(y)}`,
    'Z',
  ].join(' ');
}

export function pointsAttrToPathData(pointsStr: string, closed: boolean): string {
  const nums = pointsStr
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite);
  if (nums.length < 4) return '';
  const parts: string[] = [`M ${fmtCoord(nums[0])} ${fmtCoord(nums[1])}`];
  for (let i = 2; i + 1 < nums.length; i += 2) {
    parts.push(`L ${fmtCoord(nums[i])} ${fmtCoord(nums[i + 1])}`);
  }
  if (closed) parts.push('Z');
  return parts.join(' ');
}

export function primitiveToPathData(
  tag: string,
  attrs: Record<string, string | number>,
  matrix: AffineMatrix
): string {
  const num = (key: string, fallback = 0): number => {
    const v = Number(attrs[key]);
    return Number.isFinite(v) ? v : fallback;
  };
  let rawD = '';
  const lower = tag.toLowerCase();
  if (lower === 'path') {
    rawD = String(attrs.d ?? '');
  } else if (lower === 'circle') {
    const r = num('r');
    if (r > 0) rawD = ellipseToPathData(num('cx'), num('cy'), r, r);
  } else if (lower === 'ellipse') {
    const rx = num('rx');
    const ry = num('ry');
    if (rx > 0 && ry > 0) rawD = ellipseToPathData(num('cx'), num('cy'), rx, ry);
  } else if (lower === 'rect') {
    const w = num('width');
    const h = num('height');
    if (w > 0 && h > 0) rawD = rectToPathData(num('x'), num('y'), w, h, num('rx'), num('ry'));
  } else if (lower === 'line') {
    rawD = `M ${fmtCoord(num('x1'))} ${fmtCoord(num('y1'))} L ${fmtCoord(num('x2'))} ${fmtCoord(num('y2'))}`;
  } else if (lower === 'polygon') {
    rawD = pointsAttrToPathData(String(attrs.points ?? ''), true);
  } else if (lower === 'polyline') {
    rawD = pointsAttrToPathData(String(attrs.points ?? ''), false);
  }
  if (!rawD) return '';
  return normalizeAndTransformPath(rawD, matrix);
}

interface FlattenedXmlPath {
  d: string;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  fillRule?: string;
  lineCap?: 'round' | 'butt' | 'square';
  lineJoin?: 'round' | 'miter' | 'bevel';
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(attrText)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  }
  return attrs;
}

interface InheritedStyle {
  matrix: AffineMatrix;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  fillRule?: string;
  lineCap?: 'round' | 'butt' | 'square';
  lineJoin?: 'round' | 'miter' | 'bevel';
}

/**
 * Flattens sanitized SVG markup (such as uploaded custom SVGs or brush drawings)
 * into pure transformed world-space `<path>` items with zero `<g>` or `transform` attrs.
 */
export function flattenSvgMarkupToPaths(
  innerSvg: string,
  rootMatrix: AffineMatrix,
  engraveColor: string
): FlattenedXmlPath[] {
  const out: FlattenedXmlPath[] = [];
  const stack: InheritedStyle[] = [
    {
      matrix: rootMatrix,
      fill: engraveColor,
      stroke: 'none',
    },
  ];

  const tagRegex = /<\/?([a-zA-Z]+)([^>]*?)(\/?)>/g;
  let m: RegExpExecArray | null;

  while ((m = tagRegex.exec(innerSvg)) !== null) {
    const full = m[0];
    const tag = m[1].toLowerCase();
    const attrText = m[2];
    const selfClosing = m[3] === '/';
    const isClosing = full.startsWith('</');

    if (isClosing) {
      if (tag === 'g' && stack.length > 1) {
        stack.pop();
      }
      continue;
    }

    const parent = stack[stack.length - 1];
    const attrs = parseAttributes(attrText);
    const styleProps: Record<string, string> = {};
    if (attrs.style) {
      for (const decl of attrs.style.split(';')) {
        const colon = decl.indexOf(':');
        if (colon === -1) continue;
        const prop = decl.slice(0, colon).trim().toLowerCase();
        const val = decl.slice(colon + 1).trim();
        if (prop && val) styleProps[prop] = val;
      }
    }

    const localMatrix = attrs.transform
      ? multiplyMatrices(parent.matrix, parseTransformAttr(attrs.transform))
      : parent.matrix;

    const resolveColor = (raw: string | undefined, fallback: string): string => {
      if (!raw) return fallback;
      const trimmed = raw.trim();
      const lower = trimmed.toLowerCase();
      if (lower === 'none' || lower === 'transparent') return 'none';
      if (lower === 'currentcolor') return engraveColor;
      return engraveColor;
    };

    const fill = resolveColor(styleProps.fill ?? attrs.fill, parent.fill);
    const stroke = resolveColor(styleProps.stroke ?? attrs.stroke, parent.stroke);
    const swAttr = styleProps['stroke-width'] ?? attrs['stroke-width'];
    const rawSw = swAttr ? Number.parseFloat(swAttr) : parent.strokeWidth;
    const fillRule = styleProps['fill-rule'] ?? attrs['fill-rule'] ?? parent.fillRule;
    const rawCap = (styleProps['stroke-linecap'] ?? attrs['stroke-linecap'])?.toLowerCase();
    const lineCap: 'round' | 'butt' | 'square' | undefined =
      rawCap === 'round' || rawCap === 'butt' || rawCap === 'square' ? rawCap : parent.lineCap;
    const rawJoin = (styleProps['stroke-linejoin'] ?? attrs['stroke-linejoin'])?.toLowerCase();
    const lineJoin: 'round' | 'miter' | 'bevel' | undefined =
      rawJoin === 'round' || rawJoin === 'miter' || rawJoin === 'bevel' ? rawJoin : parent.lineJoin;

    if (tag === 'g') {
      if (!selfClosing) {
        stack.push({
          matrix: localMatrix,
          fill,
          stroke,
          strokeWidth: rawSw,
          fillRule,
          lineCap,
          lineJoin,
        });
      }
      continue;
    }

    if (fill === 'none' && stroke === 'none') {
      continue;
    }

    const d = primitiveToPathData(tag, attrs, localMatrix);
    if (!d) continue;

    const scaleFactor = getMatrixAvgScale(localMatrix);
    const scaledSw =
      stroke !== 'none'
        ? Number(
            Math.max(
              0.05,
              (Number.isFinite(rawSw) && (rawSw ?? 0) > 0 ? (rawSw as number) : 1) * scaleFactor
            ).toFixed(3)
          )
        : undefined;

    out.push({
      d,
      fill,
      stroke,
      strokeWidth: scaledSw,
      fillRule,
      lineCap,
      lineJoin,
    });
  }

  return out;
}

export interface PolylinePoint {
  x: number;
  y: number;
}

export interface PolylineSubpath {
  points: PolylinePoint[];
  closed: boolean;
}

function flattenCubicSegment(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  toleranceMm: number,
  outPoints: PolylinePoint[],
  depth = 0
): void {
  // Check flatness via control point deviation from chord (x0,y0)->(x3,y3)
  const dx = x3 - x0;
  const dy = y3 - y0;
  const lenSq = dx * dx + dy * dy;

  let maxDistSq = 0;
  if (lenSq < 1e-10) {
    maxDistSq = Math.max(
      (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0),
      (x2 - x0) * (x2 - x0) + (y2 - y0) * (y2 - y0)
    );
  } else {
    const cross1 = (x1 - x0) * dy - (y1 - y0) * dx;
    const cross2 = (x2 - x0) * dy - (y2 - y0) * dx;
    maxDistSq = Math.max((cross1 * cross1) / lenSq, (cross2 * cross2) / lenSq);
  }

  if (depth >= 7 || (maxDistSq <= toleranceMm * toleranceMm && depth >= 1)) {
    outPoints.push({ x: x3, y: y3 });
    return;
  }

  // De Casteljau midpoint split
  const x01 = (x0 + x1) / 2;
  const y01 = (y0 + y1) / 2;
  const x12 = (x1 + x2) / 2;
  const y12 = (y1 + y2) / 2;
  const x23 = (x2 + x3) / 2;
  const y23 = (y2 + y3) / 2;
  const x012 = (x01 + x12) / 2;
  const y012 = (y01 + y12) / 2;
  const x123 = (x12 + x23) / 2;
  const y123 = (y12 + y23) / 2;
  const x0123 = (x012 + x123) / 2;
  const y0123 = (y012 + y123) / 2;

  flattenCubicSegment(x0, y0, x01, y01, x012, y012, x0123, y0123, toleranceMm, outPoints, depth + 1);
  flattenCubicSegment(x0123, y0123, x123, y123, x23, y23, x3, y3, toleranceMm, outPoints, depth + 1);
}

/**
 * Converts normalized SVG path `d` strings (including M/L/C/Z or any command via normalizeAndTransformPath)
 * into clean tessellated 2D polyline subpaths in mm coordinates.
 */
export function pathDataToPolylines(d: string, toleranceMm = 0.03): PolylineSubpath[] {
  const normalized = normalizeAndTransformPath(d, IDENTITY_MATRIX);
  if (!normalized) return [];

  const tokens = tokenizePathData(normalized);
  const subpaths: PolylineSubpath[] = [];
  let current: PolylineSubpath | null = null;
  let idx = 0;
  let cx = 0;
  let cy = 0;

  const finishCurrent = () => {
    if (!current || current.points.length === 0) return;
    const pts = current.points;
    if (current.closed && pts.length > 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-3) {
        pts.pop();
      }
    }
    if (pts.length >= 2) {
      subpaths.push(current);
    }
    current = null;
  };

  while (idx < tokens.length) {
    const tok = tokens[idx++];
    if (tok.type !== 'cmd') continue;
    const cmd = tok.value;

    if (cmd === 'M') {
      finishCurrent();
      const x = Number(tokens[idx++]?.value ?? 0);
      const y = Number(tokens[idx++]?.value ?? 0);
      cx = x;
      cy = y;
      current = { points: [{ x, y }], closed: false };
    } else if (cmd === 'L') {
      const x = Number(tokens[idx++]?.value ?? cx);
      const y = Number(tokens[idx++]?.value ?? cy);
      if (current) {
        const prev = current.points[current.points.length - 1];
        if (!prev || Math.hypot(x - prev.x, y - prev.y) > 1e-4) {
          current.points.push({ x, y });
        }
      }
      cx = x;
      cy = y;
    } else if (cmd === 'C') {
      const x1 = Number(tokens[idx++]?.value ?? cx);
      const y1 = Number(tokens[idx++]?.value ?? cy);
      const x2 = Number(tokens[idx++]?.value ?? cx);
      const y2 = Number(tokens[idx++]?.value ?? cy);
      const x = Number(tokens[idx++]?.value ?? cx);
      const y = Number(tokens[idx++]?.value ?? cy);
      if (current) {
        flattenCubicSegment(cx, cy, x1, y1, x2, y2, x, y, toleranceMm, current.points);
      }
      cx = x;
      cy = y;
    } else if (cmd === 'Z') {
      if (current) {
        current.closed = true;
        finishCurrent();
      }
    }
  }

  finishCurrent();
  return subpaths;
}

export function polylinesToSvgPathData(subpaths: PolylineSubpath[]): string {
  return subpaths
    .filter((sp) => sp.points.length >= 2)
    .map((sp) => {
      const [first, ...rest] = sp.points;
      const cmds = [`M ${fmtCoord(first.x)} ${fmtCoord(first.y)}`];
      for (const p of rest) {
        cmds.push(`L ${fmtCoord(p.x)} ${fmtCoord(p.y)}`);
      }
      if (sp.closed) cmds.push('Z');
      return cmds.join(' ');
    })
    .join(' ');
}

