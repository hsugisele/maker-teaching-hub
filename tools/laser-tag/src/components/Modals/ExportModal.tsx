import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_SVG_CUT_COLOR,
  DEFAULT_SVG_CUT_STROKE_MM,
  DEFAULT_SVG_ENGRAVE_COLOR,
  DEFAULT_SVG_HOLE_COLOR,
  MAX_DIMENSION_MM,
} from '../../data/constants';
import {
  generateKeychainSvg,
  triggerSvgDownload,
  type GeneratedSvgResult,
} from '../../features/svg-export/svgGenerator';
import {
  generateKeychainDxf,
  triggerDxfDownload,
} from '../../features/svg-export/dxfGenerator';
import type { KeychainProject, SvgExportOptions } from '../../types/design';

interface ExportModalProps {
  open: boolean;
  project: KeychainProject;
  onProjectNameChange: (name: string) => void;
  onClose: () => void;
  onAutoFix: () => void;
  onUploadCustomFont: (file: File) => Promise<void>;
  onExportSuccess: (fileName: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  project,
  onProjectNameChange,
  onClose,
  onAutoFix,
  onUploadCustomFont,
  onExportSuccess,
}) => {
  const [options, setOptions] = useState<SvgExportOptions>({
    convertTextToPath: true,
    convertSymbolsToOutline: true,
    cutColor: DEFAULT_SVG_CUT_COLOR,
    holeColor: DEFAULT_SVG_HOLE_COLOR,
    engraveColor: DEFAULT_SVG_ENGRAVE_COLOR,
    cutStrokeWidthMm: DEFAULT_SVG_CUT_STROKE_MM,
    includeBackgroundRef: false,
    flattenSvgToPolylines: false,
  });

  const [result, setResult] = useState<GeneratedSvgResult | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fontMsg, setFontMsg] = useState<string | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setIsGenerating(true);
    generateKeychainSvg(project, options)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch(() => {
        if (active) setExportErr('產生 SVG 預覽時發生錯誤，請檢查設計內容。');
      })
      .finally(() => {
        if (active) setIsGenerating(false);
      });
    return () => {
      active = false;
    };
  }, [open, project, options]);

  if (!open) return null;

  const hasBlockingErrors = (result?.validationErrors.length ?? 0) > 0;
  const incompleteTextPaths =
    options.convertTextToPath &&
    (result?.textReport.some((r) => !r.canConvertToPath) ?? false);

  const handleDownload = async () => {
    setExportErr(null);
    try {
      const fresh = await generateKeychainSvg(project, options);
      if (fresh.validationErrors.length > 0) {
        setResult(fresh);
        setExportErr('目前設計仍有邊界或尺寸錯誤，無法匯出。請先修正問題。');
        return;
      }
      triggerSvgDownload(fresh.svgString, project.projectName);
      const safeName =
        project.projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-') ||
        'keychain-design';
      onExportSuccess(`${safeName}.svg`);
      onClose();
    } catch {
      setExportErr('下載 SVG 檔案失敗，請稍後再試。');
    }
  };

  const handleDownloadDxf = async () => {
    setExportErr(null);
    try {
      const freshDxf = await generateKeychainDxf(project, options);
      if (freshDxf.validationErrors.length > 0) {
        setExportErr('目前設計仍有邊界或尺寸錯誤，無法匯出。請先修正問題。');
        return;
      }
      triggerDxfDownload(freshDxf.dxfString, project.projectName);
      const safeName =
        project.projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-') ||
        'keychain-design';
      onExportSuccess(`${safeName}.dxf`);
      onClose();
    } catch {
      setExportErr('下載 DXF 檔案失敗，請稍後再試。');
    }
  };

  const handleCopySource = async () => {
    if (!result?.svgString) return;
    try {
      await navigator.clipboard.writeText(result.svgString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setExportErr('無法存取剪貼簿，請改用直接下載 SVG。');
    }
  };

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await onUploadCustomFont(file);
      setFontMsg(`已載入字型「${file.name}」。請將中文文字物件切換為該字型後即可轉 Path。`);
    } catch (err) {
      setFontMsg(err instanceof Error ? err.message : '字型檔解析失敗');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-bold text-slate-900">
              匯出雷射加工 SVG 檔案
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              輸出實體尺寸：<span className="font-mono-tabular font-semibold text-slate-800">{project.width} × {project.height} mm</span> · viewBox=&quot;0 0 {project.width} {project.height}&quot;
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉匯出視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* File Name */}
          <div className="flex items-center gap-3">
            <label
              htmlFor="export-filename-input"
              className="shrink-0 text-xs font-semibold text-slate-700"
            >
              匯出檔名
            </label>
            <div className="flex flex-1 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 focus-within:border-blue-500">
              <input
                id="export-filename-input"
                type="text"
                value={project.projectName}
                onChange={(e) => onProjectNameChange(e.target.value)}
                placeholder="keychain-design"
                className="w-full text-xs font-medium text-slate-900 focus:outline-none"
              />
              <span className="ml-1 font-mono text-xs text-slate-400">.svg</span>
            </div>
          </div>

          {/* 1. Pre-export Validation */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800">1. 匯出前安全檢查</h3>
              {hasBlockingErrors && (
                <button
                  type="button"
                  onClick={onAutoFix}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  一鍵修正超出範圍
                </button>
              )}
            </div>

            {hasBlockingErrors ? (
              <ul className="mt-2.5 space-y-1.5 text-xs text-red-700">
                {result?.validationErrors.map((err, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{err}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>外框封閉路徑、吊孔安全距離與尺寸上限（≤{MAX_DIMENSION_MM}mm）檢查通過。</span>
              </div>
            )}
          </section>

          {/* 2. Text & Symbol Outline Conversion */}
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-semibold text-slate-800">2. 文字與圖案轉外框設定</h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOptions((o) => ({ ...o, convertTextToPath: true }))}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  options.convertTextToPath
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                文字轉向量 Path（優先推薦）
              </button>
              <button
                type="button"
                onClick={() => setOptions((o) => ({ ...o, convertTextToPath: false }))}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  !options.convertTextToPath
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                保留為 SVG &lt;text&gt; 備用模式
              </button>
            </div>

            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={options.convertSymbolsToOutline ?? true}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, convertSymbolsToOutline: e.target.checked }))
                }
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
              />
              <span>
                <strong className="font-semibold text-slate-900">圖案自動轉成閉合外框（筆畫外框化，推薦開啟）</strong>
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  匯出 SVG 時先將所有內建圖案、手繪筆刷與自訂 SVG 的線條筆畫展開並合併為閉合外框路徑，避免匯入雷切或繪圖軟體後線寬消失。
                </span>
              </span>
            </label>

            <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(options.flattenSvgToPolylines)}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, flattenSvgToPolylines: e.target.checked }))
                }
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
              />
              <span>
                <strong className="font-semibold text-slate-900">舊版 SVG 純折線模式（展開貝茲曲線與填色）</strong>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  若較舊版本 AutoLaser / 雷切軟體仍不支援 SVG 貝茲曲線或填色，可勾選此項或直接改下載下方 DXF 格式。
                </span>
              </span>
            </label>

            {isGenerating && (
              <p className="mt-3 text-xs font-medium text-blue-700">
                正在載入向量字型並準備 SVG 路徑資料...
              </p>
            )}

            {!isGenerating && result && result.textReport.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                {result.textReport.map((item) => (
                  <div
                    key={item.objectId}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="truncate font-medium text-slate-800">
                      「{item.content || '（空白）'}」· {item.fontName}
                    </span>
                    {options.convertTextToPath ? (
                      item.canConvertToPath ? (
                        <span className="shrink-0 font-medium text-emerald-700">
                          可轉為向量 Path
                        </span>
                      ) : (
                        <span className="shrink-0 text-amber-700">
                          {item.reason}（將保留 &lt;text&gt;）
                        </span>
                      )
                    ) : (
                      <span className="shrink-0 text-slate-500">保留為 SVG &lt;text&gt;</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {incompleteTextPaths && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">部分文字包含內建字型未收錄的字元（例如繁體中文）</p>
                <p className="mt-1 leading-relaxed text-amber-800">
                  為避免匯出空白路徑，系統已自動對無法轉 Path 的文字改用 SVG &lt;text&gt; 備用輸出。若您需要純 Path 輸出，請匯入支援中文的 .ttf / .otf 字型檔。
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={fontInputRef}
                    type="file"
                    accept=".ttf,.otf,.woff"
                    onChange={handleFontUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fontInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    匯入中文字型檔 (.ttf / .otf)
                  </button>
                  {fontMsg && <span className="text-[11px]">{fontMsg}</span>}
                </div>
              </div>
            )}
          </section>

          {/* 3. Laser Layer Colors & Stroke */}
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-semibold text-slate-800">3. 圖層顏色與切割線寬</h3>
            <p className="mt-1 text-[11px] text-slate-500">
              已完全打散群組並以顏色區分 <code className="font-mono">CUT</code>、<code className="font-mono">HOLE</code>、<code className="font-mono">ENGRAVE</code> 圖層，相容 AutoLaser 等雷射加工軟體。
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs text-slate-600">
                <span>CUT 外框顏色</span>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5">
                  <input
                    type="color"
                    value={options.cutColor}
                    onChange={(e) => setOptions((o) => ({ ...o, cutColor: e.target.value }))}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] text-slate-700">{options.cutColor}</span>
                </div>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-600">
                <span>HOLE 吊孔顏色</span>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5">
                  <input
                    type="color"
                    value={options.holeColor}
                    onChange={(e) => setOptions((o) => ({ ...o, holeColor: e.target.value }))}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] text-slate-700">{options.holeColor}</span>
                </div>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-600">
                <span>ENGRAVE 雕刻色</span>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5">
                  <input
                    type="color"
                    value={options.engraveColor}
                    onChange={(e) => setOptions((o) => ({ ...o, engraveColor: e.target.value }))}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] text-slate-700">{options.engraveColor}</span>
                </div>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-600">
                <span>切割線寬 (mm)</span>
                <input
                  type="number"
                  min={0.01}
                  max={1}
                  step={0.05}
                  value={options.cutStrokeWidthMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      setOptions((o) => ({ ...o, cutStrokeWidthMm: v }));
                    }
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono-tabular text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* 4. SVG Source Preview */}
          <div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <Code2 className="h-3.5 w-3.5" />
                {showCode ? '隱藏 SVG 原始碼' : '檢視 SVG 原始碼'}
              </button>
              {showCode && (
                <button
                  type="button"
                  onClick={handleCopySource}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? '已複製' : '複製原始碼'}
                </button>
              )}
            </div>
            {showCode && result && (
              <pre className="mt-2 max-h-48 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                {result.svgString}
              </pre>
            )}
          </div>

          {exportErr && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {exportErr}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={hasBlockingErrors || isGenerating}
            onClick={handleDownloadDxf}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-600 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
          >
            <Download className="h-4 w-4" />
            下載 DXF（AutoLaser 推薦）
          </button>
          <button
            type="button"
            disabled={hasBlockingErrors || isGenerating}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Download className="h-4 w-4" />
            {isGenerating ? '處理向量中...' : '確認下載 SVG'}
          </button>
        </div>
      </div>
    </div>
  );
};
