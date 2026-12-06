export type GameMode = 'spin' | 'claw' | 'slot';

export interface Participant {
  id: string;
  name: string;
  ticketCount: number;
  color: string;
}

export interface Ticket {
  id: string;
  code: string;
  sequence: number;
  participantId: string;
  participantName: string;
  color: string;
}

export interface WinnerRecord {
  id: string;
  order: number;
  participantId: string;
  participantName: string;
  ticketCode: string;
  gameMode: GameMode;
  timestamp: number;
  color: string;
}

export interface AudioSettings {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
}
