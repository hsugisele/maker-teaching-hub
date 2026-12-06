import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  Grab,
  Zap,
  Volume2,
  VolumeX,
  Music,
  RotateCcw,
  Award,
} from 'lucide-react';
import { AudioSettings, GameMode, Participant, Ticket, WinnerRecord } from './types/raffle';
import {
  buildTicketPools,
  createParticipantId,
  drawUnbiasedTicket,
  GAME_MODE_META,
  pickParticipantColor,
  SAMPLE_PARTICIPANTS,
  shuffleTicketsCrypto,
} from './utils/raffleEngine';
import { soundEngine } from './utils/soundEngine';
import { LuckySpinWheel } from './components/games/LuckySpinWheel';
import { LuckyClawMachine } from './components/games/LuckyClawMachine';
import { LuckySlotMachine } from './components/games/LuckySlotMachine';
import { ParticipantManager } from './components/ParticipantManager';
import { WinnerLogSection } from './components/WinnerLogSection';
import { WinCelebrationModal } from './components/WinCelebrationModal';

const STORAGE_KEYS = {
  PARTICIPANTS: 'lucky_arcade_v1_participants',
  WINNERS: 'lucky_arcade_v1_winners',
  GAME_MODE: 'lucky_arcade_v1_mode',
  AUDIO: 'lucky_arcade_v1_audio',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [participants, setParticipants] = useState<Participant[]>(() =>
    loadFromStorage<Participant[]>(STORAGE_KEYS.PARTICIPANTS, SAMPLE_PARTICIPANTS)
  );
  const [winners, setWinners] = useState<WinnerRecord[]>(() => {
    const saved = loadFromStorage<Array<Omit<WinnerRecord, 'gameMode'> & { gameMode: string }>>(
      STORAGE_KEYS.WINNERS,
      []
    );
    return saved.map((w) => ({
      ...w,
      gameMode: (w.gameMode === 'mystery' ? 'slot' : w.gameMode) as GameMode,
    }));
  });
  const [gameMode, setGameMode] = useState<GameMode>(() => {
    const saved = loadFromStorage<string>(STORAGE_KEYS.GAME_MODE, 'spin');
    return saved === 'mystery' ? 'slot' : (saved as GameMode);
  });
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    loadFromStorage<AudioSettings>(STORAGE_KEYS.AUDIO, {
      sfxEnabled: false,
      bgmEnabled: false,
    })
  );

  const [isDrawing, setIsDrawing] = useState(false);
  const [latestWinnerModal, setLatestWinnerModal] = useState<WinnerRecord | null>(null);
  const [shuffledIds, setShuffledIds] = useState<string[] | null>(null);

  // Persist core data to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PARTICIPANTS, JSON.stringify(participants));
    } catch {
      // Ignore quota errors
    }
  }, [participants]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.WINNERS, JSON.stringify(winners));
    } catch {
      // Ignore quota errors
    }
  }, [winners]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.GAME_MODE, JSON.stringify(gameMode));
    } catch {
      // Ignore quota errors
    }
  }, [gameMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.AUDIO, JSON.stringify(audioSettings));
    } catch {
      // Ignore quota errors
    }
    soundEngine.setSfxEnabled(audioSettings.sfxEnabled);
    soundEngine.setBgmEnabled(audioSettings.bgmEnabled);
  }, [audioSettings]);

  useEffect(() => {
    return () => {
      soundEngine.stopBgm();
    };
  }, []);

  // Derive eliminated participant IDs directly from winner records
  const eliminatedIds = useMemo(
    () => new Set(winners.map((w) => w.participantId)),
    [winners]
  );

  // Unified Ticket Pool shared across all 3 games
  const { allTickets, activeTickets: baseActiveTickets } = useMemo(
    () => buildTicketPools(participants, eliminatedIds),
    [participants, eliminatedIds]
  );

  // Preserve custom shuffled order if triggered via 亂數重組
  const activeTickets = useMemo(() => {
    if (!shuffledIds) return baseActiveTickets;
    const map = new Map<string, Ticket>(baseActiveTickets.map((t) => [t.id, t]));
    const ordered: Ticket[] = [];
    for (const id of shuffledIds) {
      const ticket = map.get(id);
      if (ticket) {
        ordered.push(ticket);
        map.delete(id);
      }
    }
    // Append any newly added tickets not yet in shuffledIds
    for (const remaining of map.values()) {
      ordered.push(remaining);
    }
    return ordered;
  }, [baseActiveTickets, shuffledIds]);

  const handleShuffleTickets = useCallback(() => {
    if (isDrawing || activeTickets.length < 2) return;
    soundEngine.playShuffle();
    const shuffled = shuffleTicketsCrypto(activeTickets);
    setShuffledIds(shuffled.map((t) => t.id));
  }, [isDrawing, activeTickets]);

  const activeParticipantsCount = useMemo(
    () => participants.filter((p) => !eliminatedIds.has(p.id)).length,
    [participants, eliminatedIds]
  );

  // Participant CRUD handlers
  const handleAddParticipant = useCallback(
    (rawName: string, rawTicketCount: number): string | null => {
      const trimmed = rawName.trim();
      if (!trimmed) {
        return '請輸入參加者姓名，不可為空白。';
      }
      const duplicate = participants.some(
        (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        return `「${trimmed}」已在名單中，請加上編號區別（例如：${trimmed} 2）。`;
      }
      const count = Math.max(1, Math.min(99, Math.floor(rawTicketCount || 1)));
      const next: Participant = {
        id: createParticipantId(),
        name: trimmed,
        ticketCount: count,
        color: pickParticipantColor(participants.length),
      };
      setParticipants((prev) => [...prev, next]);
      return null;
    },
    [participants]
  );

  const handleUpdateParticipant = useCallback(
    (id: string, rawName: string, rawTicketCount: number): string | null => {
      const trimmed = rawName.trim();
      if (!trimmed) {
        return '姓名不可為空白。';
      }
      const duplicate = participants.some(
        (p) => p.id !== id && p.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        return `「${trimmed}」與現有名單重複，請加上編號區別。`;
      }
      const count = Math.max(1, Math.min(99, Math.floor(rawTicketCount || 1)));
      setParticipants((prev) =>
        prev.map((p) => (p.id === id ? { ...p, name: trimmed, ticketCount: count } : p))
      );
      setWinners((prev) =>
        prev.map((w) => (w.participantId === id ? { ...w, participantName: trimmed } : w))
      );
      return null;
    },
    [participants]
  );

  const handleRemoveParticipant = useCallback((id: string) => {
    setParticipants((prev) => prev.filter((p) => p.id !== id));
    setWinners((prev) => {
      const filtered = prev.filter((w) => w.participantId !== id);
      return filtered.map((w, idx) => ({ ...w, order: idx + 1 }));
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setParticipants([]);
    setWinners([]);
    setShuffledIds(null);
    setLatestWinnerModal(null);
  }, []);

  const handleLoadSample = useCallback(() => {
    setParticipants(SAMPLE_PARTICIPANTS);
    setWinners([]);
    setShuffledIds(null);
    setLatestWinnerModal(null);
  }, []);

  const handleResetEvent = useCallback(() => {
    if (isDrawing) return;
    soundEngine.playClick();
    setWinners([]);
    setShuffledIds(null);
    setLatestWinnerModal(null);
  }, [isDrawing]);

  // Unified Cryptographic Draw Trigger (called by whichever game mode is active)
  const handleStartDraw = useCallback((): Ticket | null => {
    if (isDrawing || activeTickets.length === 0) return null;
    const selected = drawUnbiasedTicket(activeTickets);
    if (!selected) return null;
    setIsDrawing(true);
    return selected;
  }, [isDrawing, activeTickets]);

  // Unified Draw Completion (commits winner & immediately removes all of their tickets)
  const handleCompleteDraw = useCallback(
    (winningTicket: Ticket) => {
      setWinners((prev) => {
        // Guard against duplicate commit
        if (prev.some((w) => w.participantId === winningTicket.participantId)) {
          return prev;
        }
        const record: WinnerRecord = {
          id: `win-${Date.now()}-${winningTicket.code}`,
          order: prev.length + 1,
          participantId: winningTicket.participantId,
          participantName: winningTicket.participantName,
          ticketCode: winningTicket.code,
          gameMode,
          timestamp: Date.now(),
          color: winningTicket.color,
        };
        setLatestWinnerModal(record);
        return [...prev, record];
      });
      setIsDrawing(false);
    },
    [gameMode]
  );

  const toggleSfx = () => {
    setAudioSettings((prev) => {
      const next = !prev.sfxEnabled;
      soundEngine.setSfxEnabled(next);
      if (next) soundEngine.playClick();
      return { ...prev, sfxEnabled: next };
    });
  };

  const toggleBgm = () => {
    setAudioSettings((prev) => {
      const next = !prev.bgmEnabled;
      if (prev.sfxEnabled) soundEngine.playClick();
      return { ...prev, bgmEnabled: next };
    });
  };

  const isEventFinished =
    participants.length > 0 && activeTickets.length === 0 && !isDrawing;

  return (
    <div className="min-h-screen arcade-bg text-[#F8F7FF] flex flex-col">
      {/* Top Bar: Clean 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-[#100D2B]/90 backdrop-blur-md border-b border-white/10">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg sm:text-xl font-black tracking-wider text-[#F8F7FF] whitespace-nowrap shrink-0"
          >
            LUCKY ARCADE
          </a>

          <nav
            aria-label="頁面區塊導覽"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#C9C4F0]"
          >
            <a
              href="#roster-section"
              className="hover:text-[#35E7FF] transition-colors whitespace-nowrap shrink-0"
            >
              抽獎名單
            </a>
            <a
              href="#stage-section"
              className="hover:text-[#35E7FF] transition-colors whitespace-nowrap shrink-0"
            >
              遊戲舞台
            </a>
            <a
              href="#winners-section"
              className="hover:text-[#35E7FF] transition-colors whitespace-nowrap shrink-0"
            >
              得獎紀錄
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={isDrawing || winners.length === 0}
              onClick={handleResetEvent}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D1944] border border-[#35E7FF]/45 px-4 py-2 text-xs font-bold text-[#35E7FF] hover:bg-[#35E7FF]/15 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重新開始本輪</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Section 1: Hero Title Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-[#1D1944] border border-[#FF4FA3]/30 px-6 py-6 sm:px-8 sm:py-7 shadow-[0_0_40px_rgba(255,79,163,0.12)]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div>
              <p className="text-xs font-semibold tracking-widest text-[#35E7FF]">
                互動式線上街機抽獎樂園
              </p>
              <h1 className="mt-1.5 font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-balance">
                <span className="neon-title-glow bg-gradient-to-r from-[#FF4FA3] via-[#FFE66D] to-[#35E7FF] bg-clip-text text-transparent">
                  LUCKY ARCADE
                </span>
                <span className="ml-3 text-[#F8F7FF] text-2xl sm:text-3xl lg:text-4xl">
                  幸運抽獎樂園
                </span>
              </h1>
              <p className="mt-2 text-sm sm:text-base text-[#C9C4F0]">
                投入幸運值，抽出你的高光時刻！切換三種街機玩法，共享同一抽獎券池與公平隨機機率。
              </p>
            </div>

            {/* Live Statistics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              <div className="rounded-xl bg-[#100D2B]/80 border border-white/10 px-4 py-3">
                <div className="text-xs text-[#9D97C8] whitespace-nowrap">目前參加人數</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-[#F8F7FF]">
                  {activeParticipantsCount}
                  <span className="text-xs font-normal text-[#7B74AB]">
                    {' '}
                    / {participants.length}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#100D2B]/80 border border-white/10 px-4 py-3">
                <div className="text-xs text-[#9D97C8] whitespace-nowrap">剩餘抽獎券數</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-[#65F5B1]">
                  {activeTickets.length}
                  <span className="text-xs font-normal text-[#7B74AB]">
                    {' '}
                    / {allTickets.length}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#100D2B]/80 border border-white/10 px-4 py-3">
                <div className="text-xs text-[#9D97C8] whitespace-nowrap">已抽出得獎者</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-[#FFE66D]">
                  {winners.length}
                </div>
              </div>

              <div className="rounded-xl bg-[#100D2B]/80 border border-white/10 px-4 py-3">
                <div className="text-xs text-[#9D97C8] whitespace-nowrap">目前遊戲模式</div>
                <div className="mt-1 text-sm font-bold text-[#35E7FF] truncate pt-1">
                  {GAME_MODE_META[gameMode].label}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main Workspace Split: Left = Roster & Tickets, Right = Multi-Mode Game Stage */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* Section 2 & 3: Participant & Ticket Management */}
          <div className="xl:col-span-5">
            <ParticipantManager
              participants={participants}
              allTickets={allTickets}
              activeTickets={activeTickets}
              eliminatedIds={eliminatedIds}
              isDrawing={isDrawing}
              onAddParticipant={handleAddParticipant}
              onUpdateParticipant={handleUpdateParticipant}
              onRemoveParticipant={handleRemoveParticipant}
              onClearAll={handleClearAll}
              onLoadSample={handleLoadSample}
            />
          </div>

          {/* Section 4: Multi-Mode Arcade Game Stage */}
          <section
            id="stage-section"
            className="xl:col-span-7 rounded-2xl bg-[#1D1944] border border-white/10 p-5 sm:p-6 flex flex-col"
          >
            {/* Stage Controls Toolbar: Mode Switcher + Audio Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              {/* Game Mode Selector */}
              <div
                className="flex flex-wrap items-center gap-1 rounded-xl bg-[#100D2B] p-1 border border-white/10"
                role="tablist"
                aria-label="選擇抽獎遊戲模式"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode === 'spin'}
                  disabled={isDrawing}
                  onClick={() => {
                    soundEngine.playClick();
                    setGameMode('spin');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                    gameMode === 'spin'
                      ? 'bg-[#FF4FA3] text-[#100D2B] shadow-[0_0_16px_rgba(255,79,163,0.4)]'
                      : 'text-[#C9C4F0] hover:text-[#F8F7FF]'
                  }`}
                >
                  <Disc3 className="h-4 w-4" />
                  <span>幸運大轉盤</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode === 'claw'}
                  disabled={isDrawing}
                  onClick={() => {
                    soundEngine.playClick();
                    setGameMode('claw');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                    gameMode === 'claw'
                      ? 'bg-[#35E7FF] text-[#100D2B] shadow-[0_0_16px_rgba(53,231,255,0.4)]'
                      : 'text-[#C9C4F0] hover:text-[#F8F7FF]'
                  }`}
                >
                  <Grab className="h-4 w-4" />
                  <span>幸運夾娃娃機</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={gameMode === 'slot'}
                  disabled={isDrawing}
                  onClick={() => {
                    soundEngine.playClick();
                    setGameMode('slot');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                    gameMode === 'slot'
                      ? 'bg-[#FFE66D] text-[#100D2B] shadow-[0_0_16px_rgba(255,230,109,0.4)]'
                      : 'text-[#C9C4F0] hover:text-[#F8F7FF]'
                  }`}
                >
                  <Zap className="h-4 w-4" />
                  <span>幸運拉霸機</span>
                </button>
              </div>

              {/* Audio Toggles (Default OFF as specified) */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSfx}
                  aria-pressed={audioSettings.sfxEnabled}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    audioSettings.sfxEnabled
                      ? 'bg-[#65F5B1]/15 border-[#65F5B1]/50 text-[#65F5B1]'
                      : 'bg-[#100D2B] border-white/15 text-[#9D97C8] hover:text-[#F8F7FF]'
                  }`}
                >
                  {audioSettings.sfxEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>音效 {audioSettings.sfxEnabled ? '開' : '關'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleBgm}
                  aria-pressed={audioSettings.bgmEnabled}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    audioSettings.bgmEnabled
                      ? 'bg-[#FF4FA3]/15 border-[#FF4FA3]/50 text-[#FF4FA3]'
                      : 'bg-[#100D2B] border-white/15 text-[#9D97C8] hover:text-[#F8F7FF]'
                  }`}
                >
                  <Music className="h-3.5 w-3.5" />
                  <span>背景音樂 {audioSettings.bgmEnabled ? '開' : '關'}</span>
                </button>
              </div>
            </div>

            {/* Active Mode Description */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9D97C8]">
              <span>{GAME_MODE_META[gameMode].shortDesc}</span>
              <span className="font-mono-num text-[#C9C4F0]">
                中獎者立即淘汰制 · 切換模式保留進度
              </span>
            </div>

            {/* Game Stage Body */}
            <div className="mt-4 flex-1 flex flex-col items-center justify-center min-h-[460px]">
              {participants.length === 0 ? (
                <div className="text-center max-w-sm py-12">
                  <p className="text-base font-bold text-[#F8F7FF]">抽獎名單目前是空的</p>
                  <p className="mt-1.5 text-sm text-[#9D97C8]">
                    請先在左側「抽獎名單與抽獎券」新增參加者並設定抽獎次數，即可開始遊戲。
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      handleLoadSample();
                    }}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#35E7FF] px-5 py-2.5 text-sm font-bold text-[#100D2B] whitespace-nowrap"
                  >
                    載入範例名單開始體驗
                  </button>
                </div>
              ) : isEventFinished ? (
                /* Event Completed Screen when all tickets are drawn */
                <div className="w-full max-w-lg rounded-2xl bg-[#100D2B]/85 border border-[#FFE66D]/45 p-6 sm:p-8 text-center shadow-[0_0_40px_rgba(255,230,109,0.16)]">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFE66D]/15 border border-[#FFE66D]/40 text-[#FFE66D]">
                    <Award className="h-7 w-7" />
                  </div>
                  <h3 className="font-display text-2xl font-black text-[#FFE66D]">
                    本輪抽獎活動圓滿結束！
                  </h3>
                  <p className="mt-1.5 text-sm text-[#C9C4F0]">
                    所有參加者共 {winners.length} 位皆已抽出並完成登錄。
                  </p>

                  <div className="mt-5 max-h-52 overflow-y-auto divide-y divide-white/10 rounded-xl bg-[#1D1944]/70 border border-white/10 px-4 text-left">
                    {winners.map((w) => (
                      <div key={w.id} className="flex items-center justify-between py-2.5 text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono-num text-xs font-bold text-[#FFE66D]">
                            #{w.order}
                          </span>
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: w.color }}
                          />
                          <span className="font-bold text-[#F8F7FF] truncate">
                            {w.participantName}
                          </span>
                        </div>
                        <span className="font-mono-num text-xs text-[#65F5B1] shrink-0">
                          {w.ticketCode} · {GAME_MODE_META[w.gameMode].label}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetEvent}
                    className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF4FA3] to-[#35E7FF] px-7 py-3 text-sm font-black text-[#100D2B] shadow-[0_0_22px_rgba(255,79,163,0.4)] hover:scale-[1.02] transition-transform whitespace-nowrap"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>重新開始新一輪抽獎</span>
                  </button>
                </div>
              ) : (
                <>
                  {gameMode === 'spin' && (
                    <LuckySpinWheel
                      activeTickets={activeTickets}
                      isDrawing={isDrawing}
                      onStartDraw={handleStartDraw}
                      onCompleteDraw={handleCompleteDraw}
                      onShuffle={handleShuffleTickets}
                    />
                  )}
                  {gameMode === 'claw' && (
                    <LuckyClawMachine
                      activeTickets={activeTickets}
                      isDrawing={isDrawing}
                      onStartDraw={handleStartDraw}
                      onCompleteDraw={handleCompleteDraw}
                      onShuffle={handleShuffleTickets}
                    />
                  )}
                  {gameMode === 'slot' && (
                    <LuckySlotMachine
                      activeTickets={activeTickets}
                      isDrawing={isDrawing}
                      onStartDraw={handleStartDraw}
                      onCompleteDraw={handleCompleteDraw}
                      onShuffle={handleShuffleTickets}
                    />
                  )}
                </>
              )}
            </div>
          </section>
        </div>

        {/* Section 5: Winner Log */}
        <WinnerLogSection
          winners={winners}
          isDrawing={isDrawing}
          onResetWinners={handleResetEvent}
        />
      </main>

      <footer className="border-t border-white/10 py-5 text-center text-xs text-[#7B74AB]">
        <span>LUCKY ARCADE 幸運抽獎樂園 · 採用 Web Crypto 無偏差隨機演算法</span>
      </footer>

      <WinCelebrationModal
        winner={latestWinnerModal}
        remainingTicketCount={activeTickets.length}
        onClose={() => {
          soundEngine.playClick();
          setLatestWinnerModal(null);
        }}
      />
    </div>
  );
}
