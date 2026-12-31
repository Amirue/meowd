export type BoardStatus = 'open' | 'closed';

export interface PublicParticipant {
  id: string;
  name: string;
  moodId: string;
  caption: string;
  imageUrl: string;
  createdAt: number;
  updatedAt: number;
}

export interface MoodCount {
  id: string;
  count: number;
}

export interface PublicBoard {
  code: string;
  prompt: string;
  template: string;
  round: number;
  status: BoardStatus;
  version: number;
  participantCount: number;
  participants: PublicParticipant[];
  moods: MoodCount[];
  createdAt: number;
  expiresAt: number;
}

export interface CreateBoardResponse {
  code: string;
  hostKey: string;
  board: PublicBoard;
}

export interface PreviewResponse {
  previewToken: string;
  moodId: string;
  caption: string;
  catId: string;
  imageUrl: string;
  fallback: boolean;
}

export interface SubmitResponse {
  participant: PublicParticipant;
  board: PublicBoard;
  /** The same browser’s check-in from the most recent earlier round, if any. */
  previous: PublicParticipant | null;
}

export interface CompareRound {
  round: number;
  prompt: string;
  count: number;
}

export interface CompareEntry {
  /** Opaque key for rendering. Never the browser-held client token. */
  key: string;
  /** Display name: the after-round name when present, otherwise the before-round name. */
  name: string;
  before: PublicParticipant | null;
  after: PublicParticipant | null;
  nameChanged: boolean;
}

export interface MoodShift {
  id: string;
  before: number;
  after: number;
}

/** Host-only view of two rounds, paired by the browser each person checked in from. */
export interface BoardComparison {
  code: string;
  template: string;
  before: CompareRound;
  after: CompareRound;
  summary: {
    matched: number;
    shifted: number;
    stayed: number;
    onlyBefore: number;
    onlyAfter: number;
  };
  pulse: MoodShift[];
  entries: CompareEntry[];
}

export interface ApiErrorBody {
  error: string;
  details?: Record<string, string[]>;
}
