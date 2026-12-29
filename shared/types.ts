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
}

export interface ApiErrorBody {
  error: string;
  details?: Record<string, string[]>;
}
