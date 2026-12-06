import React, { useState } from 'react';
import { Download, RotateCcw, Trophy } from 'lucide-react';
import { WinnerRecord } from '../types/raffle';
import { exportWinnersCSV, formatTimestamp, GAME_MODE_META } from '../utils/raffleEngine';
import { soundEngine } from '../utils/soundEngine';

interface WinnerLogSectionProps {
  winners: WinnerRecord[];
  isDrawing: boolean;
  onResetWinners: () => void;
}

export const WinnerLogSection: React.FC<WinnerLogSectionProps> = ({
  winners,
  isDrawing,
  onResetWinners,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <section
      id="winners-section"
      className="rounded-2xl bg-[#1D1944] border border-white/10 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="text-lg font-bold text-[#F8F7FF]">得獎紀錄榜</h2>
          <p className="mt-0.5 text-xs text-[#9D97C8]">
            即時記錄每輪得主 · 中獎者已自動移除剩餘抽獎券
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={winners.length === 0}
            onClick={() => {
              soundEngine.playClick();
              exportWinnersCSV(winners);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#100D2B] border border-[#35E7FF]/40 px-4 py-2 text-xs font-bold text-[#35E7FF] hover:bg-[#35E7FF]/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>匯出得獎結果 (CSV)</span>
          </button>

          {winners.length > 0 && (
            !confirmReset ? (
              <button
                type="button"
                disabled={isDrawing}
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmReset(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#100D2B] border border-white/15 px-4 py-2 text-xs font-bold text-[#C9C4F0] hover:border-[#FF4FA3]/60 hover:text-[#FF4FA3] transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>清除得獎紀錄</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-[#100D2B] border border-[#FF4FA3]/50 px-3 py-1.5">
                <span className="text-xs text-[#FF6B8B] font-medium whitespace-nowrap">
                  清除紀錄並還原全部抽獎券？
                </span>
                <button
                  type="button"
                  disabled={isDrawing}
                  onClick={() => {
                    soundEngine.playClick();
                    setConfirmReset(false);
                    onResetWinners();
                  }}
                  className="rounded-lg bg-[#FF4FA3] px-2.5 py-1 text-xs font-bold text-[#100D2B] whitespace-nowrap"
                >
                  確認
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-[#C9C4F0] whitespace-nowrap"
                >
                  取消
                </button>
              </div>
            )
          )}
        </div>
      </div>

      {winners.length === 0 ? (
        <div className="py-10 text-center text-sm text-[#9D97C8]">
          <Trophy className="mx-auto mb-2 h-7 w-7 text-[#7B74AB]" />
          <p>尚未抽出得獎者，點擊上方遊戲機台開始第一輪抽獎！</p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs font-semibold text-[#9D97C8]">
                <th className="py-2.5 pr-4 whitespace-nowrap">得獎順序</th>
                <th className="py-2.5 px-4 whitespace-nowrap">得獎者姓名</th>
                <th className="py-2.5 px-4 whitespace-nowrap">中獎抽獎券</th>
                <th className="py-2.5 px-4 whitespace-nowrap">遊戲模式</th>
                <th className="py-2.5 pl-4 text-right whitespace-nowrap">得獎時間</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-sm">
              {winners.map((w) => (
                <tr key={w.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 pr-4 font-mono-num text-xs font-bold text-[#FFE66D] whitespace-nowrap">
                    第 {w.order} 輪
                  </td>
                  <td className="py-3 px-4 font-bold text-[#F8F7FF] whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: w.color }}
                        aria-hidden="true"
                      />
                      <span>{w.participantName}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-xs font-bold text-[#65F5B1] whitespace-nowrap">
                    {w.ticketCode}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#C9C4F0] whitespace-nowrap">
                    {GAME_MODE_META[w.gameMode].label}
                  </td>
                  <td className="py-3 pl-4 text-right font-mono-num text-xs text-[#9D97C8] whitespace-nowrap">
                    {formatTimestamp(w.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
