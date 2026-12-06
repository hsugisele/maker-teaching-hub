import opentype, { type Font } from 'opentype.js';
import { BUILTIN_FONTS, type FontOption } from '../../data/fonts';
import type { TextObject, TextPathReportItem } from '../../types/design';

const parsedFontCache = new Map<string, Font>();
const loadingPromises = new Map<string, Promise<Font | null>>();
const customFontsRegistry = new Map<string, FontOption>();
const customFontBuffers = new Map<string, ArrayBuffer>();

function variantKey(fontId: string, bold: boolean, italic: boolean, isCjk = false): string {
  return `${fontId}::${isCjk ? 'cjk' : 'lat'}::${bold ? 'b' : 'n'}::${italic ? 'i' : 'n'}`;
}

function hasNonAsciiChars(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 127) return true;
  }
  return false;
}

export function getAllFonts(): FontOption[] {
  return [...BUILTIN_FONTS, ...Array.from(customFontsRegistry.values())];
}

export function getFontOption(fontId: string): FontOption {
  return (
    customFontsRegistry.get(fontId) ??
    BUILTIN_FONTS.find((f) => f.id === fontId) ??
    BUILTIN_FONTS[0]
  );
}

export interface LoadedFontResult {
  font: Font | null;
  hasNativeBold: boolean;
  hasNativeItalic: boolean;
}

function getFontVariantMeta(
  font: FontOption,
  bold: boolean,
  italic: boolean,
  useCjk: boolean
): { url: string; hasNativeBold: boolean; hasNativeItalic: boolean } {
  if (useCjk && font.cjkTtfUrls) {
    if (bold && font.cjkTtfUrls.bold) {
      return {
        url: font.cjkTtfUrls.bold,
        hasNativeBold: true,
        hasNativeItalic: false,
      };
    }
    return {
      url: font.cjkTtfUrls.normal,
      hasNativeBold: false,
      hasNativeItalic: false,
    };
  }

  if (bold && italic && font.woffUrls.boldItalic) {
    return {
      url: font.woffUrls.boldItalic,
      hasNativeBold: true,
      hasNativeItalic: true,
    };
  }
  if (bold && font.woffUrls.bold) {
    return {
      url: font.woffUrls.bold,
      hasNativeBold: true,
      hasNativeItalic: false,
    };
  }
  if (italic && font.woffUrls.italic) {
    return {
      url: font.woffUrls.italic,
      hasNativeBold: false,
      hasNativeItalic: true,
    };
  }
  return {
    url: font.woffUrls.normal,
    hasNativeBold: false,
    hasNativeItalic: false,
  };
}

export async function loadOpenTypeFontWithMeta(
  fontId: string,
  bold: boolean,
  italic: boolean,
  preferCjk = false
): Promise<LoadedFontResult> {
  const fontOpt = getFontOption(fontId);

  // Check custom font buffer first
  if (fontOpt.isCustom) {
    const cached = parsedFontCache.get(fontId);
    if (cached) {
      return { font: cached, hasNativeBold: false, hasNativeItalic: false };
    }
    const buf = customFontBuffers.get(fontId);
    if (buf) {
      try {
        const parsed = opentype.parse(buf.slice(0));
        parsedFontCache.set(fontId, parsed);
        return { font: parsed, hasNativeBold: false, hasNativeItalic: false };
      } catch {
        return { font: null, hasNativeBold: false, hasNativeItalic: false };
      }
    }
    return { font: null, hasNativeBold: false, hasNativeItalic: false };
  }

  const useCjk = Boolean(preferCjk && fontOpt.cjkTtfUrls);
  const meta = getFontVariantMeta(fontOpt, bold, italic, useCjk);
  const key = variantKey(fontOpt.id, meta.hasNativeBold, meta.hasNativeItalic, useCjk);

  if (parsedFontCache.has(key)) {
    return {
      font: parsedFontCache.get(key) ?? null,
      hasNativeBold: meta.hasNativeBold,
      hasNativeItalic: meta.hasNativeItalic,
    };
  }

  let promise = loadingPromises.get(key);
  if (!promise) {
    promise = (async () => {
      try {
        const response = await fetch(meta.url);
        if (!response.ok) return null;
        const buffer = await response.arrayBuffer();
        const font = opentype.parse(buffer);
        parsedFontCache.set(key, font);
        return font;
      } catch {
        return null;
      } finally {
        loadingPromises.delete(key);
      }
    })();
    loadingPromises.set(key, promise);
  }

  const font = await promise;
  return {
    font,
    hasNativeBold: meta.hasNativeBold,
    hasNativeItalic: meta.hasNativeItalic,
  };
}

