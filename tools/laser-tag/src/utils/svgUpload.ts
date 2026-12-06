import type { CustomSymbolAsset } from '../types/design';

const CUSTOM_SYMBOLS_STORAGE_KEY = 'keychain_studio_custom_symbols_v1';

const ALLOWED_SVG_TAGS = new Set([
  'g',
  'path',
  'circle',
  'rect',
  'polygon',
  'polyline',
  'line',
  'ellipse',
]);

const ALLOWED_ATTRS = new Set([
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
  'transform',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'fill-rule',
  'clip-rule',
  'opacity',
]);

function parseNumericLength(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/(px|mm|cm|pt|em|rem)$/i, '');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function sanitizeNode(node: Element): Element | null {
  const tag = node.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(tag)) {
    return null;
  }

  const svgNS = 'http://www.w3.org/2000/svg';
  const cleanEl = document.createElementNS(svgNS, tag);

  for (const attr of Array.from(node.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on') || name === 'style') continue;
    if (!ALLOWED_ATTRS.has(name)) continue;

    let val = attr.value.trim();
    if (name === 'fill' || name === 'stroke') {
      const lower = val.toLowerCase();
      if (lower !== 'none' && lower !== 'transparent') {
        val = 'currentColor';
      }
    }
    cleanEl.setAttribute(attr.name, val);
  }

  // If element is a drawable leaf with neither fill nor stroke specified, default fill to currentColor
  if (tag !== 'g' && !cleanEl.hasAttribute('fill') && !cleanEl.hasAttribute('stroke')) {
    cleanEl.setAttribute('fill', 'currentColor');
  }

  for (const child of Array.from(node.children)) {
    const sanitizedChild = sanitizeNode(child);
    if (sanitizedChild) {
      cleanEl.appendChild(sanitizedChild);
    }
  }

  return cleanEl;
}

export async function parseUploadedSvgFile(file: File): Promise<CustomSymbolAsset> {
  const isSvgExt = file.name.toLowerCase().endsWith('.svg');
  const isSvgMime = file.type === 'image/svg+xml' || file.type === '';
  if (!isSvgExt && !isSvgMime) {
    throw new Error('請上傳 .svg 向量檔案。');
  }

  const rawText = await file.text();
  if (!rawText.trim()) {
    throw new Error('SVG 檔案內容為空白。');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('無法解析此 SVG 檔案，請確認 XML 語法正確。');
  }

  const svgRoot = doc.documentElement;
  if (!svgRoot || svgRoot.tagName.toLowerCase() !== 'svg') {
    throw new Error('檔案根元素不是有效的 <svg>。');
  }

  // Determine viewBox
  let viewBox: [number, number, number, number] = [0, 0, 100, 100];
  const vbAttr = svgRoot.getAttribute('viewBox');
  if (vbAttr) {
    const parts = vbAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
      viewBox = [parts[0], parts[1], parts[2], parts[3]];
    }
  } else {
    const w = parseNumericLength(svgRoot.getAttribute('width'));
    const h = parseNumericLength(svgRoot.getAttribute('height'));
    if (w && h) {
      viewBox = [0, 0, w, h];
    }
  }

  const serializer = new XMLSerializer();
  const innerParts: string[] = [];

  for (const child of Array.from(svgRoot.children)) {
    const clean = sanitizeNode(child);
    if (clean) {
      innerParts.push(serializer.serializeToString(clean));
    }
  }

  const innerSvg = innerParts.join('');
  if (!innerSvg.trim()) {
    throw new Error(
      '此 SVG 中未找到可雕刻的向量圖形路徑（不支援僅含點陣圖片的 SVG）。'
    );
  }

  const vbW = viewBox[2];
  const vbH = viewBox[3];
  const maxDefaultMm = 12;
  const aspect = vbW / vbH;
  const defaultWidthMm =
    aspect >= 1 ? maxDefaultMm : Number((maxDefaultMm * aspect).toFixed(2));
  const defaultHeightMm =
    aspect >= 1 ? Number((maxDefaultMm / aspect).toFixed(2)) : maxDefaultMm;

  const baseName = file.name.replace(/\.svg$/i, '').slice(0, 24) || '自訂圖案';

  return {
    id: `custom-svg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: baseName,
    viewBox,
    innerSvg,
    defaultWidthMm: Math.max(3, defaultWidthMm),
    defaultHeightMm: Math.max(3, defaultHeightMm),
    createdAt: Date.now(),
  };
}

export function loadCustomSymbolsFromStorage(): CustomSymbolAsset[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_SYMBOLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomSymbolAsset =>
        Boolean(item && typeof item.id === 'string' && typeof item.innerSvg === 'string' && Array.isArray(item.viewBox))
    );
  } catch {
    return [];
  }
}

export function saveCustomSymbolsToStorage(assets: CustomSymbolAsset[]): void {
  try {
    window.localStorage.setItem(CUSTOM_SYMBOLS_STORAGE_KEY, JSON.stringify(assets));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
