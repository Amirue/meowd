import type { CreateBoardInput, PreviewInput } from '../../shared/schemas.ts';
import type {
  BoardComparison,
  CreateBoardResponse,
  PreviewResponse,
  PublicBoard,
  SubmitResponse,
} from '../../shared/types.ts';

export interface SubmitInput {
  token: string;
  name: string;
  moodId: string;
  caption: string;
  previewToken?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly details?: Record<string, string[]>;

  constructor(message: string, status: number, details?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError('We could not reach the server. Check your connection and try again.', 0);
  }

  const contentType = response.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json')
    ? ((await response.json().catch(() => null)) as
        | { error?: string; details?: Record<string, string[]> }
        | null)
    : null;

  if (!response.ok) {
    throw new ApiError(
      body?.error ?? `Something went wrong (error ${response.status}). Please try again.`,
      response.status,
      body?.details,
    );
  }

  return body as T;
}

export const api = {
  getBoard(code: string): Promise<PublicBoard> {
    return request<PublicBoard>(`/api/boards/${encodeURIComponent(code)}`);
  },

  getHostBoard(code: string, hostKey: string): Promise<PublicBoard> {
    return request<PublicBoard>(`/api/boards/${encodeURIComponent(code)}/host`, {
      headers: { 'x-host-key': hostKey },
    });
  },

  createBoard(input: CreateBoardInput): Promise<CreateBoardResponse> {
    return request<CreateBoardResponse>('/api/boards', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  previewCat(input: PreviewInput): Promise<PreviewResponse> {
    return request<PreviewResponse>('/api/previews', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  submitCheckin(code: string, input: SubmitInput): Promise<SubmitResponse> {
    return request<SubmitResponse>(`/api/boards/${encodeURIComponent(code)}/participants`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  startRound(code: string, hostKey: string, prompt: string): Promise<PublicBoard> {
    return request<PublicBoard>(`/api/boards/${encodeURIComponent(code)}/round`, {
      method: 'POST',
      headers: { 'x-host-key': hostKey },
      body: JSON.stringify({ prompt }),
    });
  },

  setStatus(code: string, hostKey: string, status: 'open' | 'closed'): Promise<PublicBoard> {
    return request<PublicBoard>(`/api/boards/${encodeURIComponent(code)}/status`, {
      method: 'POST',
      headers: { 'x-host-key': hostKey },
      body: JSON.stringify({ status }),
    });
  },

  getComparison(
    code: string,
    hostKey: string,
    rounds: { before?: number; after?: number } = {},
  ): Promise<BoardComparison> {
    const query = new URLSearchParams();
    if (rounds.before !== undefined) query.set('before', String(rounds.before));
    if (rounds.after !== undefined) query.set('after', String(rounds.after));
    const queryString = query.toString();
    return request<BoardComparison>(
      `/api/boards/${encodeURIComponent(code)}/compare${queryString ? `?${queryString}` : ''}`,
      { headers: { 'x-host-key': hostKey } },
    );
  },
};
