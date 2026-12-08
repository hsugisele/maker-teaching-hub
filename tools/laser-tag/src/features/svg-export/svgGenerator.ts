import { getFrameDefinition } from '../../data/frames';
import { getSymbolDefinition } from '../../data/symbols';
import type {
  KeychainProject,
  LayerKind,
  SvgExportOptions,
  SymbolObject,
  TextObject,
  TextPathReportItem,
} from '../../types/design';
import {
  analyzeTextObjectsForPathExport,
  getFontOption,
  loadTextFontChain,
  textToCenteredSvgPathLayers,
} from '../typography/fontLoader';
import { validateProject } from '../dimensions/validation';
import {
  IDENTITY_MATRIX,
  ellipseToPathData,
  flattenSvgMarkupToPaths,
  multiplyMatrices,
  normalizeAndTransformPath,
  pathDataToPolylines,
  polylinesToSvgPathData,
  primitiveToPathData,
  rotateMatrix,
  scaleMatrix,
  translateMatrix,
} from './svgPathNormalizer';

const fmt = (n: number) => {
  const rounded = Number(n.toFixed(3));
  return Object.is(rounded, -0) ? 0 : rounded;
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeAsciiId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '_');
  if (!cleaned) return fallback;
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `id_${cleaned}`;
}

export interface VectorPathItem {
  id: string;
  layer: LayerKind;
  d: string;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  fillRule?: string;
}

export interface KeychainVectorCollection {
  paths: VectorPathItem[];
  fallbackTexts: string[];
  validationErrors: string[];
  textReport: TextPathReportItem[];
  allTextsPathConverted: boolean;
}

function collectSymbolVectorItems(obj: SymbolObject, engraveColor: string): VectorPathItem[] {
  const baseId = sanitizeAsciiId(obj.id, 'symbol');

  if (obj.shape === 'custom-svg' && obj.customSvg) {
    const [vx, vy, vw, vh] = obj.customSvg.viewBox;
    const sx = obj.width / Math.max(vw, 0.01);
    const sy = obj.height / Math.max(vh, 0.01);
    const cx = vx + vw / 2;
    const cy = vy + vh / 2;
    const rootMatrix = multiplyMatrices(
      translateMatrix(obj.x, obj.y),
      multiplyMatrices(
        rotateMatrix(obj.rotation),
        multiplyMatrices(scaleMatrix(sx, sy), translateMatrix(-cx, -cy))
      )
    );

    const flattened = flattenSvgMarkupToPaths(obj.customSvg.innerSvg, rootMatrix, engraveColor);
    return flattened.map((item, idx) => ({
      id: flattened.length === 1 ? baseId : `${baseId}-${idx + 1}`,
      layer: 'ENGRAVE',
      d: item.d,
      fill: item.fill,
      stroke: item.stroke,
      strokeWidth: item.strokeWidth,
      fillRule: item.fillRule,
    }));
  }

  const def = getSymbolDefinition(obj.shape);
  const sx = obj.width / 100;
  const sy = obj.height / 100;
  const rootMatrix = multiplyMatrices(
    translateMatrix(obj.x, obj.y),
    multiplyMatrices(
      rotateMatrix(obj.rotation),
      multiplyMatrices(scaleMatrix(sx, sy), translateMatrix(-50, -50))
    )
  );

  const out: VectorPathItem[] = [];
  def.primitives.forEach((prim, idx) => {
    const d = primitiveToPathData(prim.tag, prim.attrs, rootMatrix);
    if (!d) return;

    const useFill = prim.forceFill ? true : prim.forceStroke ? false : obj.filled;
    out.push({
      id: def.primitives.length === 1 ? baseId : `${baseId}-${idx + 1}`,
      layer: 'ENGRAVE',
      d,
      fill: useFill ? engraveColor : 'none',
      stroke: useFill ? 'none' : engraveColor,
      strokeWidth: useFill ? undefined : Math.max(0.05, obj.strokeWidth),
    });
  });

  return out;
}

