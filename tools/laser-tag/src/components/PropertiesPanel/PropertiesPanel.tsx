import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Crosshair,
  Link2,
  Link2Off,
  Minus,
  PenTool,
  Plus,
  Spline,
  Trash2,
  X,
} from 'lucide-react';
import {
  MAX_DIMENSION_MM,
  MAX_FONT_SIZE_MM,
  MAX_HOLE_DIAMETER_MM,
  MIN_DIMENSION_MM,
  MIN_FONT_SIZE_MM,
  MIN_HOLE_DIAMETER_MM,
  MIN_OBJECT_SIZE_MM,
} from '../../data/constants';
import { getFrameDefinition } from '../../data/frames';
import { getSymbolDefinition } from '../../data/symbols';
import type { FontOption } from '../../data/fonts';
import {
  validateDimensionInput,
  validateHoleDiameter,
} from '../../features/dimensions/validation';
import type {
  DesignObject,
  KeychainProject,
  SelectionTarget,
  SymbolObject,
  TextObject,
} from '../../types/design';

interface PropertiesPanelProps {
  project: KeychainProject;
  selection: SelectionTarget;
  fonts: FontOption[];
  onSelect: (target: SelectionTarget) => void;
  onUpdateDimensions: (width: number, height: number) => void;
  onUpdateFrameCornerRadius: (radius: number) => void;
  onUpdateHole: (patch: Partial<KeychainProject['hole']>) => void;
  onResetHoleToDefault: () => void;
  onUpdateObject: (id: string, patch: Partial<DesignObject>) => void;
  onDuplicateObject: (id: string) => void;
  onDeleteObject: (id: string) => void;
  onReorderObject: (id: string, direction: 'up' | 'down') => void;
  onCenterObject: (id: string) => void;
  onGenerateContourForObject: (
    id: string,
    paddingMm?: number,
    useCurrentHolePosition?: boolean
  ) => Promise<void>;
  onGenerateContourForObjects?: (
    ids: string[],
    paddingMm?: number,
    useCurrentHolePosition?: boolean
  ) => Promise<void>;
  onDeleteObjects?: (ids: string[]) => void;
  onRegenerateContourForCurrentHole: () => Promise<void>;
  onOpenBezierEdit?: () => void;
  onCloseMobile?: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  project,
  selection,
  fonts,
  onSelect,
  onUpdateDimensions,
  onUpdateFrameCornerRadius,
  onUpdateHole,
  onResetHoleToDefault,
  onUpdateObject,
  onDuplicateObject,
  onDeleteObject,
  onReorderObject,
  onCenterObject,
  onGenerateContourForObject,
  onGenerateContourForObjects,
  onDeleteObjects,
  onRegenerateContourForCurrentHole,
  onOpenBezierEdit,
  onCloseMobile,
}) => {
  const [widthInput, setWidthInput] = useState(String(project.width));
  const [heightInput, setHeightInput] = useState(String(project.height));
  const [dimError, setDimError] = useState<string | null>(null);
  const [holeContourBusy, setHoleContourBusy] = useState(false);

  const [holeDiaInput, setHoleDiaInput] = useState(String(project.hole.diameter));
  const [holeDiaError, setHoleDiaError] = useState<string | null>(null);
  const [keepAspect, setKeepAspect] = useState(true);

  useEffect(() => {
    setWidthInput(String(project.width));
    setHeightInput(String(project.height));
    setDimError(null);
  }, [project.width, project.height]);

  useEffect(() => {
    setHoleDiaInput(String(project.hole.diameter));
    setHoleDiaError(null);
  }, [project.hole.diameter]);

  const handleWidthChange = (raw: string) => {
    setWidthInput(raw);
    const resW = validateDimensionInput(raw, '寬度');
    if (!resW.valid) {
      setDimError(resW.error ?? '寬度格式不正確');
      return;
    }
    const resH = validateDimensionInput(heightInput, '高度');
    if (!resH.valid) {
      setDimError(resH.error ?? '高度格式不正確');
      return;
    }
    setDimError(null);
    onUpdateDimensions(resW.value!, resH.value!);
  };

  const handleHeightChange = (raw: string) => {
    setHeightInput(raw);
    const resH = validateDimensionInput(raw, '高度');
    if (!resH.valid) {
      setDimError(resH.error ?? '高度格式不正確');
      return;
    }
    const resW = validateDimensionInput(widthInput, '寬度');
    if (!resW.valid) {
      setDimError(resW.error ?? '寬度格式不正確');
      return;
    }
    setDimError(null);
    onUpdateDimensions(resW.value!, resH.value!);
  };

  const handleHoleDiameterChange = (raw: string) => {
    setHoleDiaInput(raw);
    const res = validateHoleDiameter(raw);
    if (!res.valid) {
      setHoleDiaError(res.error ?? '孔徑格式不正確');
      return;
    }
    setHoleDiaError(null);
    onUpdateHole({ diameter: res.value! });
  };

  const frameDef = getFrameDefinition(project.frame.type);
  const isAutoObjectsContour =
    project.frame.type === 'custom-bezier' &&
    project.frame.contourOrigin?.mode === 'auto-objects';
  const frameDisplayName =
    project.frame.type === 'custom-bezier' &&
    project.frame.contourOrigin?.mode === 'preset-frame'
      ? `${getFrameDefinition(project.frame.contourOrigin.baseFrameType).name}（已依吊孔調整）`
      : isAutoObjectsContour
      ? '圖文貼合外框'
      : frameDef.name;
  const selectedIds =
    selection?.kind === 'object'
      ? [selection.id]
      : selection?.kind === 'objects'
      ? selection.ids
      : [];
  const selectedIdSet = new Set(selectedIds);
  const selectedObj =
    selection?.kind === 'object'
      ? project.objects.find((o) => o.id === selection.id) ?? null
      : null;
  const selectedObjects =
    selection?.kind === 'objects'
      ? project.objects.filter((o) => selectedIdSet.has(o.id))
      : [];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-80">
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 lg:hidden">
        <span className="text-sm font-semibold text-slate-900">屬性與圖層設定</span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="關閉屬性面板"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 divide-y divide-slate-200 overflow-y-auto">
        {/* Section 1: Dimensions & Frame */}
        <section className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">成品尺寸與外框</h2>
            <span className="text-[11px] text-slate-500">
              {frameDisplayName} · 上限 {MAX_DIMENSION_MM} mm
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="dim-width-mm"
                className="block text-[11px] font-medium text-slate-600"
              >
                寬度 (mm)
              </label>
              <input
                id="dim-width-mm"
                type="number"
                min={MIN_DIMENSION_MM}
                max={MAX_DIMENSION_MM}
                step="1"
                value={widthInput}
                onChange={(e) => handleWidthChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs leading-normal text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="dim-height-mm"
                className="block text-[11px] font-medium text-slate-600"
              >
                高度 (mm)
              </label>
              <input
                id="dim-height-mm"
                type="number"
                min={MIN_DIMENSION_MM}
                max={MAX_DIMENSION_MM}
                step="1"
                value={heightInput}
                onChange={(e) => handleHeightChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs leading-normal text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {dimError && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
              {dimError}
            </p>
          )}

          {frameDef.supportsCornerRadius && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span>外框圓角半徑</span>
                <span className="font-mono-tabular font-medium text-slate-800">
                  {project.frame.cornerRadius} mm
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.min(20, Math.floor(Math.min(project.width, project.height) / 2))}
                step={0.5}
                value={project.frame.cornerRadius}
                onChange={(e) => onUpdateFrameCornerRadius(Number(e.target.value))}
                className="mt-1.5 w-full accent-slate-900"
              />
            </div>
          )}

          {project.frame.type === 'custom-bezier' && onOpenBezierEdit && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-2">
              <span className="font-mono-tabular text-[11px] font-medium text-blue-900">
                共 {project.frame.customBezierPoints?.length ?? 0} 個貝茲節點
              </span>
              <button
                type="button"
                onClick={() => {
                  onOpenBezierEdit();
                  onCloseMobile?.();
                }}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <PenTool className="h-3 w-3" />
                開啟節點編輯
              </button>
            </div>
          )}
        </section>

        {/* Section 2: Selected Object OR Hole Inspector */}
        {selectedObj ? (
          <section className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900">
                {selectedObj.type === 'text'
                  ? '文字物件屬性'
                  : selectedObj.shape === 'custom-svg'
                  ? `自訂 SVG · ${selectedObj.customSvg?.name ?? '圖案'}`
                  : `圖案屬性 · ${getSymbolDefinition(selectedObj.shape).name}`}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onCenterObject(selectedObj.id)}
                  title="置中於畫布"
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateObject(selectedObj.id)}
                  title="複製物件 (Ctrl+D)"
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteObject(selectedObj.id)}
                  title="刪除物件 (Delete)"
                  className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Position & Rotation */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="block text-[11px] text-slate-600">
                <span>X (mm)</span>
                <DraftNumberInput
                  resetKey={selectedObj.id}
                  value={selectedObj.x}
                  precision={2}
                  allowNegative
                  onChange={(v) => onUpdateObject(selectedObj.id, { x: v })}
                  ariaLabel="物件 X 座標 (mm)"
                />
              </div>
              <div className="block text-[11px] text-slate-600">
                <span>Y (mm)</span>
                <DraftNumberInput
                  resetKey={selectedObj.id}
                  value={selectedObj.y}
                  precision={2}
                  allowNegative
                  onChange={(v) => onUpdateObject(selectedObj.id, { y: v })}
                  ariaLabel="物件 Y 座標 (mm)"
                />
              </div>
              <div className="block text-[11px] text-slate-600">
                <span>角度 (°)</span>
                <DraftNumberInput
                  resetKey={selectedObj.id}
                  value={selectedObj.rotation}
                  precision={1}
                  allowNegative
                  onChange={(v) => onUpdateObject(selectedObj.id, { rotation: v })}
                  ariaLabel="旋轉角度"
                />
              </div>
            </div>

            {/* Symbol-specific controls */}
            {selectedObj.type === 'symbol' && (
              <SymbolInspector
                key={selectedObj.id}
                obj={selectedObj}
                keepAspect={keepAspect}
                onToggleAspect={() => setKeepAspect((v) => !v)}
                onChange={(patch) => onUpdateObject(selectedObj.id, patch)}
                onGenerateContour={(paddingMm, useCurrentHole) =>
                  onGenerateContourForObject(selectedObj.id, paddingMm, useCurrentHole)
                }
              />
            )}

            {/* Text-specific controls */}
            {selectedObj.type === 'text' && (
              <TextInspector
                key={selectedObj.id}
                obj={selectedObj}
                fonts={fonts}
                onChange={(patch) => onUpdateObject(selectedObj.id, patch)}
                onGenerateContour={(paddingMm, useCurrentHole) =>
                  onGenerateContourForObject(selectedObj.id, paddingMm, useCurrentHole)
                }
              />
            )}
          </section>
        ) : selectedObjects.length >= 2 ? (
          <section className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900">
                已框選 {selectedObjects.length} 個物件
              </h2>
              <div className="flex items-center gap-1">
                {onDeleteObjects && (
                  <button
                    type="button"
                    onClick={() => onDeleteObjects(selectedObjects.map((o) => o.id))}
                    title="刪除選取物件 (Delete)"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    刪除所選
                  </button>
                )}
              </div>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              可於畫布拖曳任意所選物件一起移動，或點擊下方按鈕依所選圖案與文字一鍵產生外框。
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedObjects.map((o) => {
                const name =
                  o.type === 'text'
                    ? o.content.trim() || '文字'
                    : o.shape === 'custom-svg'
                    ? o.customSvg?.name ?? '自訂圖案'
                    : getSymbolDefinition(o.shape).name;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onSelect({ kind: 'object', id: o.id })}
                    title="切換為單獨編輯此物件"
                    className="max-w-[140px] truncate rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-blue-900 hover:bg-blue-100"
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            {onGenerateContourForObjects && (
              <div className="mt-3">
                <AutoContourBox
                  label="一鍵產生圓滑外框"
                  onGenerate={(paddingMm, useCurrentHole) =>
                    onGenerateContourForObjects(
                      selectedObjects.map((o) => o.id),
                      paddingMm,
                      useCurrentHole
                    )
                  }
                />
              </div>
            )}
          </section>
        ) : (
          <section className="p-4">
            <p className="text-xs leading-relaxed text-slate-500">
              於畫布拖曳框選多個圖案／文字，或點選任一物件、吊孔（支援 Shift 加選），即可精確編輯或一鍵產生圓滑外框。
            </p>
          </section>
        )}

        {/* Section 3: Hanging Hole Controls */}
        <section
          className={`p-4 ${
            selection?.kind === 'hole' ? 'bg-blue-50/40' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">吊孔設定 (HOLE)</h2>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={project.hole.enabled}
                onChange={(e) => onUpdateHole({ enabled: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600"
              />
              <span>啟用吊孔</span>
            </label>
          </div>

          {project.hole.enabled && (
            <div className="mt-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <label className="block text-[11px] text-slate-600">
                  <span>孔徑 (mm)</span>
                  <input
                    type="number"
                    step="0.5"
                    min={MIN_HOLE_DIAMETER_MM}
                    max={MAX_HOLE_DIAMETER_MM}
                    value={holeDiaInput}
                    onChange={(e) => handleHoleDiameterChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono-tabular text-xs leading-normal text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <div className="block text-[11px] text-slate-600">
                  <span>X (mm)</span>
                  <DraftNumberInput
                    value={project.hole.x}
                    min={0}
                    max={project.width}
                    precision={2}
                    onChange={(v) => onUpdateHole({ x: v })}
                    ariaLabel="吊孔 X 座標 (mm)"
                  />
                </div>
                <div className="block text-[11px] text-slate-600">
                  <span>Y (mm)</span>
                  <DraftNumberInput
                    value={project.hole.y}
                    min={0}
                    max={project.height}
                    precision={2}
                    onChange={(v) => onUpdateHole({ y: v })}
                    ariaLabel="吊孔 Y 座標 (mm)"
                  />
                </div>
              </div>
              {holeDiaError && (
                <p className="text-[11px] text-red-600">{holeDiaError}</p>
              )}
              <p className="text-[11px] leading-relaxed text-slate-500">
                {isAutoObjectsContour
                  ? '目前為圖文自動外框：移動藍色吊孔後，可點擊下方按鈕依現有圖案／文字與新吊孔重繪圓弧外框。'
                  : '拖曳畫布上的藍色吊孔（或修改座標）後，將依原外框保留主體形狀並修正新吊孔附近的圓弧外框。'}
              </p>
              {(!isAutoObjectsContour || project.objects.length > 0) && (
                <button
                  type="button"
                  disabled={holeContourBusy}
                  onClick={async () => {
                    if (holeContourBusy) return;
                    setHoleContourBusy(true);
                    try {
                      await onRegenerateContourForCurrentHole();
                    } finally {
                      setHoleContourBusy(false);
                    }
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Spline className="h-3.5 w-3.5" />
                  {holeContourBusy
                    ? '正在修正吊孔外框…'
                    : isAutoObjectsContour
                    ? '依目前吊孔重繪圖文外框'
                    : '依目前吊孔位置修正原外框'}
                </button>
              )}
              <button
                type="button"
                onClick={onResetHoleToDefault}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                重設吊孔至外框預設上方安全位置
              </button>
            </div>
          )}
        </section>

        {/* Section 4: Layer Stack */}
        <section className="p-4">
          <h2 className="text-xs font-semibold text-slate-900">
            圖層與物件順序（{project.objects.length} 個雕刻物件）
          </h2>
          <div className="mt-2.5 space-y-1.5">
            {project.objects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400">
                尚未新增圖案或文字
              </p>
            ) : (
              [...project.objects].reverse().map((obj, revIdx) => {
                const isSelected = selectedIdSet.has(obj.id);
                const isTop = revIdx === 0;
                const isBottom = revIdx === project.objects.length - 1;
                const label =
                  obj.type === 'text'
                    ? `文字：${obj.content.trim() || '（空白）'}`
                    : obj.shape === 'custom-svg'
                    ? `SVG：${obj.customSvg?.name ?? '自訂圖案'}`
                    : `圖案：${getSymbolDefinition(obj.shape).name}`;

                return (
                  <div
                    key={obj.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50 text-blue-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.shiftKey) {
                          const next = isSelected
                            ? selectedIds.filter((id) => id !== obj.id)
                            : [...selectedIds, obj.id];
                          if (next.length === 0) onSelect(null);
                          else if (next.length === 1) onSelect({ kind: 'object', id: next[0] });
                          else onSelect({ kind: 'objects', ids: next });
                          return;
                        }
                        onSelect({ kind: 'object', id: obj.id });
                      }}
                      className="min-w-0 flex-1 truncate text-left font-medium"
                    >
                      {label}
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={isTop}
                        onClick={() => onReorderObject(obj.id, 'up')}
                        title="上移一層"
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={isBottom}
                        onClick={() => onReorderObject(obj.id, 'down')}
                        title="下移一層"
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteObject(obj.id)}
                        title="刪除"
                        className="rounded p-1 text-red-500 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {/* Fixed Structural Layers */}
            {project.hole.enabled && (
              <button
                type="button"
                onClick={() => onSelect({ kind: 'hole' })}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                  selection?.kind === 'hole'
                    ? 'border-blue-500 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-slate-50/70 text-slate-600'
                }`}
              >
                <span className="font-medium">HOLE · 吊孔切割路徑</span>
                <span className="font-mono-tabular text-[11px]">Ø {project.hole.diameter}mm</span>
              </button>
            )}
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-600">
              <span className="font-medium">CUT · 外框切割路徑</span>
              <span className="text-[11px]">{frameDisplayName}</span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
};

