import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Shuffle, Zap } from 'lucide-react';
import { Ticket } from '../../types/raffle';
import { soundEngine } from '../../utils/soundEngine';

interface LuckySlotMachineProps {
  activeTickets: Ticket[];
  isDrawing: boolean;
  onStartDraw: () => Ticket | null;
  onCompleteDraw: (ticket: Ticket) => void;
  onShuffle: () => void;
}

interface ReelCell {
  badge: string;
  title: string;
  sub: string;
  accent: string;
  isJackpot777?: boolean;
}

const CELL_HEIGHT = 92;
const VISIBLE_ROWS = 3; // Center row is index 1 (offset 1 * CELL_HEIGHT)

const FILLER_SYMBOLS = [
  { badge: '7', sub: 'LUCKY 7', accent: '#FFE66D' },
  { badge: 'BAR', sub: 'ARCADE', accent: '#FF4FA3' },
  { badge: '★', sub: 'STAR', accent: '#35E7FF' },
  { badge: '♦', sub: 'GEM', accent: '#65F5B1' },
  { badge: '⚡', sub: 'FEVER', accent: '#A78BFA' },
];

export const LuckySlotMachine: React.FC<LuckySlotMachineProps> = ({
  activeTickets,
  isDrawing,
  onStartDraw,
  onCompleteDraw,
  onShuffle,
}) => {
  const [reelOffsets, setReelOffsets] = useState<[number, number, number]>([0, 0, 0]);
  const [reelLocked, setReelLocked] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [jackpotLit, setJackpotLit] = useState(false);
  const [leverPulled, setLeverPulled] = useState(false);
  const [bulbPhase, setBulbPhase] = useState(0);
  const [winningPreview, setWinningPreview] = useState<Ticket | null>(null);
  const [statusText, setStatusText] = useState<string>('拉下搖桿或點擊按鈕，轉出 777 JACKPOT！');

  const animRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  // Marquee chasing lights
  useEffect(() => {
    const id = window.setInterval(() => {
      setBulbPhase((p) => (p + 1) % 3);
    }, jackpotLit ? 90 : isDrawing ? 130 : 420);
    return () => window.clearInterval(id);
  }, [isDrawing, jackpotLit]);

  // Build dynamic reel strips from activeTickets + jackpot/arcade symbols
  const reelStrips: [ReelCell[], ReelCell[], ReelCell[]] = useMemo(() => {
    const basePool = activeTickets.length > 0 ? activeTickets : [];

    const buildStrip = (reelIdx: number, winTicket: Ticket | null): ReelCell[] => {
      const strip: ReelCell[] = [];
      const loopLength = 24;

      for (let i = 0; i < loopLength; i++) {
        // Place the exact winning target cell at index 20 so deceleration lands right on it!
        if (i === 20 && winTicket) {
          if (reelIdx === 0) {
            strip.push({
              badge: '7',
              title: winTicket.participantName,
              sub: '幸運得主',
              accent: winTicket.color,
              isJackpot777: true,
            });
          } else if (reelIdx === 1) {
            strip.push({
              badge: '7',
              title: winTicket.code,
              sub: '中獎券號',
              accent: '#35E7FF',
              isJackpot777: true,
            });
          } else {
            strip.push({
              badge: '7',
              title: 'JACKPOT',
              sub: '連線大獎',
              accent: '#FFE66D',
              isJackpot777: true,
            });
          }
          continue;
        }

        if (basePool.length > 0 && i % 2 === 0) {
          const t = basePool[(i + reelIdx * 3) % basePool.length];
          strip.push({
            badge: t.code,
            title: t.participantName,
            sub: '抽獎候選',
            accent: t.color,
          });
        } else {
          const sym = FILLER_SYMBOLS[(i + reelIdx) % FILLER_SYMBOLS.length];
          strip.push({
            badge: sym.badge,
            title: sym.badge === '7' ? 'LUCKY 7' : sym.sub,
            sub: 'LUCKY SLOT',
            accent: sym.accent,
          });
        }
      }
      return strip;
    };

    return [
      buildStrip(0, winningPreview),
      buildStrip(1, winningPreview),
      buildStrip(2, winningPreview),
    ];
  }, [activeTickets, winningPreview]);

  // Reset idle offsets cleanly when tickets change and not drawing
  useEffect(() => {
    if (!isDrawing && !winningPreview) {
      setReelOffsets([0, 0, 0]);
      setReelLocked([false, false, false]);
      setStatusText(`已載入 ${activeTickets.length} 張抽獎券，隨時準備開轉！`);
    }
  }, [activeTickets, isDrawing, winningPreview]);

  const handlePullSlots = () => {
    if (isDrawing || activeTickets.length === 0) return;

    soundEngine.playClick();
    const winningTicket = onStartDraw();
    if (!winningTicket) return;

    clearAllTimers();
    setWinningPreview(winningTicket);
    setJackpotLit(false);
    setReelLocked([false, false, false]);
    setLeverPulled(true);
    setStatusText('三轉輪極速運轉中！');

    const leverReset = window.setTimeout(() => setLeverPulled(false), 450);
    timersRef.current.push(leverReset);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Target offset puts index 20 directly in the middle row (index 1 of 3 visible rows -> (20 - 1) * CELL_HEIGHT)
    const targetOffset = 19 * CELL_HEIGHT;

    if (prefersReducedMotion) {
      setReelOffsets([targetOffset, targetOffset, targetOffset]);
      setReelLocked([true, true, true]);
      setJackpotLit(true);
      setStatusText(`777 JACKPOT！恭喜 ${winningTicket.participantName}（${winningTicket.code}）`);
      soundEngine.playJackpotFanfare();
      const done = window.setTimeout(() => {
        setJackpotLit(false);
        setWinningPreview(null);
        onCompleteDraw(winningTicket);
      }, 800);
      timersRef.current.push(done);
      return;
    }

    const durations = [1450, 2250, 3650]; // Reel 3 takes extra dramatic suspense time!
    const startTime = performance.now();
    const lockedFlags: [boolean, boolean, boolean] = [false, false, false];
    let lastTickTime = 0;

    const animate = (now: number) => {
      const elapsed = now - startTime;

      const nextOffsets: [number, number, number] = [0, 0, 0];

      for (let r = 0; r < 3; r++) {
        const dur = durations[r];
        const t = Math.min(1, elapsed / dur);
        // Reel 3 has a stronger easeOutQuint curve for heart-pounding near-miss slowdown
        const eased = r === 2 ? 1 - Math.pow(1 - t, 4.5) : 1 - Math.pow(1 - t, 3.2);
        nextOffsets[r] = targetOffset * eased;

        if (t >= 1 && !lockedFlags[r]) {
          lockedFlags[r] = true;
          setReelLocked([lockedFlags[0], lockedFlags[1], lockedFlags[2]]);
          soundEngine.playReelStop(r);

          if (r === 0) {
            setStatusText(`第 1 輪鎖定：${winningTicket.participantName}！`);
          } else if (r === 1) {
            setStatusText(`雙 7 聽牌中！鎖定券號 ${winningTicket.code}，第 3 輪關鍵減速…`);
          } else if (r === 2) {
            setJackpotLit(true);
            setStatusText(`777 JACKPOT 連線成功！恭喜 ${winningTicket.participantName}！`);
            soundEngine.playJackpotFanfare();
            soundEngine.playWinFanfare();
          }
        }
      }

      setReelOffsets(nextOffsets);

      if (!lockedFlags[2] && now - lastTickTime > 95) {
        lastTickTime = now;
        soundEngine.playReelTick();
      }

      if (elapsed < durations[2]) {
        animRef.current = requestAnimationFrame(animate);
      } else {
        setReelOffsets([targetOffset, targetOffset, targetOffset]);
        const finishTimer = window.setTimeout(() => {
          setJackpotLit(false);
          setReelLocked([false, false, false]);
          setWinningPreview(null);
          onCompleteDraw(winningTicket);
        }, 950);
        timersRef.current.push(finishTimer);
      }
    };

    animRef.current = requestAnimationFrame(animate);
  };

  const doubleSevenTension = reelLocked[0] && reelLocked[1] && !reelLocked[2];

  return (
    <div className="flex flex-col items-center justify-center py-2 w-full">
      {/* Tension / Status Banner */}
      <div className="mb-3 h-7 flex items-center justify-center text-sm font-bold text-center">
        <span
          className={
            jackpotLit
              ? 'text-[#FFE66D] drop-shadow-[0_0_10px_rgba(255,230,109,0.7)]'
              : doubleSevenTension
              ? 'text-[#FF4FA3]'
              : 'text-[#35E7FF]'
          }
        >
          {statusText}
        </span>
      </div>

      {/* Slot Machine Cabinet + Side Lever */}
      <div className="relative flex items-center justify-center w-full max-w-[590px]">
        <div
          className={`relative flex-1 rounded-2xl border-2 bg-gradient-to-b from-[#1B1547] via-[#130E32] to-[#0D0A22] p-4 sm:p-5 transition-all duration-200 ${
            jackpotLit
              ? 'border-[#FFE66D] shadow-[0_0_55px_rgba(255,230,109,0.55)] animate-cabinet-shake'
              : doubleSevenTension
              ? 'border-[#FF4FA3] shadow-[0_0_40px_rgba(255,79,163,0.4)]'
              : 'border-[#FFE66D]/55 shadow-[0_0_36px_rgba(255,230,109,0.16)]'
          }`}
        >
          {/* Top Jackpot Marquee */}
          <div className="relative mb-4 rounded-xl bg-[#100D2B] border border-[#FFE66D]/40 px-4 py-2.5 flex items-center justify-between overflow-hidden">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((b) => (
                <span
                  key={b}
                  className={`h-2.5 w-2.5 rounded-full transition-colors ${
                    (b + bulbPhase) % 3 === 0
                      ? 'bg-[#FFE66D] shadow-[0_0_8px_#FFE66D]'
                      : 'bg-[#3C3570]'
                  }`}
                />
              ))}
            </div>

            <div className="text-center">
              <span
                className={`font-display text-base sm:text-lg font-black tracking-widest ${
                  jackpotLit
                    ? 'text-[#FFE66D] drop-shadow-[0_0_12px_#FFE66D]'
                    : 'bg-gradient-to-r from-[#FFE66D] via-[#FF4FA3] to-[#35E7FF] bg-clip-text text-transparent'
                }`}
              >
                {jackpotLit ? '777 JACKPOT!' : 'LUCKY 777 SLOTS'}
              </span>
            </div>

            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((b) => (
                <span
                  key={b}
                  className={`h-2.5 w-2.5 rounded-full transition-colors ${
                    (b + bulbPhase + 1) % 3 === 0
                      ? 'bg-[#FF4FA3] shadow-[0_0_8px_#FF4FA3]'
                      : 'bg-[#3C3570]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 3-Reel Window */}
          <div className="relative rounded-xl bg-[#09071A] border-2 border-[#35E7FF]/40 p-2.5 sm:p-3 overflow-hidden">
            {/* Center Payline Laser Indicator */}
            <div
              className={`pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 z-20 border-y-2 transition-colors duration-200 ${
                jackpotLit
                  ? 'border-[#FFE66D] bg-[#FFE66D]/12 shadow-[0_0_24px_rgba(255,230,109,0.5)]'
                  : doubleSevenTension
                  ? 'border-[#FF4FA3] bg-[#FF4FA3]/10 shadow-[0_0_18px_rgba(255,79,163,0.45)]'
                  : 'border-[#FF4FA3]/55 bg-[#FF4FA3]/[0.04]'
              }`}
              style={{ height: `${CELL_HEIGHT}px` }}
              aria-hidden="true"
            />

            {/* Left & Right Payline Arrows */}
            <div
              className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 z-30 h-5 w-2.5 rounded-r bg-[#FFE66D]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 z-30 h-5 w-2.5 rounded-l bg-[#FFE66D]"
              aria-hidden="true"
            />

            {/* Three Drum Columns */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[0, 1, 2].map((reelIdx) => {
                const strip = reelStrips[reelIdx];
                const offset = reelOffsets[reelIdx];
                const isLocked = reelLocked[reelIdx];

                return (
                  <div
                    key={reelIdx}
                    className={`relative overflow-hidden rounded-lg bg-[#141036] border transition-colors ${
                      isLocked
                        ? 'border-[#FFE66D] shadow-[inset_0_0_16px_rgba(255,230,109,0.22)]'
                        : 'border-white/15'
                    }`}
                    style={{ height: `${CELL_HEIGHT * VISIBLE_ROWS}px` }}
                  >
                    {/* Top/Bottom Drum Vignette Shadows */}
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#09071A]/90 to-transparent z-10"
                      aria-hidden="true"
                    />
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#09071A]/90 to-transparent z-10"
                      aria-hidden="true"
                    />

                    {/* Scrolling Strip */}
                    <div
                      className="will-change-transform"
                      style={{
                        transform: `translate3d(0, -${offset}px, 0)`,
                      }}
                    >
                      {strip.map((cell, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col items-center justify-center px-1.5 text-center border-b border-white/5"
                          style={{ height: `${CELL_HEIGHT}px` }}
                        >
                          <span
                            className={`font-display font-black leading-none ${
                              cell.isJackpot777
                                ? 'text-2xl sm:text-3xl text-[#FFE66D] drop-shadow-[0_0_10px_rgba(255,230,109,0.85)]'
                                : 'text-lg sm:text-xl'
                            }`}
                            style={{ color: cell.isJackpot777 ? '#FFE66D' : cell.accent }}
                          >
                            {cell.badge}
                          </span>
                          <span className="mt-1.5 text-xs sm:text-sm font-black text-[#F8F7FF] truncate max-w-full">
                            {cell.title}
                          </span>
                          <span className="text-[10px] text-[#9D97C8] truncate max-w-full">
                            {cell.sub}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cabinet Footer Info */}
          <div className="mt-3 flex items-center justify-between text-xs text-[#9D97C8] px-1">
            <span>對準中央紅金連線即中獎</span>
            <span className="font-mono-num text-[#65F5B1]">
              待抽券數 {activeTickets.length}
            </span>
          </div>
        </div>

        {/* Interactive Side Mechanical Lever (Visible on sm+ screens) */}
        <button
          type="button"
          onClick={handlePullSlots}
          disabled={isDrawing || activeTickets.length === 0}
          aria-label="拉下拉霸搖桿"
          className="hidden sm:flex flex-col items-center justify-center ml-2.5 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE66D] disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <div className="relative h-44 w-7 flex flex-col items-center justify-end">
            {/* Lever Arm */}
            <div
              className="w-2.5 rounded-full bg-gradient-to-b from-[#E2DFFA] to-[#6B64A3] transition-all duration-300 origin-bottom"
              style={{
                height: leverPulled ? '64px' : '132px',
              }}
            />
            {/* Red/Pink Arcade Ball Top */}
            <div
              className={`absolute left-1/2 -translate-x-1/2 h-8 w-8 rounded-full bg-gradient-to-br from-[#FF4FA3] to-[#C81E6E] border-2 border-[#FFE66D] shadow-[0_0_16px_rgba(255,79,163,0.7)] transition-all duration-300 group-hover:scale-110`}
              style={{
                top: leverPulled ? '84px' : '4px',
              }}
            />
            {/* Lever Mount Base */}
            <div className="h-9 w-6 rounded-r-lg bg-[#2E2866] border border-[#FFE66D]/50" />
          </div>
          <span className="mt-1.5 text-[10px] font-bold tracking-wider text-[#FFE66D]">
            PULL
          </span>
        </button>
      </div>

      {/* Action Row: Spin + Shuffle */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handlePullSlots}
          disabled={isDrawing || activeTickets.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FFE66D] via-[#FF9F43] to-[#FF4FA3] px-8 py-3.5 text-base font-black text-[#100D2B] shadow-[0_0_26px_rgba(255,230,109,0.45)] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35E7FF] whitespace-nowrap"
        >
          <Zap className="h-4 w-4 fill-current" />
          <span>{isDrawing ? '拉霸轉輪運轉中…' : '啟動幸運拉霸機'}</span>
        </button>

        <button
          type="button"
          onClick={onShuffle}
          disabled={isDrawing || activeTickets.length < 2}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#100D2B] border border-[#35E7FF]/50 px-5 py-3.5 text-sm font-bold text-[#35E7FF] hover:bg-[#35E7FF]/12 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Shuffle className="h-4 w-4" />
          <span>亂數重組</span>
        </button>
      </div>
    </div>
  );
};
