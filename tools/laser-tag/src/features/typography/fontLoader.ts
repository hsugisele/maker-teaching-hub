import opentype, { type Font, type Glyph, type Path as OpenTypePath } from 'opentype.js';
import { BUILTIN_FONTS, type FontOption } from '../../data/fonts';
import type { DesignObject, TextObject, TextPathReportItem } from '../../types/design';

const parsedFontCache = new Map<string, Font>();
const loadingPromises = new Map<string, Promise<Font | null>>();
const customFontsRegistry = new Map<string, FontOption>();
const customFontBuffers = new Map<string, ArrayBuffer>();

const INTERNAL_FALLBACK_FONTS: Record<string, FontOption> = {
  __tw_kai__: {
    id: '__tw_kai__',
    name: 'TW-Kai 全字庫正楷',
    categoryLabel: 'TW-Kai',
    cssFamily: '"TW-Kai", "TW-MOE-Std-Kai CDN", serif',
    licenseNote: 'CC BY-ND 3.0 TW / Open Government Data',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: { normal: '' },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/npm/@fontpkg/tw-moe-std-kai@4.0.0/edukai-4.0.ttf',
        'https://cdn.jsdelivr.net/npm/@fontpkg/tw-kai@98.1.0/%E5%8F%B0%E6%B9%BE%E5%85%A8%E5%AD%97%E5%BA%93%E6%AD%A3%E6%A5%B7%E4%BD%93.ttf',
      ],
    },
  },
  __cwtexyuan__: {
    id: '__cwtexyuan__',
    name: 'cwTeXQYuan 圓體',
    categoryLabel: 'cwTeXQYuan',
    cssFamily: '"cwTeXQYuan CDN", ui-rounded, sans-serif',
    licenseNote: 'SIL OFL 1.1',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: { normal: '' },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/l10n-tw/cwtex-q-fonts-TTFs@master/ttf/cwTeXQYuan-Medium.ttf',
      ],
    },
  },
  __wenkai_mono__: {
    id: '__wenkai_mono__',
    name: 'LXGW WenKai Mono TC 等寬中文',
    categoryLabel: 'LXGW WenKai Mono TC',
    cssFamily: '"LXGW WenKai Mono TC CDN", monospace',
    licenseNote: 'SIL OFL 1.1',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: { normal: '' },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/lxgw/LxgwWenKaiTC@main/fonts/TTF/LXGWWenKaiMonoTC-Regular.ttf',
      ],
    },
  },
};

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
    INTERNAL_FALLBACK_FONTS[fontId] ??
    BUILTIN_FONTS[0]
  );
}

export interface LoadedFontResult {
  font: Font | null;
  hasNativeBold: boolean;
  hasNativeItalic: boolean;
}

export interface LoadedFontEntry {
  fontId: string;
  font: Font;
  hasNativeBold: boolean;
  hasNativeItalic: boolean;
}

export interface TextFontChainResult {
  chain: LoadedFontEntry[];
  missingChars: string[];
}

export interface SvgPathLayer {
  d: string;
  syntheticBold: boolean;
}

function toUrlList(src: string | string[] | undefined): string[] {
  if (!src) return [];
  return Array.isArray(src) ? src.filter(Boolean) : [src];
}

function getFontVariantMeta(
  font: FontOption,
  bold: boolean,
  italic: boolean,
  useCjk: boolean
): { urls: string[]; hasNativeBold: boolean; hasNativeItalic: boolean } {
  if (useCjk && font.cjkTtfUrls) {
    if (bold && font.cjkTtfUrls.bold) {
      return {
        urls: toUrlList(font.cjkTtfUrls.bold),
        hasNativeBold: true,
        hasNativeItalic: false,
      };
    }
    return {
      urls: toUrlList(font.cjkTtfUrls.normal),
      hasNativeBold: false,
      hasNativeItalic: false,
    };
  }

  if (bold && italic && font.woffUrls.boldItalic) {
    return {
      urls: [font.woffUrls.boldItalic],
      hasNativeBold: true,
      hasNativeItalic: true,
    };
  }
  if (bold && font.woffUrls.bold) {
    return {
      urls: [font.woffUrls.bold],
      hasNativeBold: true,
      hasNativeItalic: false,
    };
  }
  if (italic && font.woffUrls.italic) {
    return {
      urls: [font.woffUrls.italic],
      hasNativeBold: false,
      hasNativeItalic: true,
    };
  }
  return {
    urls: toUrlList(font.woffUrls.normal),
    hasNativeBold: false,
    hasNativeItalic: false,
  };
}