export async function loadOpenTypeFont(
  fontId: string,
  bold: boolean,
  italic: boolean,
  preferCjk = false
): Promise<Font | null> {
  const res = await loadOpenTypeFontWithMeta(fontId, bold, italic, preferCjk);
  return res.font;
}

export async function preloadBuiltinFonts(): Promise<void> {
  await Promise.all(BUILTIN_FONTS.map((f) => loadOpenTypeFont(f.id, false, false, false)));
}

/**
 * Registers a user-provided .ttf, .otf, or .woff font file for both browser CSS preview and opentype.js vector export.
 */
export async function registerCustomFontFile(file: File): Promise<FontOption> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!ext || !['ttf', 'otf', 'woff'].includes(ext)) {
    throw new Error('僅支援 .ttf、.otf 或 .woff 格式的字型檔（不支援 .woff2）。');
  }

  const buffer = await file.arrayBuffer();
  let parsed: Font;
  try {
    parsed = opentype.parse(buffer.slice(0));
  } catch {
    throw new Error('無法解析此字型檔案，請確認檔案未損毀且為有效的 TTF / OTF / WOFF 字型。');
  }

  const baseName = file.name.replace(/\.(ttf|otf|woff)$/i, '');
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const familyName = `KeychainCustom_${id}`;

  if (typeof FontFace !== 'undefined') {
    try {
      const face = new FontFace(familyName, buffer.slice(0));
      const loadedFace = await face.load();
      document.fonts.add(loadedFace);
    } catch {
      // Browser FontFace fallback
    }
  }

  const supportsCjk =
    parsed.charToGlyph('中').index !== 0 || parsed.charToGlyph('的').index !== 0;

  const option: FontOption = {
    id,
    name: `${baseName}（自訂）`,
    categoryLabel: supportsCjk ? '自訂字型（支援中文）' : '自訂字型（英數）',
    cssFamily: `"${familyName}", "Noto Sans TC", sans-serif`,
    licenseNote: '使用者自行匯入字型檔',
    isCustom: true,
    supportsBuiltInCjkPath: supportsCjk,
    woffUrls: { normal: '' },
  };

  customFontsRegistry.set(id, option);
  customFontBuffers.set(id, buffer);
  parsedFontCache.set(id, parsed);

  return option;
}

export function checkTextGlyphSupport(
  font: Font | null,
  content: string
): { supported: boolean; missingChars: string[] } {
  if (!font) {
    return {
      supported: false,
      missingChars: Array.from(new Set(content.replace(/\s/g, '').split(''))),
    };
  }
  const missing = new Set<string>();
  for (const ch of content) {
    if (/\s/.test(ch)) continue;
    const glyph = font.charToGlyph(ch);
    if (!glyph || glyph.index === 0) {
      missing.add(ch);
    }
  }
  return {
    supported: missing.size === 0,
    missingChars: Array.from(missing),
  };
}

export async function analyzeTextObjectsForPathExport(
  texts: TextObject[]
): Promise<TextPathReportItem[]> {
  return Promise.all(
    texts.map(async (t) => {
      const fontOpt = getFontOption(t.fontId);
      const needsCjk = hasNonAsciiChars(t.content);
      const font = await loadOpenTypeFont(t.fontId, t.bold, t.italic, needsCjk);
      const trimmed = t.content.trim();
      if (!trimmed) {
        return {
          objectId: t.id,
          content: t.content,
          fontName: fontOpt.name,
          canConvertToPath: false,
          missingChars: [],
          reason: '文字內容為空白',
        };
      }
      if (!font) {
        return {
          objectId: t.id,
          content: t.content,
          fontName: fontOpt.name,
          canConvertToPath: false,
          missingChars: [],
          reason: needsCjk
            ? '繁中向量字型檔載入失敗（請檢查網路或改用自訂字型）'
            : '向量字型檔尚未載入完成',
        };
      }
      const coverage = checkTextGlyphSupport(font, t.content);
      if (!coverage.supported) {
        return {
          objectId: t.id,
          content: t.content,
          fontName: fontOpt.name,
          canConvertToPath: false,
          missingChars: coverage.missingChars,
          reason: `目前向量字型缺少字元：${coverage.missingChars.slice(0, 6).join('、')}${coverage.missingChars.length > 6 ? '…' : ''}`,
        };
      }
      return {
        objectId: t.id,
        content: t.content,
        fontName: fontOpt.name,
        canConvertToPath: true,
        missingChars: [],
      };
    })
  );
}

