import { getFrameDefinition } from '../../data/frames';
import { getSymbolDefinition, type SymbolPrimitive } from '../../data/symbols';
import type {
  KeychainProject,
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

const fmt = (n: number) => Number(n.toFixed(3));

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderSymbolPrimitiveToSvg(
  prim: SymbolPrimitive,
  obj: SymbolObject,
  engraveColor: string
): string {
  // Symbol lives in 0..100 space, scaled to obj.width x obj.height.
  // Compute stroke-width in normalized 0..100 space so physical stroke matches obj.strokeWidth mm.
  const avgScale = (obj.width + obj.height) / 200;
  const strokeInNorm = fmt(obj.strokeWidth / Math.max(avgScale, 0.01));

  const useFill = prim.forceFill ? true : prim.forceStroke ? false : obj.filled;
  const fillAttr = useFill ? engraveColor : 'none';
  const strokeAttr = useFill ? 'none' : engraveColor;
  const strokeWidthAttr = useFill ? '0' : `${strokeInNorm}`;

  const attrsStr = Object.entries(prim.attrs)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');

  return `      <${prim.tag} ${attrsStr} fill="${fillAttr}" stroke="${strokeAttr}" stroke-width="${strokeWidthAttr}" stroke-linecap="round" stroke-linejoin="round" />`;
}

function symbolObjectToSvgGroup(obj: SymbolObject, engraveColor: string): string {
  if (obj.shape === 'custom-svg' && obj.customSvg) {
    const [vx, vy, vw, vh] = obj.customSvg.viewBox;
    const sx = fmt(obj.width / Math.max(vw, 0.01));
    const sy = fmt(obj.height / Math.max(vh, 0.01));
    const cx = fmt(vx + vw / 2);
    const cy = fmt(vy + vh / 2);
    const transform = `translate(${fmt(obj.x)}, ${fmt(obj.y)}) rotate(${fmt(obj.rotation)}) scale(${sx}, ${sy}) translate(${-cx}, ${-cy})`;
    const coloredInner = obj.customSvg.innerSvg.replace(/currentColor/g, engraveColor);
    return `    <g id="${escapeXml(obj.id)}" data-symbol="${escapeXml(obj.customSvg.name)}" transform="${transform}" color="${engraveColor}">\n      ${coloredInner}\n    </g>`;
  }

  const def = getSymbolDefinition(obj.shape);
  const sx = fmt(obj.width / 100);
  const sy = fmt(obj.height / 100);
  const transform = `translate(${fmt(obj.x)}, ${fmt(obj.y)}) rotate(${fmt(obj.rotation)}) scale(${sx}, ${sy}) translate(-50, -50)`;
  const children = def.primitives
    .map((p) => renderSymbolPrimitiveToSvg(p, obj, engraveColor))
    .join('\n');

  return `    <g id="${escapeXml(obj.id)}" data-symbol="${escapeXml(obj.shape)}" transform="${transform}">\n${children}\n    </g>`;
}

async function textObjectToSvgElement(
  obj: TextObject,
  options: SvgExportOptions
): Promise<{ svg: string; convertedToPath: boolean; warning?: string }> {
  const fontOpt = getFontOption(obj.fontId);
  const fillAttr = obj.filled ? options.engraveColor : 'none';
  const strokeAttr = obj.filled ? 'none' : options.engraveColor;
  const strokeWidthAttr = obj.filled ? '' : ` stroke-width="${fmt(obj.strokeWidth)}"`;
  const transform = `translate(${fmt(obj.x)}, ${fmt(obj.y)}) rotate(${fmt(obj.rotation)})`;

  if (options.convertTextToPath) {
    const { chain, missingChars } = await loadTextFontChain(
      obj.fontId,
      obj.bold,
      obj.italic,
      obj.content
    );
    if (chain.length > 0 && missingChars.length === 0) {
      const pathRes = textToCenteredSvgPathLayers(chain, obj);
      if (pathRes && pathRes.layers.length > 0) {
        const pathsMarkup = pathRes.layers
          .map((layer) => {
            const useSyntheticBold = layer.syntheticBold;
            const pathStrokeAttr = useSyntheticBold
              ? options.engraveColor
              : strokeAttr;
            const boldExtra = useSyntheticBold ? Math.max(0.14, obj.fontSize * 0.045) : 0;
            const pathStrokeWidthAttr =
              useSyntheticBold || !obj.filled
                ? ` stroke-width="${fmt(Math.max(boldExtra, (obj.filled ? 0 : obj.strokeWidth) + boldExtra * 0.65))}" stroke-linejoin="round" stroke-linecap="round"`
                : '';
            return `      <path d="${layer.d}" fill="${fillAttr}" stroke="${pathStrokeAttr}"${pathStrokeWidthAttr} />`;
          })
          .join('\n');

        return {
          convertedToPath: true,
          svg: `    <g id="${escapeXml(obj.id)}" data-text="${escapeXml(obj.content)}" transform="${transform}">\n${pathsMarkup}\n    </g>`,
        };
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

  const tspans = lines
    .map((line, i) => {
      const yOffset = fmt(-totalHeight / 2 + i * lineHeight);
      return `<tspan x="0" y="${yOffset}" dominant-baseline="central">${escapeXml(line || ' ')}</tspan>`;
    })
    .join('');

  return {
    convertedToPath: false,
    svg: `    <text id="${escapeXml(obj.id)}" transform="${transform}" font-family="${escapeXml(fontOpt.cssFamily)}" font-size="${fmt(obj.fontSize)}"${letterSpacingAttr}${weightAttr}${styleAttr} text-anchor="${anchor}" fill="${fillAttr}" stroke="${strokeAttr}"${strokeWidthAttr}>${tspans}</text>`,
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
  const issues = validateProject(project);
  const blockingErrors = issues
    .filter((i) => i.severity === 'error')
    .map((i) => i.message);

  const texts = project.objects.filter((o): o is TextObject => o.type === 'text');
  const textReport = await analyzeTextObjectsForPathExport(texts);

  const frameDef = getFrameDefinition(project.frame.type);
  const framePath = frameDef.getPath(
    project.width,
    project.height,
    project.frame.cornerRadius,
    project.frame.customBezierPoints
  );

  const engraveElements: string[] = [];
  let allTextsPathConverted = true;

  for (const obj of project.objects) {
    if (obj.type === 'symbol') {
      engraveElements.push(symbolObjectToSvgGroup(obj, options.engraveColor));
    } else if (obj.content.trim().length > 0) {
      const res = await textObjectToSvgElement(obj, options);
      if (!res.convertedToPath) {
        allTextsPathConverted = false;
      }
      engraveElements.push(res.svg);
    }
  }

  const holeGroup = project.hole.enabled
    ? `  <g id="HOLE" data-layer="HOLE" fill="none" stroke="${options.holeColor}" stroke-width="${fmt(options.cutStrokeWidthMm)}">\n    <circle cx="${fmt(project.hole.x)}" cy="${fmt(project.hole.y)}" r="${fmt(project.hole.diameter / 2)}" />\n  </g>`
    : `  <g id="HOLE" data-layer="HOLE"></g>`;

  const svgString = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(project.width)}mm" height="${fmt(project.height)}mm" viewBox="0 0 ${fmt(project.width)} ${fmt(project.height)}">`,
    `  <!-- Keychain Designer Studio | 1 unit = 1 mm | Layers: CUT, HOLE, ENGRAVE -->`,
    `  <g id="ENGRAVE" data-layer="ENGRAVE">`,
    ...engraveElements,
    `  </g>`,
    holeGroup,
    `  <g id="CUT" data-layer="CUT" fill="none" stroke="${options.cutColor}" stroke-width="${fmt(options.cutStrokeWidthMm)}">`,
    `    <path id="frame-outline" d="${framePath}" />`,
    `  </g>`,
    `</svg>`,
  ].join('\n');

  return {
    svgString,
    validationErrors: blockingErrors,
    textReport,
    allTextsPathConverted,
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