async function fetchAndParseFontUrls(key: string, urls: string[]): Promise<Font | null> {
  if (urls.length === 0) return null;
  if (parsedFontCache.has(key)) {
    return parsedFontCache.get(key) ?? null;
  }

  let promise = loadingPromises.get(key);
  if (!promise) {
    promise = (async () => {
      for (const url of urls) {
        if (!url) continue;
        try {
          const response = await fetch(url);
          if (!response.ok) continue;
          const buffer = await response.arrayBuffer();
          const font = opentype.parse(buffer);
          parsedFontCache.set(key, font);
          return font;
        } catch {
          // Try next mirror URL
        }
      }
      return null;
    })().finally(() => {
      loadingPromises.delete(key);
    });
    loadingPromises.set(key, promise);
  }

  return promise;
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

  const useCjk = Boolean(fontOpt.cjkTtfUrls && (preferCjk || fontOpt.preferTtfForAllText));
  const meta = getFontVariantMeta(fontOpt, bold, italic, useCjk);
  const key = variantKey(fontOpt.id, meta.hasNativeBold, meta.hasNativeItalic, useCjk);
  const font = await fetchAndParseFontUrls(key, meta.urls);
  if (font) {
    return {
      font,
      hasNativeBold: meta.hasNativeBold,
      hasNativeItalic: meta.hasNativeItalic,
    };
  }

  // If bold CJK weight failed across mirrors, retry normal CJK weight with synthetic bold
  if (useCjk && meta.hasNativeBold && fontOpt.cjkTtfUrls?.normal) {
    const normMeta = getFontVariantMeta(fontOpt, false, italic, true);
    const normKey = variantKey(fontOpt.id, false, normMeta.hasNativeItalic, true);
    const normFont = await fetchAndParseFontUrls(normKey, normMeta.urls);
    if (normFont) {
      return {
        font: normFont,
        hasNativeBold: false,
        hasNativeItalic: normMeta.hasNativeItalic,
      };
    }
  }

  // Fallback to bundled WOFF if TTF/OTF fetch failed (e.g. offline environment)
  if (useCjk && fontOpt.woffUrls.normal) {
    const latMeta = getFontVariantMeta(fontOpt, bold, italic, false);
    const latKey = variantKey(fontOpt.id, latMeta.hasNativeBold, latMeta.hasNativeItalic, false);
    const latFont = await fetchAndParseFontUrls(latKey, latMeta.urls);
    if (latFont) {
      return {
        font: latFont,
        hasNativeBold: latMeta.hasNativeBold,
        hasNativeItalic: latMeta.hasNativeItalic,
      };
    }
  }

  return {
    font: null,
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

function getFallbackFontIds(fontId: string): string[] {
  switch (fontId) {
    case 'calligraphy':
      return ['handwriting-wenkai', 'serif', 'sans'];
    case 'handwriting-tc':
      return ['handwriting-wenkai', 'chenyuluoyan', 'sans'];
    case 'handwriting-wenkai':
      return ['handwriting-tc', 'sans', 'serif'];
    case 'chenyuluoyan':
      return ['handwriting-wenkai', 'handwriting-tc', 'sans'];
    case 'rounded':
      return ['__cwtexyuan__', 'handwriting-wenkai', 'sans'];
    case 'serif':
      return ['handwriting-wenkai', 'sans'];
    case 'mono':
      return ['__wenkai_mono__', 'handwriting-wenkai', 'sans'];
    case 'handwriting':
      return ['handwriting-wenkai', 'handwriting-tc', 'chenyuluoyan', 'sans'];
    case 'sans':
      return ['handwriting-wenkai', 'serif', 'chenyuluoyan'];
    default:
      return ['handwriting-wenkai', 'sans'];
  }
}

function fontSupportsChar(font: Font, ch: string): boolean {
  const glyph = font.charToGlyph(ch);
  return Boolean(glyph && glyph.index !== 0);
}

/**
 * Loads the primary font and, if any non-whitespace glyph is missing (for instance
 * CJK characters inside Yuji Mai / Kalam / JetBrains Mono, or symbols like ♥),
 * loads matching fallback fonts mirroring `cssFamily` so the full string can
 * be exported cleanly as vector `<path>` elements.
 */
export async function loadTextFontChain(
  fontId: string,
  bold: boolean,
  italic: boolean,
  content: string
): Promise<TextFontChainResult> {
  const fontOpt = getFontOption(fontId);
  const needsCjk = hasNonAsciiChars(content);
  const primaryRes = await loadOpenTypeFontWithMeta(
    fontId,
    bold,
    italic,
    needsCjk || Boolean(fontOpt.preferTtfForAllText)
  );

  const chain: LoadedFontEntry[] = [];
  if (primaryRes.font) {
    chain.push({
      fontId: fontOpt.id,
      font: primaryRes.font,
      hasNativeBold: primaryRes.hasNativeBold,
      hasNativeItalic: primaryRes.hasNativeItalic,
    });
  }

  const uniqueNonSpaceChars = Array.from(
    new Set(Array.from(content).filter((ch) => !/\s/.test(ch)))
  );

  const findUncovered = () =>
    uniqueNonSpaceChars.filter((ch) => !chain.some((entry) => fontSupportsChar(entry.font, ch)));

  let missingChars = findUncovered();

  if (missingChars.length > 0) {
    const missingHasNonAscii = missingChars.some((ch) => ch.charCodeAt(0) > 127);
    const fallbacks = getFallbackFontIds(fontId);
    for (const fbId of fallbacks) {
      if (chain.some((entry) => entry.fontId === fbId)) continue;
      const fbOpt = getFontOption(fbId);
      const fbRes = await loadOpenTypeFontWithMeta(
        fbId,
        bold,
        italic,
        missingHasNonAscii || needsCjk || Boolean(fbOpt.preferTtfForAllText)
      );
      if (fbRes.font) {
        chain.push({
          fontId: fbOpt.id,
          font: fbRes.font,
          hasNativeBold: fbRes.hasNativeBold,
          hasNativeItalic: fbRes.hasNativeItalic,
        });
        missingChars = findUncovered();
        if (missingChars.length === 0) break;
      }
    }
  }

  return { chain, missingChars };
}

export async function preloadBuiltinFonts(): Promise<void> {
  // Only preload lightweight bundled local WOFF fonts; multi-megabyte CJK vector fonts
  // are loaded lazily on demand via preloadProjectTextFonts / export to avoid network congestion.
  await Promise.all(
    BUILTIN_FONTS.filter((f) => !f.cjkTtfUrls && f.woffUrls.normal).map((f) =>
      fetchAndParseFontUrls(variantKey(f.id, false, false, false), toUrlList(f.woffUrls.normal))
    )
  );
}

export async function preloadProjectTextFonts(objects: DesignObject[]): Promise<void> {
  const textObjs = objects.filter((o): o is TextObject => o.type === 'text' && o.content.trim().length > 0);
  if (textObjs.length === 0) return;
  await Promise.all(
    textObjs.map((t) => loadTextFontChain(t.fontId, t.bold, t.italic, t.content))
  );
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
      missingChars: Array.from(new Set(Array.from(content).filter((c) => !/\s/.test(c)))),
    };
  }
  const missing = new Set<string>();
  for (const ch of content) {
    if (/\s/.test(ch)) continue;
    if (!fontSupportsChar(font, ch)) {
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

      const needsCjk = hasNonAsciiChars(t.content);
      const { chain, missingChars } = await loadTextFontChain(
        t.fontId,
        t.bold,
        t.italic,
        t.content
      );

      if (chain.length === 0) {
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

      if (missingChars.length > 0) {
        return {
          objectId: t.id,
          content: t.content,
          fontName: fontOpt.name,
          canConvertToPath: false,
          missingChars,
          reason: `目前向量字型缺少字元：${missingChars.slice(0, 6).join('、')}${missingChars.length > 6 ? '…' : ''}`,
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

interface FontRun {
  entry: LoadedFontEntry;
  text: string;
  isSpacePlaceholder?: boolean;
  spaceChar?: string;
}

function splitLineIntoFontRuns(line: string, chain: LoadedFontEntry[]): FontRun[] {
  if (line.length === 0 || chain.length === 0) return [];
  const runs: FontRun[] = [];
  const primary = chain[0];

  for (const ch of line) {
    if (/\s/.test(ch)) {
      const spaceEntry = chain.find((entry) => fontSupportsChar(entry.font, ch));
      if (spaceEntry) {
        const last = runs[runs.length - 1];
        if (last && !last.isSpacePlaceholder && last.entry === spaceEntry) {
          last.text += ch;
        } else {
          runs.push({ entry: spaceEntry, text: ch });
        }
      } else {
        runs.push({
          entry: primary,
          text: ch,
          isSpacePlaceholder: true,
          spaceChar: ch,
        });
      }
      continue;
    }

    const resolved = chain.find((entry) => fontSupportsChar(entry.font, ch)) ?? primary;
    const last = runs[runs.length - 1];
    if (last && !last.isSpacePlaceholder && last.entry === resolved) {
      last.text += ch;
    } else {
      runs.push({ entry: resolved, text: ch });
    }
  }

  return runs;
}

function measureRunsWidth(
  runs: FontRun[],
  fontSize: number,
  letterSpacingMm: number
): number {
  if (runs.length === 0) return 0;
  let width = 0;
  let glyphIndexAcrossLine = 0;

  for (const run of runs) {
    if (run.isSpacePlaceholder) {
      if (glyphIndexAcrossLine > 0) {
        width += letterSpacingMm;
      }
      width += run.spaceChar === '\u3000' ? fontSize : fontSize * 0.3;
      glyphIndexAcrossLine++;
      continue;
    }

    const font = run.entry.font;
    const glyphs: Glyph[] = font.stringToGlyphs(run.text);
    const scale = fontSize / (font.unitsPerEm || 1000);
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      if (glyphIndexAcrossLine > 0) {
        let kern = 0;
        if (i > 0) {
          try {
            kern = font.getKerningValue(glyphs[i - 1], g) || 0;
          } catch {
            kern = 0;
          }
        }
        width += kern * scale + letterSpacingMm;
      }
      width += (g.advanceWidth ?? 0) * scale;
      glyphIndexAcrossLine++;
    }
  }

  return Math.max(0, width);
}

function shearPathAroundBaseline(
  path: OpenTypePath,
  baselineY: number,
  slant: number
): void {
  for (const cmd of path.commands) {
    if ('x' in cmd && 'y' in cmd && typeof cmd.x === 'number' && typeof cmd.y === 'number') {
      cmd.x = cmd.x - (cmd.y - baselineY) * slant;
    }
    if ('x1' in cmd && 'y1' in cmd && typeof cmd.x1 === 'number' && typeof cmd.y1 === 'number') {
      cmd.x1 = cmd.x1 - (cmd.y1 - baselineY) * slant;
    }
    if ('x2' in cmd && 'y2' in cmd && typeof cmd.x2 === 'number' && typeof cmd.y2 === 'number') {
      cmd.x2 = cmd.x2 - (cmd.y2 - baselineY) * slant;
    }
  }
}

function ensureClosedSubpaths(path: OpenTypePath): void {
  const src = path.commands;
  if (src.length === 0) return;

  const closed: OpenTypePath['commands'] = [];
  let hasSubpathStart = false;
  let hasDrawInSubpath = false;
  let lastWasClose = false;

  for (const cmd of src) {
    if (cmd.type === 'M') {
      if (hasSubpathStart && hasDrawInSubpath && !lastWasClose) {
        closed.push({ type: 'Z' });
      }
      closed.push(cmd);
      hasSubpathStart = true;
      hasDrawInSubpath = false;
      lastWasClose = false;
    } else if (cmd.type === 'Z') {
      if (hasSubpathStart && hasDrawInSubpath && !lastWasClose) {
        closed.push(cmd);
        lastWasClose = true;
      }
    } else {
      closed.push(cmd);
      hasDrawInSubpath = true;
      lastWasClose = false;
    }
  }

  if (hasSubpathStart && hasDrawInSubpath && !lastWasClose) {
    closed.push({ type: 'Z' });
  }

  path.commands = closed;
}

function isBBoxValid(bbox: { x1: number; y1: number; x2: number; y2: number }): boolean {
  return (
    Number.isFinite(bbox.x1) &&
    Number.isFinite(bbox.x2) &&
    Number.isFinite(bbox.y1) &&
    Number.isFinite(bbox.y2) &&
    bbox.x2 >= bbox.x1 &&
    bbox.y2 >= bbox.y1
  );
}

/**
 * Generates one or more centered SVG `<path>` layers (separated only if some glyphs
 * have native bold while fallback glyphs need synthetic bold stroke) around (0, 0) in mm.
 */
export function textToCenteredSvgPathLayers(
  chain: LoadedFontEntry[],
  textObj: TextObject
): { layers: SvgPathLayer[]; glyphLayers: SvgPathLayer[]; width: number; height: number } | null {
  if (chain.length === 0) return null;

  try {
    const lines = textObj.content.split(/\r?\n/);
    const allGlyphsCovered = Array.from(textObj.content).every(
      (ch) => /\s/.test(ch) || chain.some((entry) => fontSupportsChar(entry.font, ch))
    );
    if (!allGlyphsCovered) {
      return null;
    }

    const primaryFont = chain[0].font;
    const primaryUnitsPerEm = primaryFont.unitsPerEm || 1000;
    const fontSize = textObj.fontSize;
    const lineHeightMult = textObj.lineHeight ?? 1.25;
    const letterSpacingMm = textObj.letterSpacing ?? 0;
    const lineHeight = fontSize * lineHeightMult;
    const primaryScale = fontSize / primaryUnitsPerEm;
    const ascender =
      (Number.isFinite(primaryFont.ascender) ? primaryFont.ascender : primaryUnitsPerEm * 0.8) *
      primaryScale;
    const descender =
      (Number.isFinite(primaryFont.descender) ? primaryFont.descender : -primaryUnitsPerEm * 0.2) *
      primaryScale;

    const lineRuns = lines.map((line) => splitLineIntoFontRuns(line, chain));
    const lineWidths = lineRuns.map((runs) =>
      measureRunsWidth(runs, fontSize, letterSpacingMm)
    );
    const maxWidth = Math.max(...lineWidths, 0.1);
    const totalHeight = (lines.length - 1) * lineHeight + (ascender - descender);
    const firstBaselineY = -totalHeight / 2 + ascender;

    const nativeBoldPath = new opentype.Path();
    const syntheticBoldPath = new opentype.Path();
    const glyphLayers: SvgPathLayer[] = [];

    lineRuns.forEach((runs, lineIdx) => {
      const lw = lineWidths[lineIdx];
      let startX = -lw / 2;
      if (textObj.align === 'left') {
        startX = -maxWidth / 2;
      } else if (textObj.align === 'right') {
        startX = maxWidth / 2 - lw;
      }
      const baselineY = firstBaselineY + lineIdx * lineHeight;
      let cursorX = startX;
      let glyphIndexAcrossLine = 0;

      for (const run of runs) {
        if (run.isSpacePlaceholder) {
          if (glyphIndexAcrossLine > 0) {
            cursorX += letterSpacingMm;
          }
          cursorX += run.spaceChar === '\u3000' ? fontSize : fontSize * 0.3;
          glyphIndexAcrossLine++;
          continue;
        }

        const font = run.entry.font;
        const scale = fontSize / (font.unitsPerEm || 1000);
        const glyphs = font.stringToGlyphs(run.text);
        const applySyntheticItalic = textObj.italic && !run.entry.hasNativeItalic;
        const isSyntheticBold = Boolean(textObj.bold && !run.entry.hasNativeBold);
        const targetPath = isSyntheticBold ? syntheticBoldPath : nativeBoldPath;

        for (let i = 0; i < glyphs.length; i++) {
          const g = glyphs[i];
          if (glyphIndexAcrossLine > 0) {
            let kern = 0;
            if (i > 0) {
              try {
                kern = font.getKerningValue(glyphs[i - 1], g) || 0;
              } catch {
                kern = 0;
              }
            }
            cursorX += kern * scale + letterSpacingMm;
          }

          if (g.index !== 0) {
            const gPath = g.getPath(cursorX, baselineY, fontSize);
            if (applySyntheticItalic) {
              shearPathAroundBaseline(gPath, baselineY, SYNTHETIC_ITALIC_SLANT);
            }
            ensureClosedSubpaths(gPath);
            const gD = gPath.toPathData(3);
            if (gD && gD.trim().length > 0) {
              glyphLayers.push({ d: gD, syntheticBold: isSyntheticBold });
            }
            targetPath.extend(gPath);
          }

          cursorX += (g.advanceWidth ?? 0) * scale;
          glyphIndexAcrossLine++;
        }
      }
    });

    const layers: SvgPathLayer[] = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    if (nativeBoldPath.commands.length > 0) {
      ensureClosedSubpaths(nativeBoldPath);
      const d = nativeBoldPath.toPathData(3);
      if (d && d.trim().length > 0) {
        layers.push({ d, syntheticBold: false });
        const b = nativeBoldPath.getBoundingBox();
        if (isBBoxValid(b)) {
          minX = Math.min(minX, b.x1);
          minY = Math.min(minY, b.y1);
          maxX = Math.max(maxX, b.x2);
          maxY = Math.max(maxY, b.y2);
        }
      }
    }

    if (syntheticBoldPath.commands.length > 0) {
      ensureClosedSubpaths(syntheticBoldPath);
      const d = syntheticBoldPath.toPathData(3);
      if (d && d.trim().length > 0) {
        layers.push({ d, syntheticBold: true });
        const b = syntheticBoldPath.getBoundingBox();
        if (isBBoxValid(b)) {
          minX = Math.min(minX, b.x1);
          minY = Math.min(minY, b.y1);
          maxX = Math.max(maxX, b.x2);
          maxY = Math.max(maxY, b.y2);
        }
      }
    }

    if (layers.length === 0 || !Number.isFinite(minX) || !Number.isFinite(maxX)) {
      return null;
    }

    return {
      layers,
      glyphLayers: glyphLayers.length > 0 ? glyphLayers : layers,
      width: Math.max(0.5, maxX - minX),
      height: Math.max(0.5, maxY - minY),
    };
  } catch {
    return null;
  }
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
  const entry: LoadedFontEntry = {
    fontId: textObj.fontId,
    font,
    hasNativeBold: !textObj.bold,
    hasNativeItalic: options?.syntheticItalic ? false : true,
  };
  const res = textToCenteredSvgPathLayers([entry], textObj);
  if (!res || res.layers.length === 0) return null;
  return {
    d: res.layers.map((l) => l.d).join(' '),
    width: res.width,
    height: res.height,
  };
}

let measureCanvas: HTMLCanvasElement | null = null;

export function measureTextBoxMm(textObj: TextObject): { width: number; height: number } {
  const lines = textObj.content.split(/\r?\n/);
  const nonEmptyLines = lines.map((l) => (l.length === 0 ? ' ' : l));
  const fontOpt = getFontOption(textObj.fontId);
  const lineHeight = textObj.fontSize * (textObj.lineHeight ?? 1.25);
  const letterSpacingMm = textObj.letterSpacing ?? 0;
  const needsCjk = hasNonAsciiChars(textObj.content);

  const useCjk = Boolean(
    fontOpt.cjkTtfUrls && (needsCjk || fontOpt.preferTtfForAllText)
  );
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