function AutoContourBox({
  label,
  onGenerate,
}: {
  label: string;
  onGenerate: (paddingMm: number, useCurrentHolePosition: boolean) => Promise<void>;
}) {
  const [paddingMm, setPaddingMm] = useState(2.2);
  const [useCurrentHole, setUseCurrentHole] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onGenerate(paddingMm, useCurrentHole);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-blue-950">
        <span>依外型自動生成雷切外框</span>
        <span className="font-mono-tabular text-blue-700">留邊 {paddingMm} mm</span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1">
        {[
          { val: 1.4, text: '極貼 1.4mm' },
          { val: 2.2, text: '標準 2.2mm' },
          { val: 3.2, text: '加厚 3.2mm' },
        ].map((opt) => (
          <button
            key={opt.val}
            type="button"
            onClick={() => setPaddingMm(opt.val)}
            className={`rounded border py-1 text-[10px] font-medium transition-colors whitespace-nowrap ${
              paddingMm === opt.val
                ? 'border-blue-500 bg-white text-blue-800 shadow-2xs'
                : 'border-transparent bg-blue-100/50 text-slate-600 hover:bg-white/70'
            }`}
          >
            {opt.text}
          </button>
        ))}
      </div>
      <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700">
        <input
          type="checkbox"
          checked={useCurrentHole}
          onChange={(e) => setUseCurrentHole(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600"
        />
        <span>依目前自訂吊孔位置產生圓弧外框</span>
      </label>
      <button
        type="button"
        disabled={busy}
        onClick={handleClick}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
      >
        <Spline className="h-3.5 w-3.5" />
        {busy ? '正在運算圓弧與輪廓…' : label}
      </button>
    </div>
  );
}

function SymbolInspector({
  obj,
  keepAspect,
  onToggleAspect,
  onChange,
  onGenerateContour,
}: {
  obj: SymbolObject;
  keepAspect: boolean;
  onToggleAspect: () => void;
  onChange: (patch: Partial<SymbolObject>) => void;
  onGenerateContour: (paddingMm: number, useCurrentHolePosition: boolean) => Promise<void>;
}) {
  const symDef = getSymbolDefinition(obj.shape);

  const handleWidthChange = (val: number) => {
    const w = Math.max(MIN_OBJECT_SIZE_MM, Math.min(78, val));
    if (keepAspect && obj.width > 0) {
      const ratio = obj.height / obj.width;
      onChange({ width: w, height: Number((w * ratio).toFixed(2)) });
    } else {
      onChange({ width: w });
    }
  };

  const handleHeightChange = (val: number) => {
    const h = Math.max(MIN_OBJECT_SIZE_MM, Math.min(78, val));
    if (keepAspect && obj.height > 0) {
      const ratio = obj.width / obj.height;
      onChange({ height: h, width: Number((h * ratio).toFixed(2)) });
    } else {
      onChange({ height: h });
    }
  };

  return (
    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
      <div className="flex items-end gap-2">
        <div className="flex-1 text-[11px] text-slate-600">
          <span>寬度 (mm)</span>
          <DraftNumberInput
            resetKey={obj.id}
            value={obj.width}
            min={MIN_OBJECT_SIZE_MM}
            max={78}
            precision={2}
            onChange={handleWidthChange}
            ariaLabel="圖案寬度 (mm)"
          />
        </div>
        <button
          type="button"
          onClick={onToggleAspect}
          title={keepAspect ? '已鎖定等比例縮放' : '自由縮放寬高'}
          className={`mb-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
            keepAspect
              ? 'border-blue-500 bg-blue-50 text-blue-700'
              : 'border-slate-200 text-slate-500 hover:bg-slate-50'
          }`}
        >
          {keepAspect ? <Link2 className="h-3.5 w-3.5" /> : <Link2Off className="h-3.5 w-3.5" />}
        </button>
        <div className="flex-1 text-[11px] text-slate-600">
          <span>高度 (mm)</span>
          <DraftNumberInput
            resetKey={obj.id}
            value={obj.height}
            min={MIN_OBJECT_SIZE_MM}
            max={78}
            precision={2}
            onChange={handleHeightChange}
            ariaLabel="圖案高度 (mm)"
          />
        </div>
      </div>

      {obj.shape !== 'custom-svg' && symDef.canFill && (
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onChange({ filled: true })}
            className={`flex-1 rounded-md py-1 text-xs font-medium ${
              obj.filled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            實心雕刻
          </button>
          <button
            type="button"
            onClick={() => onChange({ filled: false })}
            className={`flex-1 rounded-md py-1 text-xs font-medium ${
              !obj.filled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            空心線條
          </button>
        </div>
      )}

      {obj.shape !== 'custom-svg' && (!obj.filled || !symDef.canFill) && (
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span>線條粗細</span>
            <span className="font-mono-tabular font-medium text-slate-800">
              {obj.strokeWidth} mm
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={2.5}
            step={0.1}
            value={obj.strokeWidth}
            onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
            className="mt-1 w-full accent-slate-900"
          />
        </div>
      )}
      <AutoContourBox
        label="一鍵產生圓滑外框"
        onGenerate={onGenerateContour}
      />
    </div>
  );
}

function TextInspector({
  obj,
  fonts,
  onChange,
  onGenerateContour,
}: {
  obj: TextObject;
  fonts: FontOption[];
  onChange: (patch: Partial<TextObject>) => void;
  onGenerateContour: (paddingMm: number, useCurrentHolePosition: boolean) => Promise<void>;
}) {
  return (
    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
      <div>
        <label className="block text-[11px] font-medium text-slate-600">
          文字內容
        </label>
        <textarea
          rows={2}
          value={obj.content}
          onChange={(e) => onChange({ content: e.target.value })}
          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
        />
        {obj.content.trim().length === 0 && (
          <p className="mt-1 text-[11px] text-amber-700">文字內容目前為空白</p>
        )}
      </div>

      <div>
        <label className="block text-[11px] font-medium text-slate-600">字型</label>
        <select
          value={obj.fontId}
          onChange={(e) => onChange({ fontId: e.target.value })}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
        >
          {fonts.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}（{f.categoryLabel}）
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="block text-[11px] text-slate-600">
          <span>字體大小 (mm)</span>
          <NumericStepperInput
            resetKey={obj.id}
            value={obj.fontSize}
            min={MIN_FONT_SIZE_MM}
            max={MAX_FONT_SIZE_MM}
            step={0.5}
            precision={1}
            label="字體大小"
            onChange={(v) => onChange({ fontSize: v })}
          />
        </div>

        <div>
          <span className="block text-[11px] text-slate-600">樣式與對齊</span>
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChange({ bold: !obj.bold })}
              className={`h-9 lg:h-8 flex-1 rounded-md border text-xs font-bold ${
                obj.bold
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="粗體"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => onChange({ italic: !obj.italic })}
              className={`h-9 lg:h-8 flex-1 rounded-md border text-xs italic font-serif ${
                obj.italic
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="斜體"
            >
              I
            </button>
          </div>
        </div>
      </div>

      {/* Line Height & Letter Spacing */}
      <div className="grid grid-cols-2 gap-2">
        <div className="block text-[11px] text-slate-600">
          <span>行距 (倍數)</span>
          <NumericStepperInput
            resetKey={obj.id}
            value={obj.lineHeight ?? 1.25}
            min={0.7}
            max={3.0}
            step={0.05}
            precision={2}
            label="行距"
            onChange={(v) => onChange({ lineHeight: v })}
          />
        </div>
        <div className="block text-[11px] text-slate-600">
          <span>字元間距 (mm)</span>
          <NumericStepperInput
            resetKey={obj.id}
            value={obj.letterSpacing ?? 0}
            min={-2}
            max={15}
            step={0.1}
            precision={2}
            allowNegative
            label="字元間距"
            onChange={(v) => onChange({ letterSpacing: v })}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onChange({ align: 'left' })}
            className={`flex flex-1 justify-center rounded-md py-1 ${
              obj.align === 'left' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
            title="靠左對齊"
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange({ align: 'center' })}
            className={`flex flex-1 justify-center rounded-md py-1 ${
              obj.align === 'center' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
            title="置中對齊"
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange({ align: 'right' })}
            className={`flex flex-1 justify-center rounded-md py-1 ${
              obj.align === 'right' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
            title="靠右對齊"
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-1 items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onChange({ filled: true })}
            className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
              obj.filled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            填滿
          </button>
          <button
            type="button"
            onClick={() => onChange({ filled: false })}
            className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
              !obj.filled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            空心
          </button>
        </div>
      </div>

      {!obj.filled && (
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span>文字外框線寬</span>
            <span className="font-mono-tabular font-medium text-slate-800">
              {obj.strokeWidth} mm
            </span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1.5}
            step={0.05}
            value={obj.strokeWidth}
            onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
            className="mt-1 w-full accent-slate-900"
          />
        </div>
      )}
      <AutoContourBox
        label="一鍵產生圓滑外框"
        onGenerate={onGenerateContour}
      />
    </div>
  );
}

function normalizeNumericDraft(raw: string): string {
  return raw
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[－﹣—−]/g, '-');
}

function formatCleanNumber(val: number, precision: number): string {
  if (!Number.isFinite(val)) return '0';
  return String(Number(val.toFixed(precision)));
}

function clampAndRound(
  val: number,
  min: number | undefined,
  max: number | undefined,
  precision: number
): number {
  let next = val;
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  return Number(next.toFixed(precision));
}

function isIntermediateDraft(text: string): boolean {
  return text === '' || text === '-' || text === '.' || text === '-.';
}

function NumericStepperInput({
  value,
  onChange,
  min,
  max,
  step,
  precision = 2,
  allowNegative = false,
  label,
  resetKey,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step: number;
  precision?: number;
  allowNegative?: boolean;
  label: string;
  resetKey?: string;
}) {
  const [draft, setDraft] = useState(() => formatCleanNumber(value, precision));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatCleanNumber(value, precision));
    }
  }, [value, focused, precision]);

  useEffect(() => {
    setFocused(false);
    setDraft(formatCleanNumber(value, precision));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeNumericDraft(e.target.value);
    const pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
    if (!pattern.test(normalized)) return;

    setDraft(normalized);
    if (isIntermediateDraft(normalized)) return;

    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return;
    if ((min === undefined || parsed >= min) && (max === undefined || parsed <= max)) {
      onChange(Number(parsed.toFixed(precision)));
    }
  };

  const commitDraft = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (isIntermediateDraft(trimmed)) {
      setDraft(formatCleanNumber(value, precision));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(formatCleanNumber(value, precision));
      return;
    }
    const next = clampAndRound(parsed, min, max, precision);
    onChange(next);
    setDraft(formatCleanNumber(next, precision));
  };

  const stepBy = (dir: -1 | 1) => {
    const trimmed = draft.trim();
    const parsed = !isIntermediateDraft(trimmed) ? Number(trimmed) : NaN;
    const base = Number.isFinite(parsed) ? parsed : value;
    const next = clampAndRound(base + dir * step, min, max, precision);
    onChange(next);
    setDraft(formatCleanNumber(next, precision));
  };

  return (
    <div className="mt-1 flex h-9 lg:h-8 items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-500">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => stepBy(-1)}
        disabled={min !== undefined && value <= min}
        title={`減少${label}`}
        aria-label={`減少${label}`}
        className="flex w-7 shrink-0 touch-manipulation items-center justify-center border-r border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 active:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Minus className="h-3 w-3" />
      </button>
      <input
        type="text"
        inputMode={allowNegative ? 'text' : 'decimal'}
        aria-label={label}
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={handleInputChange}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            stepBy(1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            stepBy(-1);
          }
        }}
        className="min-w-0 flex-1 bg-transparent px-1 text-center font-mono-tabular text-xs leading-normal text-slate-900 focus:outline-none"
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => stepBy(1)}
        disabled={max !== undefined && value >= max}
        title={`增加${label}`}
        aria-label={`增加${label}`}
        className="flex w-7 shrink-0 touch-manipulation items-center justify-center border-l border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 active:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

function DraftNumberInput({
  value,
  onChange,
  min,
  max,
  precision = 2,
  allowNegative = false,
  ariaLabel,
  resetKey,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  precision?: number;
  allowNegative?: boolean;
  ariaLabel: string;
  resetKey?: string;
}) {
  const [draft, setDraft] = useState(() => formatCleanNumber(value, precision));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatCleanNumber(value, precision));
    }
  }, [value, focused, precision]);

  useEffect(() => {
    setFocused(false);
    setDraft(formatCleanNumber(value, precision));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeNumericDraft(e.target.value);
    const pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
    if (!pattern.test(normalized)) return;

    setDraft(normalized);
    if (isIntermediateDraft(normalized)) return;

    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return;
    if ((min === undefined || parsed >= min) && (max === undefined || parsed <= max)) {
      onChange(Number(parsed.toFixed(precision)));
    }
  };

  const commitDraft = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (isIntermediateDraft(trimmed)) {
      setDraft(formatCleanNumber(value, precision));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(formatCleanNumber(value, precision));
      return;
    }
    const next = clampAndRound(parsed, min, max, precision);
    onChange(next);
    setDraft(formatCleanNumber(next, precision));
  };

  return (
    <input
      type="text"
      inputMode={allowNegative ? 'text' : 'decimal'}
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={handleChange}
      onBlur={commitDraft}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className="mt-1 h-9 lg:h-8 w-full rounded-lg border border-slate-300 px-2 font-mono-tabular text-xs leading-normal text-slate-900 focus:border-blue-500 focus:outline-none"
    />
  );
}

