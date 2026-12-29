import type { CataasLike } from './cataas.ts';
import { DEMO_CODE, generateHostKey, generatePublicId } from './codes.ts';
import type { Store } from './db.ts';
import { fallbackSvg, type MediaStore } from './media.ts';
import type { PublicBoard } from '../shared/types.ts';

export const DEMO_PROMPT = 'How are you arriving today?';

const DEMO_CHECKINS = [
  { name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' },
  { name: 'Aiman', moodId: 'excited', caption: 'let’s gooo' },
  { name: 'Mei', moodId: 'curious', caption: 'here to learn everything' },
  { name: 'Hafiz', moodId: 'chill', caption: 'coffee in hand, all good' },
  { name: 'Priya', moodId: 'overwhelmed', caption: 'five meetings before lunch' },
] as const;

const DEMO_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Recreates the public DEMO board with a handful of real Cataas-generated
 * check-ins. Runs in the background on boot so the server starts instantly;
 * if Cataas is down, placeholder cats fill the wall instead.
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
    template: 'checkin',
    now: base,
    ttlMs: DEMO_TTL_MS,
  });

  // Resolve all five cats in parallel so the demo wall fills in ~3 s instead of
  // waiting for five sequential Cataas round-trips; then insert in display order.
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

  for (let index = 0; index < prepared.length; index += 1) {
    const item = prepared[index];
    if (!item) continue;
    const { entry } = item;

    store.upsertParticipant({
      boardId: DEMO_CODE,
      clientToken: `demo-seed-${index + 1}`,
      round: 1,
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