async function collectTextVectorItems(
  obj: TextObject,
  options: SvgExportOptions
): Promise<{ paths: VectorPathItem[]; fallbackSvg?: string; convertedToPath: boolean }> {
  const fontOpt = getFontOption(obj.fontId);
  const baseId = sanitizeAsciiId(obj.id, 'text');
  const fillAttr = obj.filled ? options.engraveColor : 'none';
  const strokeAttr = obj.filled ? 'none' : options.engraveColor;
  const strokeWidthAttr = obj.filled
    ? ''
    : ` stroke-width="${fmt(Math.max(0.05, obj.strokeWidth))}"`;

  if (options.convertTextToPath) {
    const { chain, missingChars } = await loadTextFontChain(
      obj.fontId,
      obj.bold,
      obj.italic,
      obj.content
    );
    if (chain.length > 0 && missingChars.length === 0) {
      const pathRes = textToCenteredSvgPathLayers(chain, obj);
      const sourceLayers = pathRes?.glyphLayers?.length ? pathRes.glyphLayers : pathRes?.layers;
      if (sourceLayers && sourceLayers.length > 0) {
        const textMatrix = multiplyMatrices(
          translateMatrix(obj.x, obj.y),
          rotateMatrix(obj.rotation)
        );
        const paths: VectorPathItem[] = [];

        sourceLayers.forEach((layer, idx) => {
          const worldD = normalizeAndTransformPath(layer.d, textMatrix);
          if (!worldD) return;
          const useSyntheticBold = layer.syntheticBold;
          const boldExtra = useSyntheticBold ? Math.max(0.14, obj.fontSize * 0.045) : 0;
          const hasStroke = useSyntheticBold || !obj.filled;
          paths.push({
            id: sourceLayers.length === 1 ? baseId : `${baseId}-${idx + 1}`,
            layer: 'ENGRAVE',
            d: worldD,
            fill: fillAttr,
            stroke: useSyntheticBold ? options.engraveColor : strokeAttr,
            strokeWidth: hasStroke
              ? Math.max(0.05, Math.max(boldExtra, (obj.filled ? 0 : obj.strokeWidth) + boldExtra * 0.65))
              : undefined,
          });
        });

        if (paths.length > 0) {
          return { paths, convertedToPath: true };
        }
      }
    }
  }

  // Fallback or deliberate <text> output
  const lines = obj.content.split(/\r?\n/);
  const lineHeight = obj.fontSize * (obj.lineHeight ?? 1.25);
  const letterSpacingVal = obj.letterSpacing ?? 0;
  const letterSpacingAttr =
    letterSpacingVal !== 0 ? ` letter-spacing="${fmt(letterSpacingVal)}"` : '';
  const totalHeight = (lines.length - 1) * lineHeight;
  const anchor = obj.align === 'left' ? 'start' : obj.align === 'right' ? 'end' : 'middle';
  const weightAttr = obj.bold ? ' font-weight="700"' : ' font-weight="400"';
  const styleAttr = obj.italic ? ' font-style="italic"' : '';
  const transform = `translate(${fmt(obj.x)}, ${fmt(obj.y)}) rotate(${fmt(obj.rotation)})`;

  const tspans = lines
    .map((line, i) => {
      const yOffset = fmt(-totalHeight / 2 + i * lineHeight);
      return `<tspan x="0" y="${yOffset}" dominant-baseline="central">${escapeXml(line || ' ')}</tspan>`;
    })
    .join('');

  return {
    paths: [],
    convertedToPath: false,
    fallbackSvg: `  <text id="${baseId}" transform="${transform}" font-family="${escapeXml(fontOpt.cssFamily)}" font-size="${fmt(obj.fontSize)}"${letterSpacingAttr}${weightAttr}${styleAttr} text-anchor="${anchor}" fill="${fillAttr}" stroke="${strokeAttr}"${strokeWidthAttr}>${tspans}</text>`,
  };
}

