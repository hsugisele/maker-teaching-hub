import { GameMode, Participant, Ticket, WinnerRecord } from '../types/raffle';

export const ARCADE_COLORS: string[] = [
  '#FF4FA3', // 霓虹粉
  '#35E7FF', // 亮青色
  '#FFE66D', // 螢光黃
  '#65F5B1', // 螢光綠
  '#A78BFA', // 星雲紫
  '#FF8A5B', // 珊瑚橘
  '#38BDF8', // 天際藍
  '#F472B6', // 櫻桃粉
  '#4ADE80', // 薄荷綠
  '#FBBF24', // 琥珀金
  '#C084FC', // 電光紫
  '#2DD4BF', // 藍綠色
];

export const GAME_MODE_META: Record<
  GameMode,
  { id: GameMode; label: string; englishLabel: string; shortDesc: string }
> = {
  spin: {
    id: 'spin',
    label: '幸運大轉盤',
    englishLabel: 'LUCKY SPIN',
    shortDesc: '轉盤依有效抽獎券等分呈現，指針停駐即揭曉得主',
  },
  claw: {
    id: 'claw',
    label: '幸運夾娃娃機',
    englishLabel: 'LUCKY CLAW',
    shortDesc: '機械爪精準鎖定膠囊夾取，送入出口揭曉中獎者',
  },
  slot: {
    id: 'slot',
    label: '幸運拉霸機',
    englishLabel: 'LUCKY SLOTS',
    shortDesc: '三轉輪高速轉動鎖定，777 JACKPOT 連線揭曉得主',
  },
};

export const SAMPLE_PARTICIPANTS: Participant[] = [
  { id: 'p-sample-1', name: '小明', ticketCount: 1, color: ARCADE_COLORS[0] },
  { id: 'p-sample-2', name: '小華', ticketCount: 3, color: ARCADE_COLORS[1] },
  { id: 'p-sample-3', name: '小美', ticketCount: 2, color: ARCADE_COLORS[2] },
  { id: 'p-sample-4', name: '小強', ticketCount: 4, color: ARCADE_COLORS[3] },
];

export function pickParticipantColor(index: number): string {
  return ARCADE_COLORS[index % ARCADE_COLORS.length];
}

export function createParticipantId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `p-${crypto.randomUUID()}`;
  }
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Generates all tickets deterministically from the participant roster,
 * preserving ticket codes per participant and removing all tickets belonging
 * to eliminated (already-won) participants.
 */
export function buildTicketPools(
  participants: Participant[],
  eliminatedParticipantIds: Set<string>
): { allTickets: Ticket[]; activeTickets: Ticket[] } {
  const allTickets: Ticket[] = [];
  const activeTickets: Ticket[] = [];
  let seq = 1;

  for (const participant of participants) {
    const count = Math.max(1, Math.min(99, Math.floor(participant.ticketCount)));
    const isEliminated = eliminatedParticipantIds.has(participant.id);

    for (let i = 0; i < count; i++) {
      const code = `T-${String(seq).padStart(3, '0')}`;
      const ticket: Ticket = {
        id: `${participant.id}-${seq}`,
        code,
        sequence: seq,
        participantId: participant.id,
        participantName: participant.name,
        color: participant.color,
      };
      allTickets.push(ticket);
      if (!isEliminated) {
        activeTickets.push(ticket);
      }
      seq++;
    }
  }

  return { allTickets, activeTickets };
}

/**
 * Cryptographically strong, unbiased random selection using crypto.getRandomValues()
 * with rejection sampling to eliminate modulo bias.
 */
export function drawUnbiasedTicket(activeTickets: Ticket[]): Ticket | null {
  const length = activeTickets.length;
  if (length === 0) return null;
  if (length === 1) return activeTickets[0];

  const maxUint32 = 0x100000000;
  const limit = Math.floor(maxUint32 / length) * length;
  const buf = new Uint32Array(1);

  let randValue = 0;
  do {
    window.crypto.getRandomValues(buf);
    randValue = buf[0];
  } while (randValue >= limit);

  const index = randValue % length;
  return activeTickets[index];
}

/**
 * Cryptographically unbiased Fisher-Yates shuffle for active tickets.
 */
export function shuffleTicketsCrypto(tickets: Ticket[]): Ticket[] {
  const copy = [...tickets];
  const buf = new Uint32Array(1);
  const maxUint32 = 0x100000000;

  for (let i = copy.length - 1; i > 0; i--) {
    const range = i + 1;
    const limit = Math.floor(maxUint32 / range) * range;
    let randValue = 0;
    do {
      window.crypto.getRandomValues(buf);
      randValue = buf[0];
    } while (randValue >= limit);
    const j = randValue % range;
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatWinProbability(ticketCount: number, totalActiveTickets: number): string {
  if (totalActiveTickets <= 0 || ticketCount <= 0) return '0.0%';
  const pct = (ticketCount / totalActiveTickets) * 100;
  return `${pct.toFixed(1)}%`;
}

export function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString('zh-TW', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function exportWinnersCSV(winners: WinnerRecord[]): void {
  const headers = ['得獎順序', '得獎者姓名', '中獎抽獎券編號', '遊戲模式', '得獎時間'];
  const rows = winners.map((w) => [
    `第 ${w.order} 輪`,
    `"${w.participantName.replace(/"/g, '""')}"`,
    w.ticketCode,
    GAME_MODE_META[w.gameMode].label,
    new Date(w.timestamp).toLocaleString('zh-TW', { hour12: false }),
  ]);

  const csvContent =
    '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const dateTag = new Date().toISOString().slice(0, 10);
  link.download = `lucky-arcade-winners-${dateTag}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
