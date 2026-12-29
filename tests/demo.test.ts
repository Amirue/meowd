import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CataasLike, ResolvedCat } from '../server/cataas.ts';
import { DEMO_CODE } from '../server/codes.ts';
import { Store } from '../server/db.ts';
import { seedDemoBoard } from '../server/demo.ts';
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
  it('creates the DEMO board with five ordered, real-cat check-ins and reports each change', async () => {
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
    expect(board?.participantCount).toBe(5);
    expect(board?.participants.map((p) => p.name)).toEqual(['Farah', 'Aiman', 'Mei', 'Hafiz', 'Priya']);
    expect(board?.participants.every((p) => p.imageUrl.endsWith('.jpg'))).toBe(true);
    expect(board?.moods.find((m) => m.id === 'sleepy')?.count).toBe(1);
    expect(versions).toHaveLength(5);
    expect(versions).toEqual([...versions].sort((a, b) => a - b));
  });

  it('falls back to SVG placeholder cats when Cataas is unavailable', async () => {
    const ctx = setup(false);
    const board = await seedDemoBoard({ store: ctx.store, media: ctx.media, cataas: ctx.cataas });

    expect(board?.participantCount).toBe(5);
    expect(board?.participants.every((p) => p.imageUrl.endsWith('.svg'))).toBe(true);
  });

  it('replaces any previous DEMO board instead of duplicating it', async () => {
    const ctx = setup(true);
    await seedDemoBoard({ store: ctx.store, media: ctx.media, cataas: ctx.cataas });
    const board = await seedDemoBoard({ store: ctx.store, media: ctx.media, cataas: ctx.cataas });

    expect(board?.participantCount).toBe(5);
    expect(ctx.store.countBoards()).toBe(1);
  });
});
