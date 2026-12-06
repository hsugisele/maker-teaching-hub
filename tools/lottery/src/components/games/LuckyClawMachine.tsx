import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Grab, Shuffle } from 'lucide-react';
import { Ticket } from '../../types/raffle';
import { soundEngine } from '../../utils/soundEngine';

interface LuckyClawMachineProps {
  activeTickets: Ticket[];
  isDrawing: boolean;
  onStartDraw: () => Ticket | null;
  onCompleteDraw: (ticket: Ticket) => void;
  onShuffle: () => void;
}

type ClawPhase = 'IDLE' | 'SCANNING' | 'DESCENDING' | 'GRABBING' | 'LIFTING' | 'DELIVERING' | 'DROPPING' | 'SHOWCASE';

interface CapsuleSlot {
  ticket: Ticket;
  x: number; // % from left (30..88)
  y: number; // % from top (64..84)
  tilt: number;
}

export const LuckyClawMachine: React.FC<LuckyClawMachineProps> = ({
  activeTickets,
  isDrawing,
  onStartDraw,
  onCompleteDraw,
  onShuffle,
}) => {
  const [phase, setPhase] = useState<ClawPhase>('IDLE');
  const [clawX, setClawX] = useState<number>(56);
  const [clawY, setClawY] = useState<number>(18);
  const [clawOpen, setClawOpen] = useState<boolean>(true);
  const [grabbedTicket, setGrabbedTicket] = useState<Ticket | null>(null);
  const [droppedInTray, setDroppedInTray] = useState<Ticket | null>(null);
  const [guaranteedWinner, setGuaranteedWinner] = useState<Ticket | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // Build stable capsule layout inside the pit (max 24 visible capsules, always including target if active)
  const capsules: CapsuleSlot[] = useMemo(() => {
    if (activeTickets.length === 0) return [];

    let displayTickets = activeTickets.slice(0, 24);
    if (guaranteedWinner && activeTickets.some((t) => t.id === guaranteedWinner.id)) {
      if (!displayTickets.some((t) => t.id === guaranteedWinner.id)) {
        displayTickets = [...displayTickets.slice(0, 23), guaranteedWinner];
      }
    }

    const total = displayTickets.length;
    return displayTickets.map((ticket, i) => {
      // Arrange in 2–3 layered rows inside the right pit (x: 33% to 88%)
      const cols = Math.min(8, Math.max(4, Math.ceil(total / 3)));
      const col = i % cols;
      const row = Math.floor(i / cols);
      const xStep = cols > 1 ? 52 / (cols - 1) : 0;
      const stagger = row % 2 === 1 ? 3.2 : 0;
      const pseudoRand = ((ticket.sequence * 37) % 11) - 5;
      const x = Math.min(89, Math.max(33, 34 + col * xStep + stagger + pseudoRand * 0.4));
      const y = Math.min(84, 79 - row * 8.5 + (pseudoRand % 3));
      const tilt = ((ticket.sequence * 19) % 28) - 14;
      return { ticket, x, y, tilt };
    });
  }, [activeTickets, guaranteedWinner]);

  const phaseText: Record<ClawPhase, string> = {
    IDLE: `機台內有 ${activeTickets.length} 張抽獎券膠囊等待夾取`,
    SCANNING: '機械爪正在左右掃描目標膠囊…',
    DESCENDING: '鎖定位置，機械爪下降中…',
    GRABBING: '機械爪精準夾取膠囊！',
    LIFTING: '成功夾起！準備送往取物出口…',
    DELIVERING: '移動至取物出口上方…',
    DROPPING: '膠囊落入展示區…',
    SHOWCASE: '幸運膠囊開啟揭曉！',
  };

  const handleStartClaw = () => {
    if (isDrawing || activeTickets.length === 0) return;
    soundEngine.playClick();

    const winningTicket = onStartDraw();
    if (!winningTicket) return;

    clearTimers();
    setDroppedInTray(null);
    setGrabbedTicket(null);
    setGuaranteedWinner(winningTicket);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Locate target slot coordinates
    const existingSlot = capsules.find((c) => c.ticket.id === winningTicket.id);
    const targetX = existingSlot ? existingSlot.x : 60;
    const targetY = existingSlot ? existingSlot.y : 74;

    if (prefersReducedMotion) {
      setPhase('SHOWCASE');
      setClawX(16);
      setClawY(18);
      setDroppedInTray(winningTicket);
      const t = window.setTimeout(() => {
        soundEngine.playWinFanfare();
        setPhase('IDLE');
        setGuaranteedWinner(null);
        onCompleteDraw(winningTicket);
      }, 650);
      timersRef.current.push(t);
      return;
    }

    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    // Stage 1: Scan left & right
    setPhase('SCANNING');
    setClawOpen(true);
    setClawY(18);
    setClawX(36);
    soundEngine.playClawMove();

    schedule(420, () => {
      setClawX(84);
      soundEngine.playClawMove();
    });

    schedule(880, () => {
      setClawX(targetX);
      soundEngine.playClawMove();
    });

    // Stage 2: Descend onto capsule
    schedule(1400, () => {
      setPhase('DESCENDING');
      setClawY(targetY - 12);
    });

    // Stage 3: Grab capsule
    schedule(2050, () => {
      setPhase('GRABBING');
      setClawOpen(false);
      setGrabbedTicket(winningTicket);
      soundEngine.playClawGrab();
    });

    // Stage 4: Lift up
    schedule(2500, () => {
      setPhase('LIFTING');
      setClawY(22);
    });

    // Stage 5: Carry over to chute (x = 16%)
    schedule(3150, () => {
      setPhase('DELIVERING');
      setClawX(16);
      soundEngine.playClawMove();
    });

    // Stage 6: Open claw & drop into chute
    schedule(3800, () => {
      setPhase('DROPPING');
      setClawOpen(true);
      setGrabbedTicket(null);
      setDroppedInTray(winningTicket);
      soundEngine.playChestOpen();
    });

    // Stage 7: Showcase in tray and finish
    schedule(4300, () => {
      setPhase('SHOWCASE');
      soundEngine.playWinFanfare();
    });

    schedule(4950, () => {
      setPhase('IDLE');
      setClawX(56);
      setClawY(18);
      setGuaranteedWinner(null);
      onCompleteDraw(winningTicket);
    });
  };

  return (
    <div className="flex flex-col items-center justify-center py-2 w-full">
      <div className="mb-3 h-7 flex items-center justify-center text-sm font-medium text-[#35E7FF]">
        <span>{phaseText[phase]}</span>
      </div>

      {/* Arcade Claw Cabinet Frame */}
      <div
        className={`relative w-full max-w-[540px] h-[380px] sm:h-[410px] rounded-2xl border-2 border-[#35E7FF]/60 bg-gradient-to-b from-[#17123B] via-[#130E30] to-[#0E0A24] shadow-[0_0_40px_rgba(53,231,255,0.16)] overflow-hidden ${
          phase === 'GRABBING' ? 'animate-cabinet-shake' : ''
        }`}
      >
        {/* Top Marquee Light Bar */}
        <div className="relative z-20 flex items-center justify-between px-5 py-2.5 bg-gradient-to-r from-[#FF4FA3]/25 via-[#1D1944] to-[#35E7FF]/25 border-b border-[#35E7FF]/35">
          <span className="font-display text-xs font-extrabold tracking-widest text-[#FFE66D]">
            LUCKY CLAW CABINET
          </span>
          <span className="font-mono-num text-xs text-[#C9C4F0]">
            膠囊總數 {activeTickets.length}
          </span>
        </div>

        {/* Glass Window Interior */}
        <div className="relative w-full h-[calc(100%-40px)]">
          {/* Subtle glass reflection diagonal */}
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.05] via-transparent to-[#35E7FF]/[0.04]"
            aria-hidden="true"
          />

          {/* Top Gantry Rail */}
          <div className="absolute top-2 left-4 right-4 h-2 rounded-full bg-[#2E2866] border border-[#35E7FF]/40" />

          {/* Moving Gantry Carriage + Rope + Mechanical Claw */}
          <div
            className="absolute top-1 z-20 -translate-x-1/2 transition-all ease-in-out"
            style={{
              left: `${clawX}%`,
              transitionDuration:
                phase === 'SCANNING' ? '400ms' : phase === 'DELIVERING' ? '600ms' : '300ms',
            }}
          >
            {/* Trolley Box */}
            <div className="mx-auto h-4 w-9 rounded bg-[#FF4FA3] border border-[#FFE66D] shadow-[0_0_12px_rgba(255,79,163,0.6)]" />

            {/* Extending Cable */}
            <div
              className="mx-auto w-1 bg-gradient-to-b from-[#35E7FF] to-[#F8F7FF] transition-all ease-in-out"
              style={{
                height: `${Math.max(24, (clawY - 12) * 3.1)}px`,
                transitionDuration: phase === 'DESCENDING' || phase === 'LIFTING' ? '580ms' : '250ms',
              }}
            />

            {/* Articulated 3-Prong Mechanical Claw */}
            <div className="relative -mt-1 flex flex-col items-center">
              <div className="h-3.5 w-6 rounded-full bg-[#FFE66D] border-2 border-[#100D2B]" />
              <div className="relative flex items-start justify-center w-14 h-9">
                {/* Left Prong */}
                <div
                  className={`w-2 h-8 rounded-b-full border-2 border-[#100D2B] bg-[#35E7FF] origin-top transition-transform duration-200 ${
                    clawOpen ? 'rotate-[26deg] -translate-x-1.5' : 'rotate-[6deg] translate-x-0.5'
                  }`}
                />
                {/* Right Prong */}
                <div
                  className={`w-2 h-8 rounded-b-full border-2 border-[#100D2B] bg-[#35E7FF] origin-top transition-transform duration-200 ml-3 ${
                    clawOpen ? '-rotate-[26deg] translate-x-1.5' : '-rotate-[6deg] -translate-x-0.5'
                  }`}
                />

                {/* Grabbed Capsule held inside claw */}
                {grabbedTicket && (
                  <div
                    className="absolute top-3 left-1/2 -translate-x-1/2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#F8F7FF] shadow-[0_0_18px_rgba(255,230,109,0.75)]"
                    style={{
                      background: `linear-gradient(180deg, ${grabbedTicket.color} 52%, #F8F7FF 52%)`,
                    }}
                  >
                    <span className="font-mono-num text-[9px] font-black text-[#100D2B] bg-white/85 px-1 rounded">
                      {grabbedTicket.code}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Prize Chute (取物出口) on Bottom-Left */}
          <div className="absolute bottom-0 left-0 w-[28%] h-[42%] border-t-2 border-r-2 border-[#FF4FA3]/60 rounded-tr-xl bg-[#100D2B]/90 flex flex-col items-center justify-between p-2.5 z-10">
            <span className="text-[11px] font-bold tracking-wider text-[#FF4FA3]">
              取物出口
            </span>

            {/* Showcase Drop Tray */}
            <div className="w-full h-20 rounded-lg border border-dashed border-[#FFE66D]/45 bg-[#1D1944]/80 flex flex-col items-center justify-center px-1.5 text-center">
              {droppedInTray ? (
                <div className="flex flex-col items-center animate-[fadeIn_200ms_ease-out]">
                  <div
                    className="h-8 w-8 rounded-full border-2 border-[#F8F7FF] flex items-center justify-center shadow-[0_0_14px_rgba(255,230,109,0.7)]"
                    style={{
                      background: `linear-gradient(180deg, ${droppedInTray.color} 52%, #F8F7FF 52%)`,
                    }}
                  >
                    <span className="font-mono-num text-[8px] font-black text-[#100D2B]">
                      {droppedInTray.code}
                    </span>
                  </div>
                  <span className="mt-1 text-xs font-black text-[#FFE66D] truncate max-w-full">
                    {droppedInTray.participantName}
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[#8F89BE]">中獎展示區</span>
              )}
            </div>
          </div>

          {/* Capsule Pit Floor (Bottom-Right) */}
          <div className="absolute bottom-0 right-0 left-[28%] h-[34%] bg-gradient-to-t from-[#251E58]/80 to-transparent border-t border-[#35E7FF]/20" />

          {/* Capsules representing active tickets */}
          {capsules.map(({ ticket, x, y, tilt }) => {
            const isBeingCarried = grabbedTicket?.id === ticket.id || droppedInTray?.id === ticket.id;
            if (isBeingCarried) return null;

            return (
              <div
                key={ticket.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#100D2B] shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-all duration-300"
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  transform: `translate(-50%, -50%) rotate(${tilt}deg)`,
                  background: `linear-gradient(180deg, ${ticket.color} 52%, #F8F7FF 52%)`,
                }}
                title={`${ticket.participantName} (${ticket.code})`}
              >
                <span className="font-mono-num text-[9px] font-extrabold text-[#100D2B] bg-[#F8F7FF]/90 px-1 rounded">
                  {ticket.code}
                </span>
              </div>
            );
          })}

          {activeTickets.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-[#9D97C8]">
              機台內已無有效抽獎券膠囊
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleStartClaw}
          disabled={isDrawing || activeTickets.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#35E7FF] to-[#65F5B1] px-8 py-3.5 text-base font-black text-[#100D2B] shadow-[0_0_26px_rgba(53,231,255,0.4)] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE66D] whitespace-nowrap"
        >
          <Grab className="h-4 w-4" />
          <span>{isDrawing ? '機械爪夾取進行中…' : '啟動夾娃娃機'}</span>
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
