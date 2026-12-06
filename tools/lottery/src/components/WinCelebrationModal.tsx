import React, { useEffect, useRef } from 'react';
import { Trophy, Sparkles, ArrowRight } from 'lucide-react';
import { WinnerRecord } from '../types/raffle';
import { GAME_MODE_META } from '../utils/raffleEngine';

interface WinCelebrationModalProps {
  winner: WinnerRecord | null;
  remainingTicketCount: number;
  onClose: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'circle';
  alpha: number;
}

const CONFETTI_COLORS = ['#FF4FA3', '#35E7FF', '#FFE66D', '#65F5B1', '#F8F7FF', '#A78BFA'];

export const WinCelebrationModal: React.FC<WinCelebrationModalProps> = ({
  winner,
  remainingTicketCount,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!winner) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [winner, onClose]);

  useEffect(() => {
    if (!winner) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let animId = 0;
    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    const particles: ConfettiParticle[] = Array.from({ length: 120 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 12;
      return {
        x: cx,
        y: cy - 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 5 + Math.random() * 7,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        shape: Math.random() > 0.35 ? 'rect' : 'circle',
        alpha: 1,
      };
    });

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26;
        p.vx *= 0.988;
        p.rotation += p.vRot;
        if (p.y > window.innerHeight * 0.75) {
          p.alpha -= 0.025;
        }
        if (p.alpha > 0.02) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.shape === 'rect') {
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (alive) {
        animId = requestAnimationFrame(tick);
      }
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [winner]);

  if (!winner) return null;

  const modeLabel = GAME_MODE_META[winner.gameMode].label;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09071A]/80 backdrop-blur-md animate-[fadeIn_180ms_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-modal-title"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full"
        aria-hidden="true"
      />

      <div
        className="relative w-full max-w-md rounded-2xl bg-[#1D1944] border-2 p-7 text-center shadow-[0_0_60px_rgba(255,79,163,0.35)]"
        style={{ borderColor: winner.color }}
      >
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFE66D]/15 border border-[#FFE66D]/40 text-[#FFE66D] shadow-[0_0_24px_rgba(255,230,109,0.28)]">
          <Trophy className="h-8 w-8" />
        </div>

        <p className="text-xs font-medium tracking-widest text-[#35E7FF]">
          第 {winner.order} 輪幸運得主 · {modeLabel}
        </p>

        <h2
          id="winner-modal-title"
          className="mt-2 font-display text-4xl sm:text-5xl font-black tracking-tight text-[#F8F7FF] drop-shadow-[0_0_18px_rgba(255,230,109,0.45)]"
        >
          {winner.participantName}
        </h2>

        <div className="mt-4 flex items-center justify-center gap-3 text-sm text-[#C9C4F0]">
          <span className="inline-flex items-center gap-1.5 font-mono-num text-[#FFE66D]">
            <Sparkles className="h-4 w-4" />
            中獎券 {winner.ticketCode}
          </span>
          <span aria-hidden="true">·</span>
          <span>該參加者已移出後續抽獎池</span>
        </div>

        <div className="mt-6 rounded-xl bg-[#100D2B]/70 border border-[#35E7FF]/20 px-4 py-3 text-xs text-[#C9C4F0]">
          {remainingTicketCount > 0 ? (
            <span>
              場上尚餘 <strong className="font-mono-num text-[#65F5B1]">{remainingTicketCount}</strong> 張有效抽獎券，可切換任意模式繼續抽獎
            </span>
          ) : (
            <span className="text-[#FFE66D]">
              全部抽獎券已抽出！點擊下方按鈕檢視完整得獎榜單
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          autoFocus
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF4FA3] to-[#35E7FF] px-6 py-3.5 text-base font-bold text-[#100D2B] shadow-[0_0_24px_rgba(255,79,163,0.4)] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE66D] whitespace-nowrap"
        >
          <span>{remainingTicketCount > 0 ? '繼續下一輪抽獎' : '查看完整得獎名單'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
