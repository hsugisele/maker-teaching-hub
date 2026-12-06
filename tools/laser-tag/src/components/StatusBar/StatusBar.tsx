import React from 'react';
import { AlertTriangle, CheckCircle2, Wrench } from 'lucide-react';
import type { ValidationIssue } from '../../types/design';

interface StatusBarProps {
  width: number;
  height: number;
  zoom: number;
  issues: ValidationIssue[];
  storageWarning: string | null;
  onAutoFixAll: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  width,
  height,
  zoom,
  issues,
  storageWarning,
  onAutoFixAll,
}) => {
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const firstIssue = errors[0] ?? warnings[0];
  const hasAutoFixable = issues.some((i) => i.canAutoFix);

  return (
    <footer className="z-20 flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-200 bg-white px-4 py-1.5 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono-tabular font-semibold text-slate-900">
          {width} × {height} mm
        </span>
        <span className="text-slate-300" aria-hidden="true">
          |
        </span>
        <span className="font-mono-tabular text-slate-500">
          檢視縮放 {Math.round(zoom * 100)}%
        </span>
        <span className="hidden md:inline text-slate-300" aria-hidden="true">
          |
        </span>
        <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-red-600" />
            CUT 外框切割
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-blue-600" />
            HOLE 吊孔切割
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-slate-900" />
            ENGRAVE 雷雕內容
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {storageWarning && (
          <span className="text-[11px] text-amber-700">{storageWarning}</span>
        )}

        {errors.length > 0 ? (
          <div className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="max-w-xs truncate font-medium sm:max-w-md">
              {firstIssue?.message}
              {errors.length > 1 ? `（共 ${errors.length} 項問題）` : ''}
            </span>
            {hasAutoFixable && (
              <button
                type="button"
                onClick={onAutoFixAll}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <Wrench className="h-3 w-3" />
                一鍵修正
              </button>
            )}
          </div>
        ) : warnings.length > 0 ? (
          <div className="flex items-center gap-1.5 text-amber-700">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="max-w-xs truncate sm:max-w-md">{firstIssue?.message}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>尺寸與安全邊界檢查通過</span>
          </div>
        )}
      </div>
    </footer>
  );
};
