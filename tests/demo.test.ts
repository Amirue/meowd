import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CataasLike, ResolvedCat } from '../server/cataas.ts';
import { DEMO_CODE } from '../server/codes.ts';
import { Store } from '../server/db.ts';
import { DEMO_AFTER_PROMPT, DEMO_PROMPT, seedDemoBoard } from '../server/demo.ts';
import { MediaStore } from '../server/media.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fakeCataas(available: boolean): CataasLike {
  let calls = 0;
  return {
    async resolveMoodCat(moodId: string, caption: string): Promise<ResolvedCat | null> {
      calls += 1;
      if (!available) return null;
      return {
        catId: `seed-${calls}`,
        sourceUrl: `https://cataas.com/cat/seed-${calls}/says/${encodeURIComponent(caption)}`,
        bytes: Buffer.from([1, 2, 3, calls]),
        contentType: 'image/jpeg',
        usedTag: moodId,
        usedFallbackTag: false,
      };
    },
  };
}

function setup(available: boolean) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'meowd-demo-'));
  dirs.push(dir);
  const store = new Store(':memory:');
  const media = new MediaStore(path.join(dir, 'media'));
  return { store, media, cataas: fakeCataas(available) };
}

describe('seedDemoBoard', () => {
  it('seeds a two-round Before → After board with the same five people in both rounds', async () => {
    const ctx = setup(true);
    const versions: number[] = [];
    let clock = 1_000_000;
    const board = await seedDemoBoard({
      store: ctx.store,
      media: ctx.media,
      cataas: ctx.cataas,
      now: () => clock++,
      onChange: (version) => versions.push(version),
    });

    expect(board?.code).toBe(DEMO_CODE);
    expect(board?.template).toBe('beforeafter');
    expect(board?.round).toBe(2);
    expect(board?.prompt).toBe(DEMO_AFTER_PROMPT);
    expect(board?.participantCount).toBe(5);
    expect(board?.participants.map((p) => p.name)).toEqual([
      'Farah',
      'Aiman',
      'Mei',
      'Hafiz',
      'Priya',
    ]);
    expect(board?.participants.every((p) => p.imageUrl.endsWith('.jpg'))).toBe(true);
    expect(board?.moods.find((m) => m.id === 'happy')?.count).toBe(2);
    expect(board?.moods.find((m) => m.id === 'chill')?.count).toBe(2);
    expect(board?.moods.find((m) => m.id === 'excited')?.count).toBe(1);
    expect(board?.moods.find((m) => m.id === 'overwhelmed')?.count).toBe(0);
    // Five before inserts, the round bump, then five after inserts.
    expect(versions).toHaveLength(11);
    expect(versions).toEqual([...versions].sort((a, b) => a - b));

    const comparison = ctx.store.getComparison(DEMO_CODE, 1, 2, clock);
    expect(comparison?.before).toMatchObject({ round: 1, prompt: DEMO_PROMPT, count: 5 });
    expect(comparison?.after).toMatchObject({
      round: 2,
      prompt: DEMO_AFTER_PROMPT,
      count: 5,
    });
    expect(comparison?.summary).toEqual({
      matched: 5,
      shifted: 3,
      stayed: 2,
      onlyBefore: 0,
      onlyAfter: 0,
    });
    expect(comparison?.entries.map((entry) => entry.name)).toEqual([
      'Farah',
      'Aiman',
      'Mei',
      'Hafiz',
      'Priya',
    ]);
    expect(comparison?.entries[0]?.before).toMatchObject({ moodId: 'sleepy', caption: 'running on 20% battery' });
    expect(comparison?.entries[0]?.after).toMatchObject({ moodId: 'happy', caption: 'fully charged' });
  });

  it('falls back to SVG placeholder cats for both rounds when Cataas is unavailable', async () => {
    const ctx = setup(false);
    const board = await seedDemoBoard({ store: ctx.store, media: ctx.media, cataas: ctx.cataas });

    expect(board?.participantCount).toBe(5);
    expect(board?.participants.every((p) => p.imageUrl.endsWith('.svg'))).toBe(true);
    const comparison = ctx.store.getComparison(DEMO_CODE, 1, 2, Date.now());
    expect(comparison?.summary.matched).toBe(5);
    expect(
      comparison?.entries.every(
        (entry) => entry.before?.imageUrl.endsWith('.svg') && entry.after?.imageUrl.endsWith('.svg'),
      ),
    ).toBe(true);
  });

  it('replaces any previous DEMO board instead of duplicating it', async () => {
    const ctx = setup(true);
    await seedDemoBoard({ store: ctx.store, media: ctx.media, cataas: ctx.cataas });
    const board = await seedDemoBoard({ store: ctx.store, media: ctx.media, cataas: ctx.cataas });

    expect(board?.participantCount).toBe(5);
    expect(board?.round).toBe(2);
    expect(ctx.store.countBoards()).toBe(1);
  });
});
