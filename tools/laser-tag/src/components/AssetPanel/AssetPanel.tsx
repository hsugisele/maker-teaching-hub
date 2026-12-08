import React, { useRef, useState } from 'react';
import { Brush, Type, Shapes, Square, Upload, Plus, X, Trash2, ImageUp, PenTool, Spline } from 'lucide-react';
import { buildBezierFramePath, FRAMES } from '../../data/frames';
import {
  SYMBOLS,
  SYMBOL_CATEGORY_LABELS,
  type SymbolDefinition,
} from '../../data/symbols';
import { MAX_FONT_SIZE_MM, MIN_FONT_SIZE_MM } from '../../data/constants';
import type {
  BezierPoint,
  CustomSymbolAsset,
  FrameType,
  SymbolCategory,
  SymbolShape,
} from '../../types/design';
import type { FontOption } from '../../data/fonts';

type AssetTab = 'frames' | 'symbols' | 'text';
type SymbolFilter = 'all' | SymbolCategory;

interface AssetPanelProps {
  activeFrame: FrameType;
  previewWidth: number;
  previewHeight: number;
  cornerRadius: number;
  customBezierPoints?: BezierPoint[];
  bezierEditMode: boolean;
  brushMode: boolean;
  fonts: FontOption[];
  customSymbols: CustomSymbolAsset[];
  onSelectFrame: (frameType: FrameType) => void;
  onStartBezierPen: (mode: 'draw' | 'edit') => void;
  onStartBrush: (initialTool?: 'brush' | 'bezier') => void;
  onAddSymbol: (shape: SymbolShape) => void;
  onAddCustomSymbol: (asset: CustomSymbolAsset) => void;
  onAddCustomSymbolAndContour: (asset: CustomSymbolAsset, paddingMm?: number) => Promise<void>;
  onUploadCustomSvg: (file: File) => Promise<CustomSymbolAsset>;
  onDeleteCustomSymbol: (id: string) => void;
  onAddText: (payload: { content: string; fontId: string; fontSize: number }) => void;
  onAddTextAndContour: (
    payload: { content: string; fontId: string; fontSize: number },
    paddingMm?: number
  ) => Promise<void>;
  onUploadCustomFont: (file: File) => Promise<void>;
  onCloseMobile?: () => void;
}

function SymbolThumbnail({ symbol }: { symbol: SymbolDefinition }) {
  return (
    <svg viewBox="0 0 100 100" className="h-8 w-8 text-slate-800" aria-hidden="true">
      {symbol.primitives.map((prim, idx) => {
        const useFill = prim.forceFill
          ? true
          : prim.forceStroke
          ? false
          : symbol.defaultFilled;
        const fill = useFill ? 'currentColor' : 'none';
        const stroke = useFill ? 'none' : 'currentColor';
        const strokeWidth = useFill
          ? 0
          : symbol.category.startsWith('doodle-') ||
            symbol.category === 'floral' ||
            symbol.category === 'succulent' ||
            symbol.category === 'christmas' ||
            symbol.category === 'newyear' ||
            symbol.category === 'speech-bubble' ||
            symbol.category === 'cute-animals' ||
            symbol.category.startsWith('sports-')
          ? 3.6
          : symbol.category === 'corner'
          ? 4.2
          : 7;
        const commonProps = {
          fill,
          stroke,
          strokeWidth,
          strokeLinecap: 'round' as const,
          strokeLinejoin: 'round' as const,
        };

        if (prim.tag === 'path') {
          return <path key={idx} d={String(prim.attrs.d)} {...commonProps} />;
        }
        if (prim.tag === 'circle') {
          return (
            <circle
              key={idx}
              cx={Number(prim.attrs.cx)}
              cy={Number(prim.attrs.cy)}
              r={Number(prim.attrs.r)}
              {...commonProps}
            />
          );
        }
        if (prim.tag === 'rect') {
          return (
            <rect
              key={idx}
              x={Number(prim.attrs.x)}
              y={Number(prim.attrs.y)}
              width={Number(prim.attrs.width)}
              height={Number(prim.attrs.height)}
              rx={Number(prim.attrs.rx ?? 0)}
              {...commonProps}
            />
          );
        }
        if (prim.tag === 'line') {
          return (
            <line
              key={idx}
              x1={Number(prim.attrs.x1)}
              y1={Number(prim.attrs.y1)}
              x2={Number(prim.attrs.x2)}
              y2={Number(prim.attrs.y2)}
              {...commonProps}
            />
          );
        }
        return (
          <polygon
            key={idx}
            points={String(prim.attrs.points)}
            {...commonProps}
          />
        );
      })}
    </svg>
  );
}

