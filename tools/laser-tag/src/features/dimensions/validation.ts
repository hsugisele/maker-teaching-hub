import {
  HOLE_EDGE_SAFETY_MARGIN_MM,
  MAX_DIMENSION_MM,
  MAX_HOLE_DIAMETER_MM,
  MIN_DIMENSION_MM,
  MIN_HOLE_DIAMETER_MM,
} from '../../data/constants';
import {
  createDefaultBezierFramePoints,
  getFrameDefinition,
} from '../../data/frames';
import type {
  DesignObject,
  KeychainProject,
  ValidationIssue,
} from '../../types/design';
import { measureTextBoxMm } from '../typography/fontLoader';

export interface Point2D {
  x: number;
  y: number;
}

export function validateDimensionInput(
  raw: string,
  label: string
): { valid: boolean; value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: `${label}不可為空白` };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${label}必須為有效數字` };
  }
  if (num < MIN_DIMENSION_MM) {
    return { valid: false, error: `${label}不可小於 ${MIN_DIMENSION_MM} mm` };
  }
  if (num > MAX_DIMENSION_MM) {
    return { valid: false, error: `${label}不可超過 ${MAX_DIMENSION_MM} mm 上限` };
  }
  return { valid: true, value: Number(num.toFixed(2)) };
}

export function validateHoleDiameter(
  raw: string
): { valid: boolean; value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: '吊孔直徑不可為空白' };
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return { valid: false, error: '吊孔直徑必須為數字' };
  if (num < MIN_HOLE_DIAMETER_MM) {
    return { valid: false, error: `吊孔直徑不可小於 ${MIN_HOLE_DIAMETER_MM} mm` };
  }
  if (num > MAX_HOLE_DIAMETER_MM) {
    return { valid: false, error: `吊孔直徑不可大於 ${MAX_HOLE_DIAMETER_MM} mm` };
  }
  return { valid: true, value: Number(num.toFixed(2)) };
}

let cachedPathKey = '';
let cachedPolygon: Point2D[] = [];

/**
 * Samples a closed SVG path string into a 160-vertex polygon in mm coordinates.
 */
export function sampleFramePolygon(pathData: string, steps = 160): Point2D[] {
  if (cachedPathKey === pathData && cachedPolygon.length > 0) {
    return cachedPolygon;
  }

  if (typeof document === 'undefined') {
    return [];
  }

  try {
    const svgNS = 'http://www.w3.org/2000/svg';
    const pathEl = document.createElementNS(svgNS, 'path');
    pathEl.setAttribute('d', pathData);
    const totalLen = pathEl.getTotalLength();
    if (!Number.isFinite(totalLen) || totalLen <= 0) {
      return [];
    }
    const pts: Point2D[] = [];
    for (let i = 0; i < steps; i++) {
      const p = pathEl.getPointAtLength((i / steps) * totalLen);
      pts.push({ x: p.x, y: p.y });
    }
    cachedPathKey = pathData;
    cachedPolygon = pts;
    return pts;
  } catch {
    return [];
  }
}

export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return true;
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

function distToSegment(p: Point2D, v: Point2D, w: Point2D): number {
  const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
  if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  const projX = v.x + t * (w.x - v.x);
  const projY = v.y + t * (w.y - v.y);
  return Math.hypot(p.x - projX, p.y - projY);
}

export function minDistanceToPolygonEdge(pt: Point2D, poly: Point2D[]): number {
  if (poly.length < 2) return Infinity;
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = distToSegment(pt, a, b);
    if (d < minD) minD = d;
  }
  return minD;
}

export function getObjectDimensionsMm(obj: DesignObject): { width: number; height: number } {
  if (obj.type === 'symbol') {
    return { width: obj.width, height: obj.height };
  }
  return measureTextBoxMm(obj);
}

export function getRotatedBoundingCorners(
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleDeg: number
): Point2D[] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = w / 2;
  const hh = h / 2;

  const localCorners: Point2D[] = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];

  return localCorners.map((c) => ({
    x: cx + c.x * cos - c.y * sin,
    y: cy + c.x * sin + c.y * cos,
  }));
}

export function validateProject(project: KeychainProject): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // 1. Dimensions check
  if (
    !Number.isFinite(project.width) ||
    !Number.isFinite(project.height) ||
    project.width < MIN_DIMENSION_MM ||
    project.height < MIN_DIMENSION_MM ||
    project.width > MAX_DIMENSION_MM ||
    project.height > MAX_DIMENSION_MM
  ) {
    issues.push({
      id: 'dim-bounds',
      severity: 'error',
      target: 'dimensions',
      message: `成品寬高必須介於 ${MIN_DIMENSION_MM} mm 至 ${MAX_DIMENSION_MM} mm 之間。`,
      canAutoFix: true,
    });
    return issues;
  }

  const frameDef = getFrameDefinition(project.frame.type);
  if (
    project.frame.type === 'custom-bezier' &&
    (!project.frame.customBezierPoints || project.frame.customBezierPoints.length < 3)
  ) {
    issues.push({
      id: 'custom-bezier-incomplete',
      severity: 'error',
      target: 'dimensions',
      message: '自訂貝茲外框至少需要 3 個節點才能形成封閉切割路徑。',
      canAutoFix: true,
    });
  }

  const framePath = frameDef.getPath(
    project.width,
    project.height,
    project.frame.cornerRadius,
    project.frame.customBezierPoints
  );
  const poly = sampleFramePolygon(framePath);

  // 2. Hole check
  if (project.hole.enabled) {
    const r = project.hole.diameter / 2;
    const hCenter = { x: project.hole.x, y: project.hole.y };
    const outsideCanvas =
      hCenter.x - r < 0 ||
      hCenter.x + r > project.width ||
      hCenter.y - r < 0 ||
      hCenter.y + r > project.height;

    const insideFrame = isPointInPolygon(hCenter, poly);
    const edgeDist = minDistanceToPolygonEdge(hCenter, poly);

    if (outsideCanvas || !insideFrame) {
      issues.push({
        id: 'hole-outside',
        severity: 'error',
        target: 'hole',
        message: '吊孔超出外框範圍，請調整吊孔位置或點選自動修正。',
        canAutoFix: true,
      });
    } else if (edgeDist < r + HOLE_EDGE_SAFETY_MARGIN_MM) {
      issues.push({
        id: 'hole-margin',
        severity: 'error',
        target: 'hole',
        message: `吊孔邊緣距離外框小於安全距離 ${HOLE_EDGE_SAFETY_MARGIN_MM} mm（目前僅 ${Math.max(0, edgeDist - r).toFixed(1)} mm），加工時容易斷裂。`,
        canAutoFix: true,
      });
    }
  }

  // 3. Objects check (only warn on blank text; placement outside frame/canvas is left to the designer)
  for (const obj of project.objects) {
    if (obj.type === 'text' && obj.content.trim().length === 0) {
      issues.push({
        id: `obj-empty-${obj.id}`,
        severity: 'warning',
        target: 'object',
        targetId: obj.id,
        message: '畫布上有空白文字物件，建議輸入文字或刪除。',
      });
    }
  }

  return issues;
}

export function autoFixProjectIssues(project: KeychainProject): KeychainProject {
  const width = Math.min(MAX_DIMENSION_MM, Math.max(MIN_DIMENSION_MM, project.width));
  const height = Math.min(MAX_DIMENSION_MM, Math.max(MIN_DIMENSION_MM, project.height));
  const frameDef = getFrameDefinition(project.frame.type);
  const nextFrame =
    project.frame.type === 'custom-bezier' &&
    (!project.frame.customBezierPoints || project.frame.customBezierPoints.length < 3)
      ? {
          ...project.frame,
          customBezierPoints: createDefaultBezierFramePoints(width, height),
        }
      : project.frame;

  const framePath = frameDef.getPath(
    width,
    height,
    nextFrame.cornerRadius,
    nextFrame.customBezierPoints
  );
  const poly = sampleFramePolygon(framePath);

  // Fix hole position if invalid
  let hole = { ...project.hole };
  if (hole.enabled) {
    const r = hole.diameter / 2;
    const hCenter = { x: hole.x, y: hole.y };
    const valid =
      isPointInPolygon(hCenter, poly) &&
      minDistanceToPolygonEdge(hCenter, poly) >= r + HOLE_EDGE_SAFETY_MARGIN_MM;
    if (!valid) {
      const def = frameDef.getDefaultHolePosition(width, height, hole.diameter);
      hole = { ...hole, x: def.x, y: def.y };
    }
  }

  return {
    ...project,
    width,
    height,
    frame: nextFrame,
    hole,
  };
}
