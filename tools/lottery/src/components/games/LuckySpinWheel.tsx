import React, { useEffect, useRef, useState } from 'react';
import { Play, Shuffle } from 'lucide-react';
import { Ticket } from '../../types/raffle';
import { soundEngine } from '../../utils/soundEngine';

interface LuckySpinWheelProps {
  activeTickets: Ticket[];
  isDrawing: boolean;
  onStartDraw: () => Ticket | null;
  onCompleteDraw: (ticket: Ticket) => void;
  onShuffle: () => void;
}

const TWO_PI = Math.PI * 2;

export const LuckySpinWheel: React.FC<LuckySpinWheelProps> = ({
  activeTickets,
  isDrawing,
  onStartDraw,
  onCompleteDraw,
  onShuffle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<number>(-Math.PI / 2);
  const animFrameRef = useRef<number>(0);
  const [pointerKick, setPointerKick] = useState(false);
  const [activeSliceLabel, setActiveSliceLabel] = useState<string>('準備就緒');
  const [bulbPhase, setBulbPhase] = useState(0);

  // Subtle chasing marquee bulbs around the bezel
  useEffect(() => {
    const interval = window.setInterval(() => {
      setBulbPhase((p) => (p + 1) % 2);
    }, isDrawing ? 140 : 520);
    return () => window.clearInterval(interval);
  }, [isDrawing]);

  // Draw wheel onto high-DPI canvas
  const drawWheel = (rotation: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 440;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size / 2 - 20;
    const wheelRadius = outerRadius - 14;

    // Outer neon bezel ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, TWO_PI);
    ctx.fillStyle = '#151136';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#35E7FF';
    ctx.shadowColor = 'rgba(53, 231, 255, 0.45)';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();

    // Marquee bulbs
    const bulbCount = 24;
    for (let i = 0; i < bulbCount; i++) {
      const angle = (i / bulbCount) * TWO_PI;
      const bx = cx + Math.cos(angle) * (outerRadius - 7);
      const by = cy + Math.sin(angle) * (outerRadius - 7);
      const lit = (i + bulbPhase) % 2 === 0;
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, TWO_PI);
      ctx.fillStyle = lit ? '#FFE66D' : '#3C3570';
      if (lit) {
        ctx.shadowColor = '#FFE66D';
        ctx.shadowBlur = 8;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    const total = activeTickets.length;
    if (total === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius, 0, TWO_PI);
      ctx.fillStyle = '#1D1944';
      ctx.fill();
      ctx.fillStyle = '#9D97C8';
      ctx.font = '600 16px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('尚無有效抽獎券', cx, cy);
      return;
    }

    const sliceAngle = TWO_PI / total;

    // Draw each individual ticket wedge
    for (let i = 0; i < total; i++) {
      const ticket = activeTickets[i];
      const startAngle = rotation + i * sliceAngle;
      const endAngle = startAngle + sliceAngle;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelRadius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = ticket.color;
      ctx.fill();

      // Crisp dark divider between every ticket
      ctx.lineWidth = total > 40 ? 0.9 : 1.8;
      ctx.strokeStyle = 'rgba(16, 13, 43, 0.72)';
      ctx.stroke();

      // Label inside slice when spacious enough
      if (total <= 36) {
        const midAngle = startAngle + sliceAngle / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(midAngle);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#100D2B';
        const fontSize = total <= 12 ? 13 : total <= 22 ? 11 : 9.5;
        ctx.font = `700 ${fontSize}px "Noto Sans TC", sans-serif`;
        const maxName = ticket.participantName.length > 5
          ? `${ticket.participantName.slice(0, 4)}…`
          : ticket.participantName;
        const label = total <= 18 ? `${maxName} ${ticket.code}` : ticket.code;
        ctx.fillText(label, wheelRadius - 14, 0);
        ctx.restore();
      }
    }

    // If > 36 tickets, render participant names across contiguous blocks (or short codes if shuffled)
    if (total > 36) {
      let idx = 0;
      while (idx < total) {
        const pid = activeTickets[idx].participantId;
        const name = activeTickets[idx].participantName;
        let count = 0;
        while (idx + count < total && activeTickets[idx + count].participantId === pid) {
          count++;
        }
        const blockMidAngle = rotation + (idx + count / 2) * sliceAngle;
        if (count * sliceAngle > 0.12) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(blockMidAngle);
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#100D2B';
          ctx.font = '800 11px "Noto Sans TC", sans-serif';
          const shortName = name.length > 5 ? `${name.slice(0, 4)}…` : name;
          ctx.fillText(count > 1 ? `${shortName} (${count})` : shortName, wheelRadius - 14, 0);
          ctx.restore();
        }
        idx += count;
      }
    }

    // Peg dots on rim for each ticket
    if (total <= 60) {
      for (let i = 0; i < total; i++) {
        const pegAngle = rotation + i * sliceAngle;
        const px = cx + Math.cos(pegAngle) * (wheelRadius - 3);
        const py = cy + Math.sin(pegAngle) * (wheelRadius - 3);
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, TWO_PI);
        ctx.fillStyle = '#F8F7FF';
        ctx.fill();
      }
    }

    // Inner hub ring
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, TWO_PI);
    ctx.fillStyle = '#100D2B';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FF4FA3';
    ctx.stroke();
  };

  useEffect(() => {
    drawWheel(rotationRef.current);
  }, [activeTickets, bulbPhase]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const getTicketAtTopPointer = (rotation: number, tickets: Ticket[]): Ticket | null => {
    if (tickets.length === 0) return null;
    const sliceAngle = TWO_PI / tickets.length;
    const pointerAngle = -Math.PI / 2;
    const rel = (((pointerAngle - rotation) % TWO_PI) + TWO_PI) % TWO_PI;
    const idx = Math.floor(rel / sliceAngle) % tickets.length;
    return tickets[idx] ?? null;
  };

  const handleSpinClick = () => {
    if (isDrawing || activeTickets.length === 0) return;

    soundEngine.playClick();
    const winningTicket = onStartDraw();
    if (!winningTicket) return;

    const ticketsSnapshot = [...activeTickets];
    const winningIndex = ticketsSnapshot.findIndex((t) => t.id === winningTicket.id);
    if (winningIndex === -1) {
      onCompleteDraw(winningTicket);
      return;
    }

    const total = ticketsSnapshot.length;
    const sliceAngle = TWO_PI / total;
    const startRotation = rotationRef.current;

    // Small random offset strictly inside the slice [-0.28, +0.28] so it never lands on a border
    const jitter = (Math.random() - 0.5) * 0.56;
    const targetMod = -Math.PI / 2 - (winningIndex + 0.5 + jitter) * sliceAngle;
    const currentMod = ((startRotation % TWO_PI) + TWO_PI) % TWO_PI;
    const targetNorm = ((targetMod % TWO_PI) + TWO_PI) % TWO_PI;
    const deltaMod = ((targetNorm - currentMod) + TWO_PI) % TWO_PI;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fullSpins = prefersReducedMotion ? 1 : 7;
    const duration = prefersReducedMotion ? 500 : 4600;
    const targetRotation = startRotation + fullSpins * TWO_PI + deltaMod;

    let lastPegBucket = Math.floor(((-Math.PI / 2 - startRotation) % TWO_PI + TWO_PI) / sliceAngle);
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth quartic ease-out deceleration
      const eased = 1 - Math.pow(1 - t, 4);
      const currentRot = startRotation + (targetRotation - startRotation) * eased;
      rotationRef.current = currentRot;
      drawWheel(currentRot);

      const pointed = getTicketAtTopPointer(currentRot, ticketsSnapshot);
      if (pointed) {
        setActiveSliceLabel(`${pointed.participantName} · ${pointed.code}`);
      }

      const relAngle = (((-Math.PI / 2 - currentRot) % TWO_PI) + TWO_PI) % TWO_PI;
      const currentBucket = Math.floor(relAngle / sliceAngle);
      if (currentBucket !== lastPegBucket) {
        lastPegBucket = currentBucket;
        soundEngine.playWheelTick(1 - t);
        setPointerKick(true);
        window.setTimeout(() => setPointerKick(false), 65);
      }

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        rotationRef.current = targetRotation;
        drawWheel(targetRotation);
        setActiveSliceLabel(`${winningTicket.participantName} · ${winningTicket.code}`);
        soundEngine.playWinFanfare();
        onCompleteDraw(winningTicket);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);
  };

  return (
    <div className="flex flex-col items-center justify-center py-2">
      {/* Live pointer ticker */}
      <div className="mb-3 h-7 flex items-center justify-center text-sm font-medium text-[#C9C4F0]">
        <span className="font-mono-num text-[#35E7FF]">
          {isDrawing ? `指針掠過：${activeSliceLabel}` : `轉盤已載入 ${activeTickets.length} 張有效抽獎券`}
        </span>
      </div>

      {/* Wheel Container */}
      <div className="relative flex items-center justify-center w-full max-w-[440px] aspect-square">
        {/* Top Arcade Needle Pointer */}
        <div
          className={`absolute -top-2 left-1/2 -translate-x-1/2 z-20 transition-transform duration-75 origin-top ${
            pointerKick ? '-rotate-12' : 'rotate-0'
          }`}
          aria-hidden="true"
        >
          <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
            <path
              d="M18 42L4 12C2.5 7 6 2 11 2H25C30 2 33.5 7 32 12L18 42Z"
              fill="#FFE66D"
              stroke="#100D2B"
              strokeWidth="3"
            />
            <circle cx="18" cy="11" r="4" fill="#FF4FA3" />
          </svg>
        </div>

        <canvas
          ref={canvasRef}
          className="w-full h-full max-w-[440px] max-h-[440px] drop-shadow-[0_0_32px_rgba(53,231,255,0.18)]"
          aria-label="幸運大轉盤"
        />

        {/* Central Spin Trigger Button */}
        <button
          type="button"
          onClick={handleSpinClick}
          disabled={isDrawing || activeTickets.length === 0}
          className="absolute z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#FF4FA3] to-[#FF2E93] text-[#F8F7FF] border-4 border-[#100D2B] shadow-[0_0_24px_rgba(255,79,163,0.65)] transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE66D]"
          aria-label="開始旋轉轉盤"
        >
          <Play className="h-5 w-5 fill-current mb-0.5" />
          <span className="text-[11px] font-black tracking-wide whitespace-nowrap">
            {isDrawing ? '轉動中' : 'SPIN'}
          </span>
        </button>
      </div>

      {/* Primary Action CTA + Shuffle button */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleSpinClick}
          disabled={isDrawing || activeTickets.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF4FA3] via-[#FF70B8] to-[#FFE66D] px-8 py-3.5 text-base font-black text-[#100D2B] shadow-[0_0_26px_rgba(255,79,163,0.45)] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35E7FF] whitespace-nowrap"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>{isDrawing ? '幸運大轉盤旋轉中…' : '開始轉盤抽獎'}</span>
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
