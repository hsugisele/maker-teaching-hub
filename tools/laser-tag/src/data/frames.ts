import type { BezierPoint, FrameType } from '../types/design';

export interface FrameDefinition {
  id: FrameType;
  name: string;
  description: string;
  supportsCornerRadius?: boolean;
  isCustomTool?: boolean;
  getPath: (
    width: number,
    height: number,
    cornerRadius?: number,
    customBezierPoints?: BezierPoint[]
  ) => string;
  getDefaultHolePosition: (width: number, height: number, holeDiameter: number) => { x: number; y: number };
}

const fmt = (n: number) => Number(n.toFixed(4));

function buildRoundedRectPath(x: number, y: number, w: number, h: number, rInput: number): string {
  const r = Math.max(0, Math.min(rInput, w / 2, h / 2));
  if (r <= 0.01) {
    return `M ${fmt(x)} ${fmt(y)} L ${fmt(x + w)} ${fmt(y)} L ${fmt(x + w)} ${fmt(y + h)} L ${fmt(x)} ${fmt(y + h)} Z`;
  }
  return [
    `M ${fmt(x + r)} ${fmt(y)}`,
    `L ${fmt(x + w - r)} ${fmt(y)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x + w)} ${fmt(y + r)}`,
    `L ${fmt(x + w)} ${fmt(y + h - r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x + w - r)} ${fmt(y + h)}`,
    `L ${fmt(x + r)} ${fmt(y + h)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x)} ${fmt(y + h - r)}`,
    `L ${fmt(x)} ${fmt(y + r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x + r)} ${fmt(y)}`,
    'Z',
  ].join(' ');
}

function buildEllipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return [
    `M ${fmt(cx)} ${fmt(cy - ry)}`,
    `A ${fmt(rx)} ${fmt(ry)} 0 1 1 ${fmt(cx)} ${fmt(cy + ry)}`,
    `A ${fmt(rx)} ${fmt(ry)} 0 1 1 ${fmt(cx)} ${fmt(cy - ry)}`,
    'Z',
  ].join(' ');
}

