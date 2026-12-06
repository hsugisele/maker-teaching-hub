import React, { useRef, useState } from 'react';
import {
  Download,
  FileUp,
  FileDown,
  PlayCircle,
  Redo2,
  RotateCcw,
  Undo2,
  SlidersHorizontal,
  Layers,
} from 'lucide-react';

interface TopBarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onResetBlank: () => void;
  onResetSample: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenExport: () => void;
  onOpenGuide: () => void;
  errorCount: number;
  onToggleLeftDrawer: () => void;
  onToggleRightDrawer: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onProjectNameChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetBlank,
  onResetSample,
  onExportJson,
  onImportJson,
  onOpenExport,
  onOpenGuide,
  errorCount,
  onToggleLeftDrawer,
  onToggleRightDrawer,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
  };

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-5">
      {/* Zone 1: Brand & Mobile Drawer Triggers */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onToggleLeftDrawer}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
          title="開啟素材工具箱"
          aria-label="開啟素材工具箱"
        >
          <Layers className="h-4 w-4" />
        </button>

        <div className="flex shrink-0 items-center gap-2">
          <svg
            viewBox="0 0 28 28"
            className="h-7 w-7 shrink-0 text-slate-900"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="2.5"
              y="2.5"
              width="23"
              height="23"
              rx="6"
              stroke="#DC2626"
              strokeWidth="1.75"
            />
            <circle cx="14" cy="7.5" r="2" stroke="#2563EB" strokeWidth="1.75" />
            <path
              d="M14 12.5 L15.6 15.8 L19.2 16.3 L16.6 18.8 L17.2 22.4 L14 20.7 L10.8 22.4 L11.4 18.8 L8.8 16.3 L12.4 15.8 Z"
              fill="#0F172A"
            />
          </svg>
          <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap sm:text-base">
            雷雕鑰匙圈設計器
          </span>
        </div>

        <div className="hidden xl:flex shrink-0 items-center border-l border-slate-200 pl-3">
          <label htmlFor="project-name-input" className="sr-only">
            專案名稱
          </label>
          <input
            id="project-name-input"
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange(e.target.value)}
            placeholder="輸入作品名稱"
            className="w-36 rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-xs font-medium leading-normal text-slate-700 transition-colors hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Zone 2: Studio Editing Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="復原 (Ctrl+Z)"
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">復原</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="重做 (Ctrl+Y)"
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">重做</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="載入專案 JSON 檔"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">載入 JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            title="儲存專案 JSON 檔"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">存為 JSON</span>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Reset dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setConfirmResetOpen((v) => !v)}
            title="重新開始／清除畫布"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">重新開始</span>
          </button>

          {confirmResetOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setConfirmResetOpen(false)}
              />
              <div className="fixed right-3 top-[60px] z-50 w-60 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg sm:absolute sm:right-0 sm:top-11 sm:w-56">
                <p className="px-2 py-1 text-xs font-medium text-slate-500">
                  選擇重設方式
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetBlank();
                    setConfirmResetOpen(false);
                  }}
                  className="mt-1 flex w-full items-center justify-between rounded-lg px-2.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 sm:py-2"
                >
                  <span>清空畫布物件（空白開始）</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetSample();
                    setConfirmResetOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 sm:py-2"
                >
                  <span>還原預設範例設計</span>
                </button>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenGuide}
          title="開啟網站使用教學（動畫示範）"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
          aria-label="網站使用教學"
        >
          <PlayCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="sm:hidden">教學</span>
          <span className="hidden sm:inline">網站使用教學</span>
        </button>

        {/* Zone 3: Primary Action */}
        <button
          type="button"
          onClick={onOpenExport}
          className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
            errorCount > 0
              ? 'bg-amber-600 hover:bg-amber-700'
              : 'bg-slate-900 hover:bg-slate-800'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          <span>下載 SVG</span>
        </button>

        <button
          type="button"
          onClick={onToggleRightDrawer}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
          title="開啟屬性設定面板"
          aria-label="開啟屬性設定面板"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
