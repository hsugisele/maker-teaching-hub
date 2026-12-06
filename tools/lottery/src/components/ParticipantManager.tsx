import React, { useState } from 'react';
import {
  UserPlus,
  Trash2,
  RotateCcw,
  Check,
  Pencil,
  X,
  Ticket as TicketIcon,
  Users,
  Minus,
  Plus,
} from 'lucide-react';
import { Participant, Ticket } from '../types/raffle';
import { formatWinProbability } from '../utils/raffleEngine';
import { soundEngine } from '../utils/soundEngine';

interface ParticipantManagerProps {
  participants: Participant[];
  allTickets: Ticket[];
  activeTickets: Ticket[];
  eliminatedIds: Set<string>;
  isDrawing: boolean;
  onAddParticipant: (name: string, ticketCount: number) => string | null;
  onUpdateParticipant: (id: string, name: string, ticketCount: number) => string | null;
  onRemoveParticipant: (id: string) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
}

export const ParticipantManager: React.FC<ParticipantManagerProps> = ({
  participants,
  allTickets,
  activeTickets,
  eliminatedIds,
  isDrawing,
  onAddParticipant,
  onUpdateParticipant,
  onRemoveParticipant,
  onClearAll,
  onLoadSample,
}) => {
  const [activeTab, setActiveTab] = useState<'roster' | 'tickets'>('roster');
  const [newName, setNewName] = useState('');
  const [newTickets, setNewTickets] = useState<number>(1);
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTickets, setEditTickets] = useState<number>(1);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDrawing) return;
    soundEngine.playClick();
    const err = onAddParticipant(newName, newTickets);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    setNewName('');
    setNewTickets(1);
  };

  const startEdit = (p: Participant) => {
    if (isDrawing) return;
    soundEngine.playClick();
    setEditingId(p.id);
    setEditName(p.name);
    setEditTickets(p.ticketCount);
    setEditError(null);
  };

  const saveEdit = (id: string) => {
    if (isDrawing) return;
    soundEngine.playClick();
    const err = onUpdateParticipant(id, editName, editTickets);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingId(null);
    setEditError(null);
  };

  const totalActiveTickets = activeTickets.length;

  return (
    <section
      id="roster-section"
      className="rounded-2xl bg-[#1D1944] border border-white/10 p-5 sm:p-6 flex flex-col h-full"
    >
      {/* Header + Segmented View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <h2 className="text-lg font-bold text-[#F8F7FF]">抽獎名單與抽獎券</h2>
          <p className="mt-0.5 text-xs text-[#9D97C8]">
            每人可設定 1–99 次機會 · 建議單輪 20 人以內
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#100D2B] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActiveTab('roster');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'roster'
                ? 'bg-[#35E7FF] text-[#100D2B]'
                : 'text-[#C9C4F0] hover:text-[#F8F7FF]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>參加者 ({participants.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActiveTab('tickets');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'tickets'
                ? 'bg-[#35E7FF] text-[#100D2B]'
                : 'text-[#C9C4F0] hover:text-[#F8F7FF]'
            }`}
          >
            <TicketIcon className="h-3.5 w-3.5" />
            <span>抽獎券池 ({totalActiveTickets})</span>
          </button>
        </div>
      </div>

      {activeTab === 'roster' ? (
        <>
          {/* Add Participant Form */}
          <form onSubmit={handleAddSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label htmlFor="participant-name-input" className="sr-only">
                  參加者姓名
                </label>
                <input
                  id="participant-name-input"
                  type="text"
                  value={newName}
                  maxLength={24}
                  disabled={isDrawing}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="輸入姓名（如：小明）"
                  className="w-full h-11 rounded-xl bg-[#100D2B] border border-white/15 px-3.5 text-sm text-[#F8F7FF] placeholder-[#7B74AB] focus:border-[#35E7FF] focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="sm:col-span-3 flex items-center h-11 rounded-xl bg-[#100D2B] border border-white/15 px-1.5">
                <button
                  type="button"
                  disabled={isDrawing || newTickets <= 1}
                  onClick={() => setNewTickets((n) => Math.max(1, n - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C9C4F0] hover:bg-white/10 disabled:opacity-35"
                  aria-label="減少抽獎次數"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <label htmlFor="participant-tickets-input" className="sr-only">
                  抽獎次數
                </label>
                <input
                  id="participant-tickets-input"
                  type="number"
                  min={1}
                  max={99}
                  disabled={isDrawing}
                  value={newTickets}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (Number.isNaN(val)) {
                      setNewTickets(1);
                    } else {
                      setNewTickets(Math.max(1, Math.min(99, val)));
                    }
                  }}
                  className="w-full bg-transparent text-center font-mono-num text-sm font-bold text-[#FFE66D] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  disabled={isDrawing || newTickets >= 99}
                  onClick={() => setNewTickets((n) => Math.min(99, n + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C9C4F0] hover:bg-white/10 disabled:opacity-35"
                  aria-label="增加抽獎次數"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={isDrawing}
                  className="inline-flex w-full h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FF4FA3] px-4 text-sm font-bold text-[#100D2B] hover:bg-[#FF6AB2] transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>新增</span>
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-[#FF6B8B]">
                {formError}
              </p>
            )}

            {participants.length > 20 && (
              <p className="text-xs text-[#FFE66D]">
                提示：目前共有 {participants.length} 位參加者（已超過 20 人建議容量，轉盤標籤將自動精簡顯示）。
              </p>
            )}
          </form>

          {/* Quick Roster Toolbar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={isDrawing}
              onClick={() => {
                soundEngine.playClick();
                setConfirmClear(false);
                onLoadSample();
              }}
              className="inline-flex items-center gap-1.5 text-[#35E7FF] hover:text-[#8DF3FF] disabled:opacity-45 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>載入範例名單</span>
            </button>

            {participants.length > 0 && (
              <div className="flex items-center gap-2">
                {!confirmClear ? (
                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => {
                      soundEngine.playClick();
                      setConfirmClear(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-[#9D97C8] hover:text-[#FF6B8B] disabled:opacity-45 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>清空全部名單</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-[#FF6B8B] font-medium">確定清空？</span>
                    <button
                      type="button"
                      disabled={isDrawing}
                      onClick={() => {
                        soundEngine.playClick();
                        setConfirmClear(false);
                        onClearAll();
                      }}
                      className="rounded-md bg-[#FF4FA3] px-2.5 py-1 text-xs font-bold text-[#100D2B] whitespace-nowrap"
                    >
                      確認清空
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-md bg-white/10 px-2.5 py-1 text-xs text-[#C9C4F0] whitespace-nowrap"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Participant Rows */}
          <div className="mt-3 flex-1 overflow-y-auto max-h-[430px] divide-y divide-white/8 pr-1">
            {participants.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#9D97C8]">
                <p>目前尚無抽獎參加者</p>
                <p className="mt-1 text-xs text-[#7B74AB]">
                  請於上方輸入姓名新增，或點擊「載入範例名單」快速體驗
                </p>
              </div>
            ) : (
              participants.map((p) => {
                const isEliminated = eliminatedIds.has(p.id);
                const isEditing = editingId === p.id;
                const prob = isEliminated
                  ? '0.0%'
                  : formatWinProbability(p.ticketCount, totalActiveTickets);

                return (
                  <div
                    key={p.id}
                    className={`py-3 transition-opacity ${
                      isEliminated ? 'opacity-50' : 'opacity-100'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editName}
                            maxLength={24}
                            onChange={(e) => setEditName(e.target.value)}
                            className="flex-1 h-9 rounded-lg bg-[#100D2B] border border-[#35E7FF] px-2.5 text-sm text-[#F8F7FF] focus:outline-none"
                          />
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={editTickets}
                            onChange={(e) => {
                              const v = parseInt(e.target.value, 10);
                              setEditTickets(Number.isNaN(v) ? 1 : Math.max(1, Math.min(99, v)));
                            }}
                            className="w-16 h-9 rounded-lg bg-[#100D2B] border border-[#35E7FF] px-2 text-center font-mono-num text-sm font-bold text-[#FFE66D] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(p.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#65F5B1] text-[#100D2B]"
                            aria-label="儲存修改"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditError(null);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[#C9C4F0]"
                            aria-label="取消修改"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        {editError && (
                          <p className="text-xs text-[#FF6B8B]">{editError}</p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: p.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-sm font-bold truncate ${
                                  isEliminated ? 'line-through text-[#9D97C8]' : 'text-[#F8F7FF]'
                                }`}
                              >
                                {p.name}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#9D97C8] tabular-nums">
                              <span>
                                {isEliminated ? '0 張有效' : `${p.ticketCount} 張抽獎券`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className={isEliminated ? 'text-[#9D97C8]' : 'text-[#35E7FF]'}>
                                {isEliminated ? '已中獎淘汰' : `中獎率 ${prob}`}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!isEliminated && (
                            <>
                              <button
                                type="button"
                                disabled={isDrawing || p.ticketCount <= 1}
                                onClick={() => {
                                  soundEngine.playClick();
                                  onUpdateParticipant(p.id, p.name, p.ticketCount - 1);
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C9C4F0] hover:bg-white/10 disabled:opacity-30"
                                aria-label={`減少 ${p.name} 的抽獎次數`}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isDrawing || p.ticketCount >= 99}
                                onClick={() => {
                                  soundEngine.playClick();
                                  onUpdateParticipant(p.id, p.name, p.ticketCount + 1);
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C9C4F0] hover:bg-white/10 disabled:opacity-30"
                                aria-label={`增加 ${p.name} 的抽獎次數`}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isDrawing}
                            onClick={() => startEdit(p)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C9C4F0] hover:bg-white/10 hover:text-[#FFE66D] disabled:opacity-35"
                            aria-label={`編輯 ${p.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isDrawing}
                            onClick={() => {
                              soundEngine.playClick();
                              onRemoveParticipant(p.id);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C9C4F0] hover:bg-white/10 hover:text-[#FF6B8B] disabled:opacity-35"
                            aria-label={`刪除 ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* Ticket Pool Inspector View */
        <div className="mt-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between text-xs text-[#9D97C8] pb-3">
            <span>系統自動依參加者次數產生唯一抽獎券編號</span>
            <span className="font-mono-num text-[#65F5B1]">
              有效 {activeTickets.length} / 總計 {allTickets.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[470px] divide-y divide-white/8 pr-1">
            {allTickets.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#9D97C8]">
                尚無任何抽獎券
              </div>
            ) : (
              allTickets.map((ticket) => {
                const isEliminated = eliminatedIds.has(ticket.participantId);
                return (
                  <div
                    key={ticket.id}
                    className={`flex items-center justify-between py-2.5 text-sm ${
                      isEliminated ? 'opacity-40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: ticket.color }}
                      />
                      <span className="font-mono-num text-xs font-bold text-[#FFE66D]">
                        {ticket.code}
                      </span>
                      <span className={`truncate font-medium ${isEliminated ? 'line-through' : ''}`}>
                        {ticket.participantName}
                      </span>
                    </div>
                    <span
                      className={`text-xs whitespace-nowrap ${
                        isEliminated ? 'text-[#9D97C8]' : 'text-[#65F5B1]'
                      }`}
                    >
                      {isEliminated ? '已淘汰移除' : '有效抽獎券'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
};