export function buildBezierFramePath(
  points: BezierPoint[] | undefined,
  fallbackW: number,
  fallbackH: number
): string {
  if (!points || points.length < 3) {
    return buildRoundedRectPath(0, 0, fallbackW, fallbackH, Math.min(6, fallbackW * 0.15, fallbackH * 0.15));
  }

  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  const n = points.length;

  for (let i = 0; i < n; i++) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    const hasOut = Boolean(curr.handleOut);
    const hasIn = Boolean(next.handleIn);

    if (!hasOut && !hasIn) {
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

export function createDefaultBezierFramePoints(w: number, h: number): BezierPoint[] {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w * 0.44;
  const ry = h * 0.44;
  const k = 0.55228; // cubic bezier circle approximation
  return [
    { x: fmt(cx), y: fmt(cy - ry), handleIn: { dx: -fmt(rx * k), dy: 0 }, handleOut: { dx: fmt(rx * k), dy: 0 } },
    { x: fmt(cx + rx), y: fmt(cy), handleIn: { dx: 0, dy: -fmt(ry * k) }, handleOut: { dx: 0, dy: fmt(ry * k) } },
    { x: fmt(cx), y: fmt(cy + ry), handleIn: { dx: fmt(rx * k), dy: 0 }, handleOut: { dx: -fmt(rx * k), dy: 0 } },
    { x: fmt(cx - rx), y: fmt(cy), handleIn: { dx: 0, dy: fmt(ry * k) }, handleOut: { dx: 0, dy: -fmt(ry * k) } },
  ];
}

export const FRAMES: FrameDefinition[] = [
  {
    id: 'circle',
    name: '圓形',
    description: '正圓外框（取寬高較小值為直徑）',
    getPath: (w, h) => {
      const r = Math.min(w, h) / 2;
      return buildEllipsePath(w / 2, h / 2, r, r);
    },
    getDefaultHolePosition: (w, h, d) => {
      const r = Math.min(w, h) / 2;
      const topY = h / 2 - r;
      return { x: fmt(w / 2), y: fmt(topY + d / 2 + 2.5) };
    },
  },
  {
    id: 'ellipse',
    name: '橢圓形',
    description: '貼合寬高的橢圓切割外框',
    getPath: (w, h) => buildEllipsePath(w / 2, h / 2, w / 2, h / 2),
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 2.5),
    }),
  },
  {
    id: 'square',
    name: '方形',
    description: '直角矩形／正方形外框',
    getPath: (w, h) => buildRoundedRectPath(0, 0, w, h, 0),
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 2.5),
    }),
  },
  {
    id: 'rounded-square',
    name: '圓角方形',
    description: '柔和圓角矩形，可調圓角半徑',
    supportsCornerRadius: true,
    getPath: (w, h, cornerRadius = 6) => buildRoundedRectPath(0, 0, w, h, cornerRadius),
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 2.5),
    }),
  },
  {
    id: 'heart',
    name: '愛心形',
    description: '對稱愛心外框',
    getPath: (w, h) => {
      // Parametric symmetric heart fitting cleanly in [0..w, 0..h]
      const cx = w * 0.5;
      const topDipY = h * 0.22;
      return [
        `M ${fmt(cx)} ${fmt(h * 0.96)}`,
        `C ${fmt(w * 0.16)} ${fmt(h * 0.68)}, ${fmt(w * 0.02)} ${fmt(h * 0.44)}, ${fmt(w * 0.02)} ${fmt(h * 0.27)}`,
        `C ${fmt(w * 0.02)} ${fmt(h * 0.1)}, ${fmt(w * 0.16)} ${fmt(h * 0.02)}, ${fmt(w * 0.31)} ${fmt(h * 0.02)}`,
        `C ${fmt(w * 0.41)} ${fmt(h * 0.02)}, ${fmt(w * 0.47)} ${fmt(h * 0.09)}, ${fmt(cx)} ${fmt(topDipY)}`,
        `C ${fmt(w * 0.53)} ${fmt(h * 0.09)}, ${fmt(w * 0.59)} ${fmt(h * 0.02)}, ${fmt(w * 0.69)} ${fmt(h * 0.02)}`,
        `C ${fmt(w * 0.84)} ${fmt(h * 0.02)}, ${fmt(w * 0.98)} ${fmt(h * 0.1)}, ${fmt(w * 0.98)} ${fmt(h * 0.27)}`,
        `C ${fmt(w * 0.98)} ${fmt(h * 0.44)}, ${fmt(w * 0.84)} ${fmt(h * 0.68)}, ${fmt(cx)} ${fmt(h * 0.96)}`,
        'Z',
      ].join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      // Place on the upper-left lobe or safely below top cleft
      x: fmt(w * 0.31),
      y: fmt(Math.max(h * 0.16, d / 2 + 2.5)),
    }),
  },
  {
    id: 'star',
    name: '星形',
    description: '五角星造型外框',
    getPath: (w, h) => {
      const cx = w / 2;
      const cy = h * 0.53;
      const rxOuter = w * 0.49;
      const ryOuter = h * 0.5;
      const rxInner = rxOuter * 0.42;
      const ryInner = ryOuter * 0.42;
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const rx = i % 2 === 0 ? rxOuter : rxInner;
        const ry = i % 2 === 0 ? ryOuter : ryInner;
        const px = cx + rx * Math.cos(angle);
        const py = cy + ry * Math.sin(angle);
        pts.push(`${i === 0 ? 'M' : 'L'} ${fmt(px)} ${fmt(py)}`);
      }
      pts.push('Z');
      return pts.join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w / 2),
      y: fmt(Math.max(h * 0.16, d / 2 + 3.2)),
    }),
  },
  {
    id: 'hexagon',
    name: '六角形',
    description: '幾何六邊形外框',
    getPath: (w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const rx = w / 2;
      const ry = h / 2;
      // Pointy-top hexagon with flat left/right or flat-top hexagon
      // Flat-top gives a wide top edge ideal for a centered hanging hole
      const pts: string[] = [
        `M ${fmt(cx - rx * 0.5)} ${fmt(0)}`,
        `L ${fmt(cx + rx * 0.5)} ${fmt(0)}`,
        `L ${fmt(w)} ${fmt(cy)}`,
        `L ${fmt(cx + rx * 0.5)} ${fmt(h)}`,
        `L ${fmt(cx - rx * 0.5)} ${fmt(h)}`,
        `L ${fmt(0)} ${fmt(cy)}`,
        'Z',
      ];
      void ry;
      return pts.join(' ');
    },
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 2.5),
    }),
  },
  {
    id: 'cloud',
    name: '雲朵形',
    description: '圓潤蓬鬆雲朵外框',
    getPath: (w, h) => {
      return [
        `M ${fmt(w * 0.24)} ${fmt(h * 0.86)}`,
        `C ${fmt(w * 0.08)} ${fmt(h * 0.86)}, ${fmt(w * 0.02)} ${fmt(h * 0.72)}, ${fmt(w * 0.02)} ${fmt(h * 0.58)}`,
        `C ${fmt(w * 0.02)} ${fmt(h * 0.44)}, ${fmt(w * 0.12)} ${fmt(h * 0.34)}, ${fmt(w * 0.23)} ${fmt(h * 0.34)}`,
        `C ${fmt(w * 0.26)} ${fmt(h * 0.16)}, ${fmt(w * 0.38)} ${fmt(h * 0.06)}, ${fmt(w * 0.51)} ${fmt(h * 0.06)}`,
        `C ${fmt(w * 0.65)} ${fmt(h * 0.06)}, ${fmt(w * 0.76)} ${fmt(h * 0.18)}, ${fmt(w * 0.78)} ${fmt(h * 0.34)}`,
        `C ${fmt(w * 0.9)} ${fmt(h * 0.35)}, ${fmt(w * 0.98)} ${fmt(h * 0.46)}, ${fmt(w * 0.98)} ${fmt(h * 0.6)}`,
        `C ${fmt(w * 0.98)} ${fmt(h * 0.75)}, ${fmt(w * 0.88)} ${fmt(h * 0.86)}, ${fmt(w * 0.75)} ${fmt(h * 0.86)}`,
        `Z`,
      ].join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.51),
      y: fmt(Math.max(h * 0.18, d / 2 + 3.2)),
    }),
  },
  {
    id: 'teardrop',
    name: '水滴形',
    description: '流線水滴造型外框',
    getPath: (w, h) => {
      const cx = w * 0.5;
      return [
        `M ${fmt(cx)} ${fmt(h * 0.02)}`,
        `C ${fmt(w * 0.66)} ${fmt(h * 0.22)}, ${fmt(w * 0.95)} ${fmt(h * 0.46)}, ${fmt(w * 0.95)} ${fmt(h * 0.66)}`,
        `C ${fmt(w * 0.95)} ${fmt(h * 0.86)}, ${fmt(w * 0.75)} ${fmt(h * 0.98)}, ${fmt(cx)} ${fmt(h * 0.98)}`,
        `C ${fmt(w * 0.25)} ${fmt(h * 0.98)}, ${fmt(w * 0.05)} ${fmt(h * 0.86)}, ${fmt(w * 0.05)} ${fmt(h * 0.66)}`,
        `C ${fmt(w * 0.05)} ${fmt(h * 0.46)}, ${fmt(w * 0.34)} ${fmt(h * 0.22)}, ${fmt(cx)} ${fmt(h * 0.02)}`,
        'Z',
      ].join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.24, d / 2 + 4)),
    }),
  },
  {
    id: 'tag',
    name: '吊牌形',
    description: '經典斜切角行李吊牌外框',
    supportsCornerRadius: true,
    getPath: (w, h, cornerRadius = 4) => {
      const bevelX = Math.min(w * 0.24, h * 0.24);
      const bevelY = bevelX;
      const r = Math.max(0, Math.min(cornerRadius, w * 0.2, h * 0.2));
      return [
        `M ${fmt(bevelX)} ${fmt(0)}`,
        `L ${fmt(w - bevelX)} ${fmt(0)}`,
        `L ${fmt(w)} ${fmt(bevelY)}`,
        `L ${fmt(w)} ${fmt(h - r)}`,
        r > 0.01 ? `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(w - r)} ${fmt(h)}` : `L ${fmt(w)} ${fmt(h)}`,
        `L ${fmt(r)} ${fmt(h)}`,
        r > 0.01 ? `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(0)} ${fmt(h - r)}` : `L ${fmt(0)} ${fmt(h)}`,
        `L ${fmt(0)} ${fmt(bevelY)}`,
        'Z',
      ].join(' ');
    },
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 2.5),
    }),
  },
  {
    id: 'shield',
    name: '盾牌形',
    description: '俐落徽章盾牌外框',
    getPath: (w, h) => {
      const cx = w * 0.5;
      return [
        `M ${fmt(w * 0.06)} ${fmt(h * 0.08)}`,
        `Q ${fmt(cx)} ${fmt(0)} ${fmt(w * 0.94)} ${fmt(h * 0.08)}`,
        `L ${fmt(w * 0.94)} ${fmt(h * 0.48)}`,
        `C ${fmt(w * 0.94)} ${fmt(h * 0.74)} ${fmt(w * 0.72)} ${fmt(h * 0.9)} ${fmt(cx)} ${fmt(h * 0.98)}`,
        `C ${fmt(w * 0.28)} ${fmt(h * 0.9)} ${fmt(w * 0.06)} ${fmt(h * 0.74)} ${fmt(w * 0.06)} ${fmt(h * 0.48)}`,
        'Z',
      ].join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w / 2),
      y: fmt(Math.max(h * 0.14, d / 2 + 3.2)),
    }),
  },
  {
    id: 'arch',
    name: '拱門形',
    description: '上方半圓拱門吊牌',
    supportsCornerRadius: true,
    getPath: (w, h, cornerRadius = 4) => {
      const archR = w / 2;
      const archCenterY = Math.min(archR, h * 0.55);
      const r = Math.max(0, Math.min(cornerRadius, w * 0.2, (h - archCenterY) * 0.45));
      return [
        `M ${fmt(0)} ${fmt(archCenterY)}`,
        `A ${fmt(archR)} ${fmt(archCenterY)} 0 0 1 ${fmt(w)} ${fmt(archCenterY)}`,
        `L ${fmt(w)} ${fmt(h - r)}`,
        r > 0.01 ? `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(w - r)} ${fmt(h)}` : `L ${fmt(w)} ${fmt(h)}`,
        `L ${fmt(r)} ${fmt(h)}`,
        r > 0.01 ? `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(0)} ${fmt(h - r)}` : `L ${fmt(0)} ${fmt(h)}`,
        'Z',
      ].join(' ');
    },
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 2.5),
    }),
  },
  {
    id: 'omamori',
    name: '御守形',
    description: '上方半圓吊耳搭配斜肩直身御守外框',
    supportsCornerRadius: true,
    getPath: (w, h, cornerRadius = 2.5) => {
      const cx = w * 0.5;
      // Top rounded ear tab cradling the hanging hole
      const tabHalfW = Math.min(w * 0.24, Math.max(3.6, w * 0.135));
      const tabJoinY = Math.min(h * 0.16, Math.max(3.4, h * 0.075));
      const shoulderY = Math.max(tabJoinY + 3.5, h * 0.22);
      const r = Math.max(0, Math.min(cornerRadius, w * 0.18, (h - shoulderY) * 0.4));

      return [
        `M ${fmt(cx - tabHalfW)} ${fmt(tabJoinY)}`,
        `A ${fmt(tabHalfW)} ${fmt(tabJoinY)} 0 0 1 ${fmt(cx + tabHalfW)} ${fmt(tabJoinY)}`,
        `L ${fmt(w)} ${fmt(shoulderY)}`,
        `L ${fmt(w)} ${fmt(h - r)}`,
        r > 0.01 ? `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(w - r)} ${fmt(h)}` : `L ${fmt(w)} ${fmt(h)}`,
        `L ${fmt(r)} ${fmt(h)}`,
        r > 0.01 ? `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(0)} ${fmt(h - r)}` : `L ${fmt(0)} ${fmt(h)}`,
        `L ${fmt(0)} ${fmt(shoulderY)}`,
        'Z',
      ].join(' ');
    },
    getDefaultHolePosition: (w, h, d) => {
      const tabJoinY = Math.min(h * 0.16, Math.max(3.4, h * 0.075));
      return {
        x: fmt(w / 2),
        y: fmt(Math.max(d / 2 + 1.8, tabJoinY * 1.15)),
      };
    },
  },
  {
    id: 'starfish',
    name: '海星形',
    description: '圓潤五角海星造型外框',
    getPath: (w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.53;
      const rxO = w * 0.5;
      const ryO = h * 0.53;
      const rxI = w * 0.25;
      const ryI = h * 0.26;
      const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      });

      const tips: { x: number; y: number }[] = [];
      const valleys: { x: number; y: number }[] = [];
      for (let i = 0; i < 5; i++) {
        const aTip = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const aVal = aTip + Math.PI / 5;
        tips.push({
          x: cx + rxO * 1.04 * Math.cos(aTip),
          y: cy + ryO * 1.04 * Math.sin(aTip),
        });
        valleys.push({
          x: cx + rxI * Math.cos(aVal),
          y: cy + ryI * Math.sin(aVal),
        });
      }

      const cmds: string[] = [];
      for (let i = 0; i < 5; i++) {
        const prevV = valleys[(i + 4) % 5];
        const tip = tips[i];
        const nextV = valleys[i];
        const nextTip = tips[(i + 1) % 5];

        const pBeforeTip = lerp(prevV, tip, 0.72);
        const pAfterTip = lerp(tip, nextV, 0.28);
        const pBeforeVal = lerp(tip, nextV, 0.76);
        const pAfterVal = lerp(nextV, nextTip, 0.24);

        if (i === 0) {
          cmds.push(`M ${fmt(pBeforeTip.x)} ${fmt(pBeforeTip.y)}`);
        } else {
          cmds.push(`L ${fmt(pBeforeTip.x)} ${fmt(pBeforeTip.y)}`);
        }
        cmds.push(`Q ${fmt(tip.x)} ${fmt(tip.y)}, ${fmt(pAfterTip.x)} ${fmt(pAfterTip.y)}`);
        cmds.push(`L ${fmt(pBeforeVal.x)} ${fmt(pBeforeVal.y)}`);
        cmds.push(`Q ${fmt(nextV.x)} ${fmt(nextV.y)}, ${fmt(pAfterVal.x)} ${fmt(pAfterVal.y)}`);
      }
      cmds.push('Z');
      return cmds.join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.24, d / 2 + 3.2)),
    }),
  },
  {
    id: 'cat',
    name: '可愛貓咪',
    description: '尖耳圓臉可愛貓咪外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.13)} ${fmt(h * 0.38)}`,
        `C ${fmt(w * 0.11)} ${fmt(h * 0.2)}, ${fmt(w * 0.12)} ${fmt(h * 0.04)}, ${fmt(w * 0.17)} ${fmt(h * 0.04)}`,
        `C ${fmt(w * 0.23)} ${fmt(h * 0.04)}, ${fmt(w * 0.3)} ${fmt(h * 0.14)}, ${fmt(w * 0.35)} ${fmt(h * 0.21)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h * 0.16)}, ${fmt(w * 0.65)} ${fmt(h * 0.21)}`,
        `C ${fmt(w * 0.7)} ${fmt(h * 0.14)}, ${fmt(w * 0.77)} ${fmt(h * 0.04)}, ${fmt(w * 0.83)} ${fmt(h * 0.04)}`,
        `C ${fmt(w * 0.88)} ${fmt(h * 0.04)}, ${fmt(w * 0.89)} ${fmt(h * 0.2)}, ${fmt(w * 0.87)} ${fmt(h * 0.38)}`,
        `C ${fmt(w * 0.96)} ${fmt(h * 0.5)}, ${fmt(w * 0.97)} ${fmt(h * 0.72)}, ${fmt(w * 0.84)} ${fmt(h * 0.86)}`,
        `C ${fmt(w * 0.71)} ${fmt(h * 0.98)}, ${fmt(w * 0.29)} ${fmt(h * 0.98)}, ${fmt(w * 0.16)} ${fmt(h * 0.86)}`,
        `C ${fmt(w * 0.03)} ${fmt(h * 0.72)}, ${fmt(w * 0.04)} ${fmt(h * 0.5)}, ${fmt(w * 0.13)} ${fmt(h * 0.38)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.29, d / 2 + h * 0.18 + 2.0)),
    }),
  },
  {
    id: 'dog',
    name: '可愛狗狗',
    description: '垂耳圓滾滾可愛狗狗外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.24)} ${fmt(h * 0.22)}`,
        `C ${fmt(w * 0.34)} ${fmt(h * 0.03)}, ${fmt(w * 0.66)} ${fmt(h * 0.03)}, ${fmt(w * 0.76)} ${fmt(h * 0.22)}`,
        `C ${fmt(w * 0.9)} ${fmt(h * 0.26)}, ${fmt(w * 0.98)} ${fmt(h * 0.44)}, ${fmt(w * 0.96)} ${fmt(h * 0.66)}`,
        `C ${fmt(w * 0.95)} ${fmt(h * 0.77)}, ${fmt(w * 0.84)} ${fmt(h * 0.8)}, ${fmt(w * 0.79)} ${fmt(h * 0.68)}`,
        `C ${fmt(w * 0.77)} ${fmt(h * 0.86)}, ${fmt(w * 0.66)} ${fmt(h * 0.97)}, ${fmt(w * 0.5)} ${fmt(h * 0.97)}`,
        `C ${fmt(w * 0.34)} ${fmt(h * 0.97)}, ${fmt(w * 0.23)} ${fmt(h * 0.86)}, ${fmt(w * 0.21)} ${fmt(h * 0.68)}`,
        `C ${fmt(w * 0.16)} ${fmt(h * 0.8)}, ${fmt(w * 0.05)} ${fmt(h * 0.77)}, ${fmt(w * 0.04)} ${fmt(h * 0.66)}`,
        `C ${fmt(w * 0.02)} ${fmt(h * 0.44)}, ${fmt(w * 0.1)} ${fmt(h * 0.26)}, ${fmt(w * 0.24)} ${fmt(h * 0.22)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.17, d / 2 + 3.2)),
    }),
  },
  {
    id: 'bear',
    name: '可愛熊',
    description: '圓耳呆萌小熊造型外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.34)} ${fmt(h * 0.19)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h * 0.13)}, ${fmt(w * 0.66)} ${fmt(h * 0.19)}`,
        `C ${fmt(w * 0.72)} ${fmt(h * 0.03)}, ${fmt(w * 0.92)} ${fmt(h * 0.02)}, ${fmt(w * 0.95)} ${fmt(h * 0.17)}`,
        `C ${fmt(w * 0.98)} ${fmt(h * 0.28)}, ${fmt(w * 0.92)} ${fmt(h * 0.36)}, ${fmt(w * 0.86)} ${fmt(h * 0.37)}`,
        `C ${fmt(w * 0.95)} ${fmt(h * 0.5)}, ${fmt(w * 0.95)} ${fmt(h * 0.74)}, ${fmt(w * 0.82)} ${fmt(h * 0.86)}`,
        `C ${fmt(w * 0.69)} ${fmt(h * 0.97)}, ${fmt(w * 0.31)} ${fmt(h * 0.97)}, ${fmt(w * 0.18)} ${fmt(h * 0.86)}`,
        `C ${fmt(w * 0.05)} ${fmt(h * 0.74)}, ${fmt(w * 0.05)} ${fmt(h * 0.5)}, ${fmt(w * 0.14)} ${fmt(h * 0.37)}`,
        `C ${fmt(w * 0.08)} ${fmt(h * 0.36)}, ${fmt(w * 0.02)} ${fmt(h * 0.28)}, ${fmt(w * 0.05)} ${fmt(h * 0.17)}`,
        `C ${fmt(w * 0.08)} ${fmt(h * 0.02)}, ${fmt(w * 0.28)} ${fmt(h * 0.03)}, ${fmt(w * 0.34)} ${fmt(h * 0.19)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.26, d / 2 + h * 0.15 + 2.0)),
    }),
  },
  {
    id: 'diamond',
    name: '菱形',
    description: '圓潤尖角菱形外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.45)} ${fmt(h * 0.05)}`,
        `Q ${fmt(w * 0.5)} ${fmt(0)}, ${fmt(w * 0.55)} ${fmt(h * 0.05)}`,
        `L ${fmt(w * 0.95)} ${fmt(h * 0.45)}`,
        `Q ${fmt(w)} ${fmt(h * 0.5)}, ${fmt(w * 0.95)} ${fmt(h * 0.55)}`,
        `L ${fmt(w * 0.55)} ${fmt(h * 0.95)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h)}, ${fmt(w * 0.45)} ${fmt(h * 0.95)}`,
        `L ${fmt(w * 0.05)} ${fmt(h * 0.55)}`,
        `Q ${fmt(0)} ${fmt(h * 0.5)}, ${fmt(w * 0.05)} ${fmt(h * 0.45)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (_w, h, d) => ({
      x: fmt(_w * 0.5),
      y: fmt(Math.max(h * 0.2, (d / 2 + 2.0) * 1.45)),
    }),
  },
  {
    id: 'scallop-circle',
    name: '花邊圓形',
    description: '十二瓣蕾絲波浪圓形外框',
    getPath: (w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2;
      const lobes = 12;
      const rValley = r * 0.86;
      const rCtrl = r * 1.12;
      const cmds: string[] = [];
      for (let i = 0; i < lobes; i++) {
        const a0 = -Math.PI / 2 - Math.PI / lobes + (i * 2 * Math.PI) / lobes;
        const aMid = a0 + Math.PI / lobes;
        const a1 = a0 + (2 * Math.PI) / lobes;
        const x0 = cx + rValley * Math.cos(a0);
        const y0 = cy + rValley * Math.sin(a0);
        const xc = cx + rCtrl * Math.cos(aMid);
        const yc = cy + rCtrl * Math.sin(aMid);
        const x1 = cx + rValley * Math.cos(a1);
        const y1 = cy + rValley * Math.sin(a1);
        if (i === 0) cmds.push(`M ${fmt(x0)} ${fmt(y0)}`);
        cmds.push(`Q ${fmt(xc)} ${fmt(yc)}, ${fmt(x1)} ${fmt(y1)}`);
      }
      cmds.push('Z');
      return cmds.join(' ');
    },
    getDefaultHolePosition: (w, h, d) => {
      const r = Math.min(w, h) / 2;
      return {
        x: fmt(w / 2),
        y: fmt(h / 2 - r * 0.86 + d / 2 + 2.2),
      };
    },
  },
  {
    id: 'starburst',
    name: '太陽徽章',
    description: '十二角太陽鋸齒徽章外框',
    getPath: (w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2;
      const spikes = 12;
      const rPeak = r * 0.99;
      const rValley = r * 0.82;
      const cmds: string[] = [];
      for (let i = 0; i < spikes; i++) {
        const aPeak = -Math.PI / 2 + (i * 2 * Math.PI) / spikes;
        const aVal = aPeak + Math.PI / spikes;
        const aNext = aPeak + (2 * Math.PI) / spikes;
        const px = cx + rPeak * Math.cos(aPeak);
        const py = cy + rPeak * Math.sin(aPeak);
        const vx = cx + rValley * Math.cos(aVal);
        const vy = cy + rValley * Math.sin(aVal);
        const nx = cx + rPeak * Math.cos(aNext);
        const ny = cy + rPeak * Math.sin(aNext);
        if (i === 0) cmds.push(`M ${fmt(px)} ${fmt(py)}`);
        cmds.push(`Q ${fmt(vx)} ${fmt(vy)}, ${fmt(nx)} ${fmt(ny)}`);
      }
      cmds.push('Z');
      return cmds.join(' ');
    },
    getDefaultHolePosition: (w, h, d) => {
      const r = Math.min(w, h) / 2;
      return {
        x: fmt(w / 2),
        y: fmt(Math.max(h * 0.18, h / 2 - r * 0.82 + d / 2 + 2.2)),
      };
    },
  },
  {
    id: 'flower',
    name: '六瓣花形',
    description: '圓潤飽滿六瓣小花外框',
    getPath: (w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2;
      const petals = 6;
      const rValley = r * 0.56;
      const rCtrl = r * 1.15;
      const cmds: string[] = [];
      for (let i = 0; i < petals; i++) {
        const a0 = -Math.PI / 2 - Math.PI / petals + (i * 2 * Math.PI) / petals;
        const aC1 = a0 + Math.PI / (petals * 3);
        const aC2 = a0 + (5 * Math.PI) / (petals * 3);
        const a1 = a0 + (2 * Math.PI) / petals;
        const x0 = cx + rValley * Math.cos(a0);
        const y0 = cy + rValley * Math.sin(a0);
        const c1x = cx + rCtrl * Math.cos(aC1);
        const c1y = cy + rCtrl * Math.sin(aC1);
        const c2x = cx + rCtrl * Math.cos(aC2);
        const c2y = cy + rCtrl * Math.sin(aC2);
        const x1 = cx + rValley * Math.cos(a1);
        const y1 = cy + rValley * Math.sin(a1);
        if (i === 0) cmds.push(`M ${fmt(x0)} ${fmt(y0)}`);
        cmds.push(`C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(x1)} ${fmt(y1)}`);
      }
      cmds.push('Z');
      return cmds.join(' ');
    },
    getDefaultHolePosition: (w, h, d) => {
      const r = Math.min(w, h) / 2;
      return {
        x: fmt(w / 2),
        y: fmt(Math.max(h * 0.18, h / 2 - r * 0.94 + d / 2 + 2.6)),
      };
    },
  },
  {
    id: 'hexagram',
    name: '六芒星形',
    description: '對稱六角星造型外框',
    getPath: (w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const rxO = w * 0.48;
      const ryO = h * 0.5;
      const rxI = rxO * 0.57;
      const ryI = ryO * 0.57;
      const pts: string[] = [];
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 6;
        const rx = i % 2 === 0 ? rxO : rxI;
        const ry = i % 2 === 0 ? ryO : ryI;
        pts.push(`${i === 0 ? 'M' : 'L'} ${fmt(cx + rx * Math.cos(a))} ${fmt(cy + ry * Math.sin(a))}`);
      }
      pts.push('Z');
      return pts.join(' ');
    },
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w / 2),
      y: fmt(Math.max(h * 0.24, d + 4.5)),
    }),
  },
  {
    id: 'tshirt',
    name: 'T恤形',
    description: '短袖上衣造型外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.35)} ${fmt(h * 0.05)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h * 0.16)}, ${fmt(w * 0.65)} ${fmt(h * 0.05)}`,
        `L ${fmt(w * 0.84)} ${fmt(h * 0.11)}`,
        `L ${fmt(w * 0.97)} ${fmt(h * 0.34)}`,
        `L ${fmt(w * 0.82)} ${fmt(h * 0.43)}`,
        `L ${fmt(w * 0.76)} ${fmt(h * 0.35)}`,
        `L ${fmt(w * 0.76)} ${fmt(h * 0.95)}`,
        `L ${fmt(w * 0.24)} ${fmt(h * 0.95)}`,
        `L ${fmt(w * 0.24)} ${fmt(h * 0.35)}`,
        `L ${fmt(w * 0.18)} ${fmt(h * 0.43)}`,
        `L ${fmt(w * 0.03)} ${fmt(h * 0.34)}`,
        `L ${fmt(w * 0.16)} ${fmt(h * 0.11)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.24, h * 0.14 + d / 2 + 2.2)),
    }),
  },
  {
    id: 'tank-top',
    name: '背心形',
    description: '無袖圓領背心造型外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.24)} ${fmt(h * 0.04)}`,
        `L ${fmt(w * 0.35)} ${fmt(h * 0.04)}`,
        `C ${fmt(w * 0.38)} ${fmt(h * 0.24)}, ${fmt(w * 0.62)} ${fmt(h * 0.24)}, ${fmt(w * 0.65)} ${fmt(h * 0.04)}`,
        `L ${fmt(w * 0.76)} ${fmt(h * 0.04)}`,
        `C ${fmt(w * 0.74)} ${fmt(h * 0.27)}, ${fmt(w * 0.8)} ${fmt(h * 0.36)}, ${fmt(w * 0.88)} ${fmt(h * 0.4)}`,
        `L ${fmt(w * 0.88)} ${fmt(h * 0.9)}`,
        `Q ${fmt(w * 0.88)} ${fmt(h * 0.96)}, ${fmt(w * 0.82)} ${fmt(h * 0.96)}`,
        `L ${fmt(w * 0.18)} ${fmt(h * 0.96)}`,
        `Q ${fmt(w * 0.12)} ${fmt(h * 0.96)}, ${fmt(w * 0.12)} ${fmt(h * 0.9)}`,
        `L ${fmt(w * 0.12)} ${fmt(h * 0.4)}`,
        `C ${fmt(w * 0.2)} ${fmt(h * 0.36)}, ${fmt(w * 0.26)} ${fmt(h * 0.27)}, ${fmt(w * 0.24)} ${fmt(h * 0.04)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.28, h * 0.19 + d / 2 + 2.2)),
    }),
  },
  {
    id: 'shorts',
    name: '短褲形',
    description: '可愛寬版短褲造型外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.18)} ${fmt(h * 0.04)}`,
        `L ${fmt(w * 0.82)} ${fmt(h * 0.04)}`,
        `C ${fmt(w * 0.88)} ${fmt(h * 0.35)}, ${fmt(w * 0.93)} ${fmt(h * 0.65)}, ${fmt(w * 0.95)} ${fmt(h * 0.88)}`,
        `Q ${fmt(w * 0.76)} ${fmt(h * 0.96)}, ${fmt(w * 0.57)} ${fmt(h * 0.93)}`,
        `L ${fmt(w * 0.5)} ${fmt(h * 0.68)}`,
        `L ${fmt(w * 0.43)} ${fmt(h * 0.93)}`,
        `Q ${fmt(w * 0.24)} ${fmt(h * 0.96)}, ${fmt(w * 0.05)} ${fmt(h * 0.88)}`,
        `C ${fmt(w * 0.07)} ${fmt(h * 0.65)}, ${fmt(w * 0.12)} ${fmt(h * 0.35)}, ${fmt(w * 0.18)} ${fmt(h * 0.04)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.14, h * 0.04 + d / 2 + 2.5)),
    }),
  },
  {
    id: 'rabbit',
    name: '可愛兔',
    description: '長耳圓臉可愛兔造型外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.31)} ${fmt(h * 0.33)}`,
        `C ${fmt(w * 0.28)} ${fmt(h * 0.12)}, ${fmt(w * 0.31)} ${fmt(h * 0.03)}, ${fmt(w * 0.39)} ${fmt(h * 0.03)}`,
        `C ${fmt(w * 0.46)} ${fmt(h * 0.03)}, ${fmt(w * 0.48)} ${fmt(h * 0.16)}, ${fmt(w * 0.48)} ${fmt(h * 0.29)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h * 0.28)}, ${fmt(w * 0.52)} ${fmt(h * 0.29)}`,
        `C ${fmt(w * 0.52)} ${fmt(h * 0.16)}, ${fmt(w * 0.54)} ${fmt(h * 0.03)}, ${fmt(w * 0.61)} ${fmt(h * 0.03)}`,
        `C ${fmt(w * 0.69)} ${fmt(h * 0.03)}, ${fmt(w * 0.72)} ${fmt(h * 0.12)}, ${fmt(w * 0.69)} ${fmt(h * 0.33)}`,
        `C ${fmt(w * 0.86)} ${fmt(h * 0.4)}, ${fmt(w * 0.92)} ${fmt(h * 0.58)}, ${fmt(w * 0.86)} ${fmt(h * 0.76)}`,
        `C ${fmt(w * 0.79)} ${fmt(h * 0.94)}, ${fmt(w * 0.21)} ${fmt(h * 0.94)}, ${fmt(w * 0.14)} ${fmt(h * 0.76)}`,
        `C ${fmt(w * 0.08)} ${fmt(h * 0.58)}, ${fmt(w * 0.14)} ${fmt(h * 0.4)}, ${fmt(w * 0.31)} ${fmt(h * 0.33)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.39, h * 0.29 + d / 2 + 2.2)),
    }),
  },
  {
    id: 'mouse-head',
    name: '鼠耳造型',
    description: '雙大圓耳呆萌鼠耳外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.36)} ${fmt(h * 0.3)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h * 0.27)}, ${fmt(w * 0.64)} ${fmt(h * 0.3)}`,
        `C ${fmt(w * 0.62)} ${fmt(h * 0.12)}, ${fmt(w * 0.76)} ${fmt(h * 0.02)}, ${fmt(w * 0.89)} ${fmt(h * 0.08)}`,
        `C ${fmt(w * 1.0)} ${fmt(h * 0.15)}, ${fmt(w * 0.98)} ${fmt(h * 0.38)}, ${fmt(w * 0.82)} ${fmt(h * 0.44)}`,
        `C ${fmt(w * 0.9)} ${fmt(h * 0.62)}, ${fmt(w * 0.84)} ${fmt(h * 0.84)}, ${fmt(w * 0.68)} ${fmt(h * 0.93)}`,
        `C ${fmt(w * 0.58)} ${fmt(h * 0.98)}, ${fmt(w * 0.42)} ${fmt(h * 0.98)}, ${fmt(w * 0.32)} ${fmt(h * 0.93)}`,
        `C ${fmt(w * 0.16)} ${fmt(h * 0.84)}, ${fmt(w * 0.1)} ${fmt(h * 0.62)}, ${fmt(w * 0.18)} ${fmt(h * 0.44)}`,
        `C ${fmt(w * 0.02)} ${fmt(h * 0.38)}, ${fmt(w * 0.0)} ${fmt(h * 0.15)}, ${fmt(w * 0.11)} ${fmt(h * 0.08)}`,
        `C ${fmt(w * 0.24)} ${fmt(h * 0.02)}, ${fmt(w * 0.38)} ${fmt(h * 0.12)}, ${fmt(w * 0.36)} ${fmt(h * 0.3)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.37, h * 0.28 + d / 2 + 2.2)),
    }),
  },
  {
    id: 'bone',
    name: '骨頭形',
    description: '圓潤可愛狗骨頭造型外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.26)} ${fmt(h * 0.31)}`,
        `L ${fmt(w * 0.74)} ${fmt(h * 0.31)}`,
        `C ${fmt(w * 0.78)} ${fmt(h * 0.14)}, ${fmt(w * 0.97)} ${fmt(h * 0.15)}, ${fmt(w * 0.97)} ${fmt(h * 0.34)}`,
        `C ${fmt(w * 0.97)} ${fmt(h * 0.43)}, ${fmt(w * 0.92)} ${fmt(h * 0.48)}, ${fmt(w * 0.89)} ${fmt(h * 0.5)}`,
        `C ${fmt(w * 0.92)} ${fmt(h * 0.52)}, ${fmt(w * 0.97)} ${fmt(h * 0.57)}, ${fmt(w * 0.97)} ${fmt(h * 0.66)}`,
        `C ${fmt(w * 0.97)} ${fmt(h * 0.85)}, ${fmt(w * 0.78)} ${fmt(h * 0.86)}, ${fmt(w * 0.74)} ${fmt(h * 0.69)}`,
        `L ${fmt(w * 0.26)} ${fmt(h * 0.69)}`,
        `C ${fmt(w * 0.22)} ${fmt(h * 0.86)}, ${fmt(w * 0.03)} ${fmt(h * 0.85)}, ${fmt(w * 0.03)} ${fmt(h * 0.66)}`,
        `C ${fmt(w * 0.03)} ${fmt(h * 0.57)}, ${fmt(w * 0.08)} ${fmt(h * 0.52)}, ${fmt(w * 0.11)} ${fmt(h * 0.5)}`,
        `C ${fmt(w * 0.08)} ${fmt(h * 0.48)}, ${fmt(w * 0.03)} ${fmt(h * 0.43)}, ${fmt(w * 0.03)} ${fmt(h * 0.34)}`,
        `C ${fmt(w * 0.03)} ${fmt(h * 0.15)}, ${fmt(w * 0.22)} ${fmt(h * 0.14)}, ${fmt(w * 0.26)} ${fmt(h * 0.31)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.4, h * 0.31 + d / 2 + 1.8)),
    }),
  },
  {
    id: 'gift-box',
    name: '禮物盒形',
    description: '頂部蝴蝶結裝飾禮物盒外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.1)} ${fmt(h * 0.25)}`,
        `L ${fmt(w * 0.27)} ${fmt(h * 0.25)}`,
        `C ${fmt(w * 0.22)} ${fmt(h * 0.1)}, ${fmt(w * 0.36)} ${fmt(h * 0.02)}, ${fmt(w * 0.5)} ${fmt(h * 0.17)}`,
        `C ${fmt(w * 0.64)} ${fmt(h * 0.02)}, ${fmt(w * 0.78)} ${fmt(h * 0.1)}, ${fmt(w * 0.73)} ${fmt(h * 0.25)}`,
        `L ${fmt(w * 0.9)} ${fmt(h * 0.25)}`,
        `L ${fmt(w * 0.9)} ${fmt(h * 0.96)}`,
        `L ${fmt(w * 0.1)} ${fmt(h * 0.96)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.34, h * 0.25 + d / 2 + 2.2)),
    }),
  },
  {
    id: 'ribbon-badge',
    name: '緞帶圓章',
    description: '圓形徽章搭配雙尾緞帶外框',
    getPath: (w, h) =>
      [
        `M ${fmt(w * 0.5)} ${fmt(h * 0.04)}`,
        `C ${fmt(w * 0.76)} ${fmt(h * 0.04)}, ${fmt(w * 0.9)} ${fmt(h * 0.2)}, ${fmt(w * 0.9)} ${fmt(h * 0.43)}`,
        `C ${fmt(w * 0.9)} ${fmt(h * 0.55)}, ${fmt(w * 0.85)} ${fmt(h * 0.65)}, ${fmt(w * 0.78)} ${fmt(h * 0.72)}`,
        `L ${fmt(w * 0.88)} ${fmt(h * 0.91)}`,
        `L ${fmt(w * 0.71)} ${fmt(h * 0.88)}`,
        `L ${fmt(w * 0.62)} ${fmt(h * 0.96)}`,
        `L ${fmt(w * 0.54)} ${fmt(h * 0.81)}`,
        `Q ${fmt(w * 0.5)} ${fmt(h * 0.82)}, ${fmt(w * 0.46)} ${fmt(h * 0.81)}`,
        `L ${fmt(w * 0.38)} ${fmt(h * 0.96)}`,
        `L ${fmt(w * 0.29)} ${fmt(h * 0.88)}`,
        `L ${fmt(w * 0.12)} ${fmt(h * 0.91)}`,
        `L ${fmt(w * 0.22)} ${fmt(h * 0.72)}`,
        `C ${fmt(w * 0.15)} ${fmt(h * 0.65)}, ${fmt(w * 0.1)} ${fmt(h * 0.55)}, ${fmt(w * 0.1)} ${fmt(h * 0.43)}`,
        `C ${fmt(w * 0.1)} ${fmt(h * 0.2)}, ${fmt(w * 0.24)} ${fmt(h * 0.04)}, ${fmt(w * 0.5)} ${fmt(h * 0.04)}`,
        'Z',
      ].join(' '),
    getDefaultHolePosition: (w, h, d) => ({
      x: fmt(w * 0.5),
      y: fmt(Math.max(h * 0.14, h * 0.04 + d / 2 + 2.5)),
    }),
  },
  {
    id: 'custom-bezier',
    name: '貝茲自訂外框',
    description: '使用貝茲繪圖筆自由繪製封閉切割路徑',
    isCustomTool: true,
    getPath: (w, h, _cornerRadius, customBezierPoints) =>
      buildBezierFramePath(customBezierPoints, w, h),
    getDefaultHolePosition: (w, _h, d) => ({
      x: fmt(w / 2),
      y: fmt(d / 2 + 3.5),
    }),
  },
];

export function getFrameDefinition(type: FrameType): FrameDefinition {
  return FRAMES.find((f) => f.id === type) ?? FRAMES[3];
}