const SYNTHETIC_ITALIC_SLANT = 0.2125;

function measureLineWidthWithSpacing(
  font: Font,
  line: string,
  fontSize: number,
  letterSpacingMm: number
): number {
  if (line.length === 0) return 0;
  const glyphs = font.stringToGlyphs(line);
  const scale = fontSize / (font.unitsPerEm || 1000);
  let width = 0;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    width += (g.advanceWidth ?? 0) * scale;
    if (i > 0) {
      let kern = 0;
      try {
        kern = font.getKerningValue(glyphs[i - 1], g) || 0;
      } catch {
        kern = 0;
      }
      width += kern * scale + letterSpacingMm;
    }
  }
  return Math.max(0, width);
}

/**
 * Generates an SVG path `d` string centered around (0, 0) in mm coordinates.
 * Returns null if any non-whitespace character is missing from the opentype font.
 */
export function textToCenteredSvgPathData(
  font: Font,
  textObj: TextObject,
  options?: { syntheticItalic?: boolean }
): { d: string; width: number; height: number } | null {
  try {
    const lines = textObj.content.split(/\r?\n/);
    const coverage = checkTextGlyphSupport(font, textObj.content);
    if (!coverage.supported) {
      return null;
    }

    const unitsPerEm = font.unitsPerEm || 1000;
    const fontSize = textObj.fontSize;
    const lineHeightMult = textObj.lineHeight ?? 1.25;
    const letterSpacingMm = textObj.letterSpacing ?? 0;
    const lineHeight = fontSize * lineHeightMult;
    const scale = fontSize / unitsPerEm;
    const ascender = (Number.isFinite(font.ascender) ? font.ascender : unitsPerEm * 0.8) * scale;
    const descender = (Number.isFinite(font.descender) ? font.descender : -unitsPerEm * 0.2) * scale;

    const lineWidths = lines.map((line) =>
      measureLineWidthWithSpacing(font, line, fontSize, letterSpacingMm)
    );
    const maxWidth = Math.max(...lineWidths, 0.1);
    const totalHeight = (lines.length - 1) * lineHeight + (ascender - descender);

    const firstBaselineY = -totalHeight / 2 + ascender;
    const combinedPath = new opentype.Path();

    lines.forEach((line, idx) => {
      const lw = lineWidths[idx];
      let startX = -lw / 2;
      if (textObj.align === 'left') {
        startX = -maxWidth / 2;
      } else if (textObj.align === 'right') {
        startX = maxWidth / 2 - lw;
      }
      const baselineY = firstBaselineY + idx * lineHeight;
      const glyphs = font.stringToGlyphs(line);
      let cursorX = startX;
      for (let i = 0; i < glyphs.length; i++) {
        const g = glyphs[i];
        if (i > 0) {
          let kern = 0;
          try {
            kern = font.getKerningValue(glyphs[i - 1], g) || 0;
          } catch {
            kern = 0;
          }
          cursorX += kern * scale + letterSpacingMm;
        }
        const gPath = g.getPath(cursorX, baselineY, fontSize);
        combinedPath.extend(gPath);
        cursorX += (g.advanceWidth ?? 0) * scale;
      }
    });

    if (options?.syntheticItalic) {
      for (const cmd of combinedPath.commands) {
        if ('x' in cmd && 'y' in cmd && typeof cmd.x === 'number' && typeof cmd.y === 'number') {
          cmd.x = cmd.x - cmd.y * SYNTHETIC_ITALIC_SLANT;
        }
        if ('x1' in cmd && 'y1' in cmd && typeof cmd.x1 === 'number' && typeof cmd.y1 === 'number') {
          cmd.x1 = cmd.x1 - cmd.y1 * SYNTHETIC_ITALIC_SLANT;
        }
        if ('x2' in cmd && 'y2' in cmd && typeof cmd.x2 === 'number' && typeof cmd.y2 === 'number') {
          cmd.x2 = cmd.x2 - cmd.y2 * SYNTHETIC_ITALIC_SLANT;
        }
      }
    }

    const d = combinedPath.toPathData(3);
    if (!d || d.trim().length === 0) {
      return null;
    }

    const bbox = combinedPath.getBoundingBox();
    if (
      !Number.isFinite(bbox.x1) ||
      !Number.isFinite(bbox.x2) ||
      !Number.isFinite(bbox.y1) ||
      !Number.isFinite(bbox.y2)
    ) {
      return null;
    }
    return {
      d,
      width: Math.max(0.5, bbox.x2 - bbox.x1),
      height: Math.max(0.5, bbox.y2 - bbox.y1),
    };
  } catch {
    return null;
  }
}