export const AssetPanel: React.FC<AssetPanelProps> = ({
  activeFrame,
  previewWidth,
  previewHeight,
  cornerRadius,
  customBezierPoints,
  bezierEditMode,
  brushMode,
  fonts,
  customSymbols,
  onSelectFrame,
  onStartBezierPen,
  onStartBrush,
  onAddSymbol,
  onAddCustomSymbol,
  onAddCustomSymbolAndContour,
  onUploadCustomSvg,
  onDeleteCustomSymbol,
  onAddText,
  onAddTextAndContour,
  onUploadCustomFont,
  onCloseMobile,
}) => {
  const [tab, setTab] = useState<AssetTab>('symbols');
  const [symbolFilter, setSymbolFilter] = useState<SymbolFilter>('all');
  const [svgUploadStatus, setSvgUploadStatus] = useState<{
    type: 'ok' | 'err';
    msg: string;
    asset?: CustomSymbolAsset;
  } | null>(null);
  const [isGeneratingContour, setIsGeneratingContour] = useState(false);

  const [textDraft, setTextDraft] = useState('LOVE');
  const [fontId, setFontId] = useState(fonts[0]?.id ?? 'sans');
  const [fontSizeStr, setFontSizeStr] = useState('6');
  const [textError, setTextError] = useState<string | null>(null);
  const [fontUploadStatus, setFontUploadStatus] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  const fontFileInputRef = useRef<HTMLInputElement>(null);
  const svgFileInputRef = useRef<HTMLInputElement>(null);

  const categories: SymbolCategory[] = [
    'geometric',
    'expression',
    'ui',
    'omamori',
    'corner',
    'doodle-people',
    'doodle-weather',
    'doodle-objects',
    'floral',
    'succulent',
    'christmas',
    'newyear',
    'speech-bubble',
    'cute-animals',
    'sports-balls',
    'sports-action',
    'sports-gear',
  ];
  const visibleCategories =
    symbolFilter === 'all' ? categories : categories.filter((c) => c === symbolFilter);

  const handleDragStart = (e: React.DragEvent, shape: SymbolShape) => {
    e.dataTransfer.setData('application/x-keychain-symbol', shape);
    e.dataTransfer.setData('text/plain', shape);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleCustomDragStart = (e: React.DragEvent, assetId: string) => {
    e.dataTransfer.setData('application/x-keychain-custom-symbol', assetId);
    e.dataTransfer.setData('text/plain', assetId);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleSvgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const asset = await onUploadCustomSvg(file);
      setSvgUploadStatus({
        type: 'ok',
        msg: `已上傳「${file.name}」，可加入畫布或一鍵產生外型外框。`,
        asset,
      });
    } catch (err) {
      setSvgUploadStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : 'SVG 上傳失敗',
      });
    }
  };

  const handleRunCustomContour = async (asset: CustomSymbolAsset) => {
    if (isGeneratingContour) return;
    setIsGeneratingContour(true);
    try {
      await onAddCustomSymbolAndContour(asset, 2.2);
    } finally {
      setIsGeneratingContour(false);
    }
  };

  const validateTextDraft = (): { content: string; fontId: string; fontSize: number } | null => {
    const trimmed = textDraft.trim();
    if (!trimmed) {
      setTextError('請輸入要雕刻的文字內容');
      return null;
    }
    const parsedSize = Number(fontSizeStr);
    if (
      !Number.isFinite(parsedSize) ||
      parsedSize < MIN_FONT_SIZE_MM ||
      parsedSize > MAX_FONT_SIZE_MM
    ) {
      setTextError(`字體大小需介於 ${MIN_FONT_SIZE_MM} ～ ${MAX_FONT_SIZE_MM} mm`);
      return null;
    }
    setTextError(null);
    return {
      content: textDraft,
      fontId,
      fontSize: Number(parsedSize.toFixed(1)),
    };
  };

  const handleCreateText = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = validateTextDraft();
    if (!payload) return;
    onAddText(payload);
  };

  const handleCreateTextAndContour = async () => {
    if (isGeneratingContour) return;
    const payload = validateTextDraft();
    if (!payload) return;
    setIsGeneratingContour(true);
    try {
      await onAddTextAndContour(payload, 2.2);
    } finally {
      setIsGeneratingContour(false);
    }
  };

  const handleFontFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await onUploadCustomFont(file);
      setFontUploadStatus({
        type: 'ok',
        msg: `已匯入字型「${file.name}」，可於字型清單選擇使用。`,
      });
    } catch (err) {
      setFontUploadStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : '字型載入失敗',
      });
    }
  };

  const thumbW = 40;
  const thumbH = Math.max(20, Math.min(40, (40 * previewHeight) / Math.max(previewWidth, 1)));
  const normW = previewWidth >= previewHeight ? 40 : (40 * previewWidth) / previewHeight;
  const normH = previewHeight >= previewWidth ? 40 : thumbH;

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-white lg:w-72">
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 lg:hidden">
        <span className="text-sm font-semibold text-slate-900">素材工具箱</span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="關閉素材工具箱"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Segmented Navigation */}
      <div className="border-b border-slate-200 p-2.5">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('frames')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'frames'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Square className="h-3.5 w-3.5" />
            外框
          </button>
          <button
            type="button"
            onClick={() => setTab('symbols')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'symbols'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shapes className="h-3.5 w-3.5" />
            圖案
          </button>
          <button
            type="button"
            onClick={() => setTab('text')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'text'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            文字
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {tab === 'frames' && (
          <div className="space-y-3">
            {/* Custom Bézier Pen Frame Tool */}
            <div
              className={`rounded-xl border p-3 transition-colors ${
                activeFrame === 'custom-bezier' || bezierEditMode
                  ? 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <PenTool className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    <span>貝茲繪圖筆（自訂外框）</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    {customBezierPoints && customBezierPoints.length >= 3
                      ? `已建立 ${customBezierPoints.length} 個節點，可直接編輯控制柄或重新繪製。`
                      : '於畫布自由點擊與拖曳拉出曲線控制柄，打造專屬外框切割線。'}
                  </p>
                </div>
                {customBezierPoints && customBezierPoints.length >= 3 && (
                  <svg
                    viewBox={`-2 -2 ${previewWidth + 4} ${previewHeight + 4}`}
                    className="h-10 w-10 shrink-0 rounded-md border border-slate-200 bg-white p-1"
                    aria-hidden="true"
                  >
                    <path
                      d={buildBezierFramePath(customBezierPoints, previewWidth, previewHeight)}
                      fill="rgba(37,99,235,0.08)"
                      stroke="#DC2626"
                      strokeWidth={Math.max(1.5, previewWidth * 0.03)}
                    />
                  </svg>
                )}
              </div>

              <div className="mt-2.5 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onStartBezierPen('draw');
                    onCloseMobile?.();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  {customBezierPoints && customBezierPoints.length >= 3
                    ? '重新繪製自訂外框'
                    : '開啟貝茲繪圖筆繪製'}
                </button>
                {customBezierPoints && customBezierPoints.length >= 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartBezierPen('edit');
                      onCloseMobile?.();
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap"
                  >
                    {activeFrame === 'custom-bezier' ? '編輯目前貝茲節點' : '套用並編輯貝茲節點'}
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs text-slate-500">
              點選預設外框立即套用，外框會自動貼合目前的寬高尺寸（{previewWidth} × {previewHeight} mm）。
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {FRAMES.filter((f) => !f.isCustomTool).map((frame) => {
                const selected = frame.id === activeFrame;
                const d = frame.getPath(normW, normH, Math.min(cornerRadius, normW * 0.25));
                const hole = frame.getDefaultHolePosition(normW, normH, 3);

                return (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => onSelectFrame(frame.id)}
                    className={`flex flex-col items-center gap-2 rounded-xl border p-2.5 text-center transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/60 text-blue-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex h-12 w-full items-center justify-center">
                      <svg
                        viewBox={`-2 -2 ${normW + 4} ${normH + 4}`}
                        className="h-11 w-11 overflow-visible"
                        aria-hidden="true"
                      >
                        <path
                          d={d}
                          fill={selected ? 'rgba(37,99,235,0.08)' : '#F8FAFC'}
                          stroke="#DC2626"
                          strokeWidth={1.6}
                        />
                        <circle
                          cx={hole.x}
                          cy={hole.y}
                          r={1.6}
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth={1.2}
                        />
                      </svg>
                    </div>
                    <span className="text-xs font-medium">{frame.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'symbols' && (
          <div className="space-y-4">
            {/* Pattern Drawing Studio Card (Brush / Bézier Pen / Eraser) */}
            <div
              className={`rounded-xl border p-3 transition-colors ${
                brushMode
                  ? 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Brush className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span>自訂圖案繪圖室</span>
                </div>
                <span className="text-[11px] text-slate-500 whitespace-nowrap">手繪／貝茲／油漆桶</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                於畫布使用畫筆、貝茲曲線筆（支援節點編修）、油漆桶填色與橡皮擦繪製專屬圖案，完成後轉為雕刻向量圖。
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onStartBrush('brush');
                    onCloseMobile?.();
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-2 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Brush className="h-3.5 w-3.5" />
                  畫筆繪圖
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onStartBrush('bezier');
                    onCloseMobile?.();
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  貝茲曲線筆
                </button>
              </div>
            </div>

            {/* Upload Custom SVG Section */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">上傳自訂圖案</span>
                <span className="text-[11px] text-slate-500">SVG 向量檔</span>
              </div>
              <input
                ref={svgFileInputRef}
                type="file"
                accept=".svg,image/svg+xml"
                onChange={handleSvgFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => svgFileInputRef.current?.click()}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500 hover:bg-blue-50/40 hover:text-blue-800"
              >
                <ImageUp className="h-3.5 w-3.5" />
                選擇 .svg 檔案上傳
              </button>
              {svgUploadStatus && (
                <div
                  className={`mt-2 rounded-lg px-2.5 py-2 text-[11px] ${
                    svgUploadStatus.type === 'ok'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  <p>{svgUploadStatus.msg}</p>
                  {svgUploadStatus.type === 'ok' && svgUploadStatus.asset && (
                    <button
                      type="button"
                      disabled={isGeneratingContour}
                      onClick={() => handleRunCustomContour(svgUploadStatus.asset!)}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Spline className="h-3.5 w-3.5" />
                      {isGeneratingContour ? '正在產生外框…' : '一鍵產生圓滑外框'}
                    </button>
                  )}
                </div>
              )}

              {customSymbols.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {customSymbols.map((asset) => (
                    <div
                      key={asset.id}
                      className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => handleCustomDragStart(e, asset.id)}
                        onClick={() => onAddCustomSymbol(asset)}
                        title={`拖曳或點擊新增「${asset.name}」`}
                        className="flex w-full cursor-grab flex-col items-center gap-1 px-1.5 pb-1.5 pt-2 transition-colors hover:bg-blue-50/40 active:cursor-grabbing"
                      >
                        <svg
                          viewBox={asset.viewBox.join(' ')}
                          className="h-8 w-8 text-slate-800"
                          aria-hidden="true"
                          dangerouslySetInnerHTML={{ __html: asset.innerSvg }}
                        />
                        <span className="w-full truncate text-center text-[11px] font-medium text-slate-700">
                          {asset.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isGeneratingContour}
                        onClick={() => handleRunCustomContour(asset)}
                        title={`依「${asset.name}」外型一鍵產生圓滑外框`}
                        className="flex w-full items-center justify-center gap-1 border-t border-slate-100 bg-slate-50 py-1.5 text-[10px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Spline className="h-2.5 w-2.5" />
                        一鍵產生圓滑外框
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomSymbol(asset.id);
                        }}
                        title="移除此自訂圖案"
                        aria-label={`移除 ${asset.name}`}
                        className="absolute right-1 top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-red-600 group-hover:flex"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Category Filter */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'geometric', label: '幾何' },
                    { id: 'expression', label: '表情' },
                    { id: 'ui', label: '符號' },
                    { id: 'omamori', label: '御守' },
                    { id: 'corner', label: '裝飾角邊' },
                    { id: 'doodle-people', label: '手繪人物' },
                    { id: 'doodle-weather', label: '手繪天氣' },
                    { id: 'doodle-objects', label: '手繪小物' },
                    { id: 'floral', label: '花草' },
                    { id: 'succulent', label: '多肉植物' },
                    { id: 'christmas', label: '聖誕節' },
                    { id: 'newyear', label: '新年節慶' },
                    { id: 'speech-bubble', label: '對話框' },
                    { id: 'cute-animals', label: '可愛動物' },
                    { id: 'sports-balls', label: '運動球類' },
                    { id: 'sports-action', label: '競技賽跑' },
                    { id: 'sports-gear', label: '獎盃裝備' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSymbolFilter(item.id)}
                    className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      symbolFilter === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                共 17 大類、每類 20 個可商用原創向量圖案，拖曳至右側畫布或點擊加入中心。
              </p>
            </div>

            {visibleCategories.map((cat) => {
              const items = SYMBOLS.filter((s) => s.category === cat);
              return (
                <div key={cat}>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-700">
                      {SYMBOL_CATEGORY_LABELS[cat]}
                    </h3>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {items.length} 個
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {items.map((sym) => (
                      <button
                        key={sym.id}
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, sym.id)}
                        onClick={() => onAddSymbol(sym.id)}
                        title={`拖曳或點擊新增「${sym.name}」`}
                        className="group flex cursor-grab flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-1.5 py-2.5 transition-colors hover:border-blue-400 hover:bg-blue-50/40 active:cursor-grabbing"
                      >
                        <SymbolThumbnail symbol={sym} />
                        <span className="w-full truncate text-center text-[11px] font-medium text-slate-700 group-hover:text-slate-900">
                          {sym.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'text' && (
          <form onSubmit={handleCreateText} className="space-y-4">
            <div>
              <label
                htmlFor="new-text-content"
                className="block text-xs font-semibold text-slate-700"
              >
                文字內容（支援中／英／數字）
              </label>
              <textarea
                id="new-text-content"
                rows={3}
                value={textDraft}
                onChange={(e) => {
                  setTextDraft(e.target.value);
                  if (textError) setTextError(null);
                }}
                placeholder="例如：平安喜樂 / LUCKY"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-text-font"
                className="block text-xs font-semibold text-slate-700"
              >
                字型類型
              </label>
              <select
                id="new-text-font"
                value={fontId}
                onChange={(e) => setFontId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                {fonts.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}（{f.categoryLabel}）
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                {fonts.find((f) => f.id === fontId)?.licenseNote}
              </p>
            </div>

            <div>
              <label
                htmlFor="new-text-size"
                className="block text-xs font-semibold text-slate-700"
              >
                字體大小（mm）
              </label>
              <input
                id="new-text-size"
                type="number"
                step="0.5"
                min={MIN_FONT_SIZE_MM}
                max={MAX_FONT_SIZE_MM}
                value={fontSizeStr}
                onChange={(e) => setFontSizeStr(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-tabular text-xs leading-normal text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {textError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {textError}
              </p>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                新增文字到畫布
              </button>
              <button
                type="button"
                disabled={isGeneratingContour}
                onClick={handleCreateTextAndContour}
                title="加入文字到畫布並一鍵產生圓滑外框"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap"
              >
                <Spline className="h-4 w-4 text-blue-600" />
                {isGeneratingContour ? '正在產生外框…' : '一鍵產生圓滑外框'}
              </button>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold text-slate-700">
                匯入其他字型檔（選用）
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                支援匯入您電腦中的 .ttf / .otf / .woff 字型檔，立即套用於畫布預覽與向量 Path 匯出。
              </p>
              <input
                ref={fontFileInputRef}
                type="file"
                accept=".ttf,.otf,.woff"
                onChange={handleFontFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fontFileInputRef.current?.click()}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                匯入自訂字型 (.ttf / .otf)
              </button>
              {fontUploadStatus && (
                <p
                  className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] ${
                    fontUploadStatus.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {fontUploadStatus.msg}
                </p>
              )}
            </div>
          </form>
        )}
      </div>
    </aside>
  );
};
