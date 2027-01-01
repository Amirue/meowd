import type { CataasLike } from './cataas.ts';
import { DEMO_CODE, generateHostKey, generatePublicId } from './codes.ts';
import type { Store } from './db.ts';
import { fallbackSvg, type MediaStore } from './media.ts';
import type { PublicBoard } from '../shared/types.ts';

export const DEMO_PROMPT = 'How are you arriving today?';
export const DEMO_AFTER_PROMPT = 'How are you leaving today?';

/** The same five people check in before a session and again after it. */
const DEMO_BEFORE = [
  { name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' },
  { name: 'Aiman', moodId: 'excited', caption: 'let’s gooo' },
  { name: 'Mei', moodId: 'curious', caption: 'here to learn everything' },
  { name: 'Hafiz', moodId: 'chill', caption: 'coffee in hand, all good' },
  { name: 'Priya', moodId: 'overwhelmed', caption: 'five meetings before lunch' },
] as const;

const DEMO_AFTER = [
  { name: 'Farah', moodId: 'happy', caption: 'fully charged' },
  { name: 'Aiman', moodId: 'excited', caption: 'still buzzing' },
  { name: 'Mei', moodId: 'happy', caption: 'that clicked' },
  { name: 'Hafiz', moodId: 'chill', caption: 'second coffee, all good' },
  { name: 'Priya', moodId: 'chill', caption: 'lunch helped' },
] as const;

interface DemoCheckin {
  round: 1 | 2;
  /** Same token across rounds so the public comparison pairs each person. */
  token: string;
  name: string;
  moodId: string;
  caption: string;
}

const DEMO_CHECKINS: DemoCheckin[] = [
  ...DEMO_BEFORE.map((entry, index) => ({
    round: 1 as const,
    token: `demo-seed-${index + 1}`,
    ...entry,
  })),
  ...DEMO_AFTER.map((entry, index) => ({
    round: 2 as const,
    token: `demo-seed-${index + 1}`,
    ...entry,
  })),
];

const DEMO_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Recreates the public DEMO board with a small, complete Before → After story:
 * five people check in before a session (round 1) and again after it (round 2,
 * the current wall), paired by the same browser token. Runs in the background on
 * boot; if Cataas is down, placeholder cats fill both rounds instead.
 */
export async function seedDemoBoard(input: {
  store: Store;
  media: MediaStore;
  cataas: CataasLike;
  now?: () => number;
  onChange?: (version: number) => void;
}): Promise<PublicBoard | undefined> {
  const { store, media, cataas, onChange } = input;
  const now = input.now ?? Date.now;
  const hostKey = generateHostKey();

  store.deleteBoard(DEMO_CODE);
  const base = now();
  store.createBoard({
    code: DEMO_CODE,
    hostKey,
    prompt: DEMO_PROMPT,
    template: 'beforeafter',
    now: base,
    ttlMs: DEMO_TTL_MS,
  });

  // Resolve all ten cats in parallel so the demo wall fills in seconds instead
  // of waiting for ten sequential Cataas round-trips; then insert in order.
  const prepared = await Promise.all(
    DEMO_CHECKINS.map(async (entry) => {
      try {
        const resolved = await cataas.resolveMoodCat(entry.moodId, entry.caption);
        if (resolved) {
          return {
            entry,
            catId: resolved.catId,
            sourceUrl: resolved.sourceUrl,
            imageUrl: media.saveImage(
              `${resolved.catId}|${resolved.sourceUrl}`,
              resolved.bytes,
              resolved.contentType,
            ),
          };
        }
      } catch {
        // fall through to placeholder
      }
      return {
        entry,
        catId: 'placeholder',
        sourceUrl: '',
        imageUrl: media.saveSvg(
          `fallback|${entry.moodId}|${entry.caption}`,
          fallbackSvg(entry.moodId, entry.caption),
        ),
      };
    }),
  );

  let afterRoundStarted = false;
  for (const item of prepared) {
    const { entry } = item;
    if (entry.round === 2 && !afterRoundStarted) {
      const next = store.nextRound(DEMO_CODE, DEMO_AFTER_PROMPT, now());
      afterRoundStarted = true;
      if (next) onChange?.(next.version);
    }

    store.upsertParticipant({
      boardId: DEMO_CODE,
      clientToken: entry.token,
      round: entry.round,
      publicId: generatePublicId(),
      name: entry.name,
      moodId: entry.moodId,
      caption: entry.caption,
      catId: item.catId,
      imageUrl: item.imageUrl,
      sourceUrl: item.sourceUrl,
      now: now(),
    });

    const board = store.getBoard(DEMO_CODE, now());
    if (board) onChange?.(board.version);
  }

  return store.getBoard(DEMO_CODE, now());
}