let measureCanvas: HTMLCanvasElement | null = null;

export function measureTextBoxMm(textObj: TextObject): { width: number; height: number } {
  const lines = textObj.content.split(/\r?\n/);
  const nonEmptyLines = lines.map((l) => (l.length === 0 ? ' ' : l));
  const fontOpt = getFontOption(textObj.fontId);
  const lineHeight = textObj.fontSize * (textObj.lineHeight ?? 1.25);
  const letterSpacingMm = textObj.letterSpacing ?? 0;
  const needsCjk = hasNonAsciiChars(textObj.content);

  const useCjk = needsCjk && Boolean(fontOpt.cjkTtfUrls);
  const meta = fontOpt.isCustom
    ? { hasNativeBold: false, hasNativeItalic: false }
    : getFontVariantMeta(fontOpt, textObj.bold, textObj.italic, useCjk);

  const key = fontOpt.isCustom
    ? fontOpt.id
    : variantKey(fontOpt.id, meta.hasNativeBold, meta.hasNativeItalic, useCjk);
  const cachedFont = parsedFontCache.get(key) ?? parsedFontCache.get(fontOpt.id);
  if (cachedFont && checkTextGlyphSupport(cachedFont, textObj.content).supported) {
    const pathRes = textToCenteredSvgPathData(cachedFont, textObj, {
      syntheticItalic: textObj.italic && !meta.hasNativeItalic,
    });
    if (pathRes) {
      const syntheticBoldPad = textObj.bold && !meta.hasNativeBold ? textObj.fontSize * 0.08 : 0;
      return {
        width: Math.max(2, pathRes.width + 0.6 + syntheticBoldPad),
        height: Math.max(2, pathRes.height + 0.6 + syntheticBoldPad),
      };
    }
  }

  if (typeof document !== 'undefined') {
    if (!measureCanvas) {
      measureCanvas = document.createElement('canvas');
    }
    const ctx = measureCanvas.getContext('2d');
    if (ctx) {
      const pxScale = 10;
      const pxFontSize = textObj.fontSize * pxScale;
      const weight = textObj.bold ? '700' : '400';
      const style = textObj.italic ? 'italic' : 'normal';
      ctx.font = `${style} ${weight} ${pxFontSize}px ${fontOpt.cssFamily}`;

      let maxWidthMm = 0;
      for (const line of nonEmptyLines) {
        const m = ctx.measureText(line);
        const extraSpacing = Math.max(0, line.length - 1) * letterSpacingMm;
        maxWidthMm = Math.max(maxWidthMm, m.width / pxScale + extraSpacing);
      }
      const italicOverhang = textObj.italic ? textObj.fontSize * 0.22 : 0;
      const boldExtra = textObj.bold ? textObj.fontSize * 0.06 : 0;
      const widthMm = Math.max(2, maxWidthMm + 0.8 + italicOverhang + boldExtra);
      const heightMm = Math.max(2, nonEmptyLines.length * lineHeight);
      return { width: widthMm, height: heightMm };
    }
  }

  const maxChars = Math.max(...nonEmptyLines.map((l) => l.length), 1);
  return {
    width: Math.max(2, maxChars * textObj.fontSize * 0.7 + Math.max(0, maxChars - 1) * letterSpacingMm),
    height: Math.max(2, nonEmptyLines.length * lineHeight),
  };
}
