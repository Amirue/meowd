import { randomBytes, randomInt } from 'node:crypto';

/** No I, O, 0 or 1 — easier to read out loud and type on a phone. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const BOARD_CODE_LENGTH = 5;
export const DEMO_CODE = 'DEMO';
export const BOARD_CODE_PATTERN = /^[A-Z0-9]{4,8}$/;

export function generateBoardCode(length = BOARD_CODE_LENGTH): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export function generateHostKey(): string {
  return randomBytes(24).toString('base64url');
}

export function generatePublicId(): string {
  return randomBytes(6).toString('hex');
}

/** Returns the normalised code, or null when the input cannot be a board code. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return BOARD_CODE_PATTERN.test(code) ? code : null;
}
