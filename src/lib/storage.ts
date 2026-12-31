/** The same browser’s check-in from an earlier round, kept for the before/after view. */
export interface StoredPreviousCheckin {
  moodId: string;
  caption: string;
  imageUrl: string;
}

export interface StoredCheckin {
  round: number;
  participantId: string;
  name: string;
  moodId: string;
  caption: string;
  imageUrl: string;
  previous?: StoredPreviousCheckin;
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(`meowd:${key}`);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(`meowd:${key}`, value);
  } catch {
    // Storage can be unavailable (private mode, quota). The app still works in-memory.
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(`meowd:${key}`);
  } catch {
    // ignore
  }
}

function generateToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2);
  return `tok-${Date.now().toString(36)}-${random}`;
}

/** Stable per-board, per-browser secret that lets a participant edit their own check-in. */
export function getOrCreateClientToken(code: string): string {
  const key = `token:${code}`;
  const existing = read(key);
  if (existing) return existing;
  const token = generateToken();
  write(key, token);
  return token;
}

export function getHostKey(code: string): string | null {
  return read(`host:${code}`);
}

export function saveHostKey(code: string, hostKey: string): void {
  write(`host:${code}`, hostKey);
}

export function getStoredCheckin(code: string): StoredCheckin | null {
  const raw = read(`me:${code}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredCheckin>;
    if (
      typeof parsed.round === 'number' &&
      typeof parsed.participantId === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.moodId === 'string' &&
      typeof parsed.caption === 'string' &&
      typeof parsed.imageUrl === 'string'
    ) {
      const previous = parsed.previous as Partial<StoredPreviousCheckin> | undefined;
      const validPrevious =
        previous &&
        typeof previous.moodId === 'string' &&
        typeof previous.caption === 'string' &&
        typeof previous.imageUrl === 'string'
          ? {
              moodId: previous.moodId,
              caption: previous.caption,
              imageUrl: previous.imageUrl,
            }
          : undefined;
      return {
        round: parsed.round,
        participantId: parsed.participantId,
        name: parsed.name,
        moodId: parsed.moodId,
        caption: parsed.caption,
        imageUrl: parsed.imageUrl,
        ...(validPrevious ? { previous: validPrevious } : {}),
      };
    }
  } catch {
    // corrupt entry — ignore
  }
  return null;
}

export function saveStoredCheckin(code: string, checkin: StoredCheckin): void {
  write(`me:${code}`, JSON.stringify(checkin));
}

export function clearStoredCheckin(code: string): void {
  remove(`me:${code}`);
}

export function getRememberedName(): string {
  return read('name') ?? '';
}

export function rememberName(name: string): void {
  write('name', name);
}