export async function collectKeychainVectorShapes(
  project: KeychainProject,
  options: SvgExportOptions
): Promise<KeychainVectorCollection> {
  const issues = validateProject(project);
  const blockingErrors = issues
    .filter((i) => i.severity === 'error')
    .map((i) => i.message);

  const texts = project.objects.filter((o): o is TextObject => o.type === 'text');
  const textReport = await analyzeTextObjectsForPathExport(texts);

  const paths: VectorPathItem[] = [];
  const fallbackTexts: string[] = [];
  let allTextsPathConverted = true;

  for (const obj of project.objects) {
    if (obj.type === 'symbol') {
      paths.push(...collectSymbolVectorItems(obj, options.engraveColor));
    } else if (obj.content.trim().length > 0) {
      const res = await collectTextVectorItems(obj, options);
      if (!res.convertedToPath) {
        allTextsPathConverted = false;
      }
      paths.push(...res.paths);
      if (res.fallbackSvg) {
        fallbackTexts.push(res.fallbackSvg);
      }
    }
  }

  const cutStroke = fmt(Math.max(0.05, options.cutStrokeWidthMm));

  if (project.hole.enabled) {
    const holeRadius = Math.max(0.1, project.hole.diameter / 2);
    const holePath = ellipseToPathData(project.hole.x, project.hole.y, holeRadius, holeRadius);
    paths.push({
      id: 'keychain-hole',
      layer: 'HOLE',
      d: holePath,
      fill: 'none',
      stroke: options.holeColor,
      strokeWidth: cutStroke,
    });
  }

  const frameDef = getFrameDefinition(project.frame.type);
  const rawFramePath = frameDef.getPath(
    project.width,
    project.height,
    project.frame.cornerRadius,
    project.frame.customBezierPoints
  );
  const framePath = normalizeAndTransformPath(rawFramePath, IDENTITY_MATRIX);
  paths.push({
    id: 'frame-outline',
    layer: 'CUT',
    d: framePath,
    fill: 'none',
    stroke: options.cutColor,
    strokeWidth: cutStroke,
  });

  return {
    paths,
    fallbackTexts,
    validationErrors: blockingErrors,
    textReport,
    allTextsPathConverted,
  };
}

export interface GeneratedSvgResult {
  svgString: string;
  validationErrors: string[];
  textReport: TextPathReportItem[];
  allTextsPathConverted: boolean;
}

export async function generateKeychainSvg(
  project: KeychainProject,
  options: SvgExportOptions
): Promise<GeneratedSvgResult> {
  const collection = await collectKeychainVectorShapes(project, options);
  const flattenPolylines = Boolean(options.flattenSvgToPolylines);
  const cutStroke = fmt(Math.max(0.05, options.cutStrokeWidthMm));

  const pathElements = collection.paths
    .map((item) => {
      const d = flattenPolylines
        ? polylinesToSvgPathData(pathDataToPolylines(item.d, 0.03))
        : item.d;
      if (!d) return '';

      if (flattenPolylines) {
        const strokeColor =
          item.stroke !== 'none'
            ? item.stroke
            : item.fill !== 'none'
            ? item.fill
            : options.engraveColor;
        const sw = item.strokeWidth ?? cutStroke;
        return `  <path id="${item.id}" d="${d}" fill="none" stroke="${strokeColor}" stroke-width="${fmt(sw)}" />`;
      }

      const attrs: string[] = [`id="${item.id}"`, `d="${d}"`, `fill="${item.fill}"`];
      if (item.fill !== 'none' && item.fillRule) {
        attrs.push(`fill-rule="${escapeXml(item.fillRule)}"`);
      }
      if (item.stroke !== 'none') {
        attrs.push(`stroke="${item.stroke}"`);
        attrs.push(`stroke-width="${fmt(item.strokeWidth ?? cutStroke)}"`);
        attrs.push(`stroke-linecap="round"`, `stroke-linejoin="round"`);
      }
      return `  <path ${attrs.join(' ')} />`;
    })
    .filter(Boolean);

  // Flat, ungrouped SVG 1.1 with Windows CRLF for maximum AutoLaser compatibility
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${fmt(project.width)}mm" height="${fmt(project.height)}mm" viewBox="0 0 ${fmt(project.width)} ${fmt(project.height)}">`,
    ...pathElements,
    ...collection.fallbackTexts,
    `</svg>`,
  ];

  const svgString = lines.join('\r\n') + '\r\n';

  return {
    svgString,
    validationErrors: collection.validationErrors,
    textReport: collection.textReport,
    allTextsPathConverted: collection.allTextsPathConverted,
  };
}

export function triggerSvgDownload(svgString: string, projectName: string): void {
  const safeName = projectName
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-');
  const fileName = `${safeName || 'keychain-design'}.svg`;
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
