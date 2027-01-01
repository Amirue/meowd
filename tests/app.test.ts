import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import type { AppOptions } from '../server/app.ts';
import type { CataasLike, ResolvedCat } from '../server/cataas.ts';
import { Store } from '../server/db.ts';
import { MediaStore } from '../server/media.ts';

class FakeCataas implements CataasLike {
  calls: { moodId: string; caption: string }[] = [];
  unavailable = false;

  async resolveMoodCat(moodId: string, caption: string): Promise<ResolvedCat | null> {
    this.calls.push({ moodId, caption });
    if (this.unavailable) return null;
    const n = this.calls.length;
    return {
      catId: `cat-${n}`,
      sourceUrl: `https://cataas.com/cat/cat-${n}/says/${encodeURIComponent(caption)}`,
      bytes: Buffer.from([1, 2, 3, n]),
      contentType: 'image/png',
      usedTag: moodId,
      usedFallbackTag: false,
    };
  }
}

const cleanups: (() => void)[] = [];

function setup(overrides: Partial<AppOptions> = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'meowd-app-'));
  const store = new Store(':memory:');
  const media = new MediaStore(path.join(dir, 'media'));
  const cataas = new FakeCataas();
  let clock = 1_800_000_000_000;
  const bundle = createApp({
    store,
    media,
    cataas,
    now: () => clock,
    ttlMs: 60_000,
    rateLimits: {
      preview: { limit: 500, windowMs: 60_000 },
      create: { limit: 500, windowMs: 60_000 },
      submit: { limit: 500, windowMs: 60_000 },
    },
    ...overrides,
  });
  const cleanup = () => {
    bundle.closeStreams();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  };
  cleanups.push(cleanup);
  return {
    ...bundle,
    api: request(bundle.app),
    store,
    media,
    cataas,
    advance: (ms: number) => {
      clock += ms;
    },
    cleanup,
  };
}

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const TOKEN_A = 'client-token-aaaa';
const TOKEN_B = 'client-token-bbbb';

async function makeBoard(ctx: ReturnType<typeof setup>, prompt = 'How are you arriving today?') {
  const response = await ctx.api.post('/api/boards').send({ prompt, template: 'checkin' });
  expect(response.status).toBe(201);
  return response.body as { code: string; hostKey: string };
}

async function preview(
  ctx: ReturnType<typeof setup>,
  moodId: string,
  caption: string,
): Promise<{ previewToken: string; imageUrl: string; fallback: boolean; caption: string }> {
  const response = await ctx.api.post('/api/previews').send({ moodId, caption });
  expect(response.status).toBe(200);
  return response.body;
}

describe('health and base behaviour', () => {
  it('serves a health check and JSON 404s for unknown API routes', async () => {
    const ctx = setup();
    const health = await ctx.api.get('/healthz');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    const missing = await ctx.api.get('/api/nope');
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBeTruthy();
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const ctx = setup();
    const response = await ctx.api
      .post('/api/boards')
      .set('Content-Type', 'application/json')
      .send('{"prompt": ');
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/valid JSON/i);
  });
});

describe('boards', () => {
  it('creates a board with a 5-character code, a host key and an empty mood summary', async () => {
    const ctx = setup();
    const response = await ctx.api
      .post('/api/boards')
      .send({ prompt: '  How are you arriving today?  ', template: 'checkin' });

    expect(response.status).toBe(201);
    expect(response.body.code).toMatch(/^[A-Z2-9]{5}$/);
    expect(response.body.hostKey.length).toBeGreaterThanOrEqual(32);
    expect(response.body.board).toMatchObject({
      prompt: 'How are you arriving today?',
      template: 'checkin',
      round: 1,
      status: 'open',
      participantCount: 0,
      participants: [],
    });
    expect(response.body.board.moods).toHaveLength(8);
    expect(response.body.board.moods.every((m: { count: number }) => m.count === 0)).toBe(true);
  });

  it('validates prompts and templates', async () => {
    const ctx = setup();
    const shortPrompt = await ctx.api.post('/api/boards').send({ prompt: 'hi', template: 'checkin' });
    expect(shortPrompt.status).toBe(400);
    expect(shortPrompt.body.details.prompt).toBeTruthy();

    const badTemplate = await ctx.api
      .post('/api/boards')
      .send({ prompt: 'A valid prompt', template: 'not-a-template' });
    expect(badTemplate.status).toBe(400);
    expect(badTemplate.body.details.template).toBeTruthy();
  });

  it('finds boards case-insensitively and 404s for unknown codes', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);

    const found = await ctx.api.get(`/api/boards/${code.toLowerCase()}`);
    expect(found.status).toBe(200);
    expect(found.body.code).toBe(code);

    const unknown = await ctx.api.get('/api/boards/ZZZZZ');
    expect(unknown.status).toBe(404);
  });

  it('expires boards after the TTL', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);
    expect(ctx.store.hasBoard(code)).toBe(true);

    ctx.advance(60_001);

    const gone = await ctx.api.get(`/api/boards/${code}`);
    expect(gone.status).toBe(404);
    expect(ctx.store.hasBoard(code)).toBe(false);

    const host = await ctx.api.get(`/api/boards/${code}/host`).set('x-host-key', hostKey);
    expect(host.status).toBe(404);
  });

  it('generates distinct codes across boards', async () => {
    const ctx = setup();
    const codes = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      codes.add((await makeBoard(ctx)).code);
    }
    expect(codes.size).toBe(12);
  });
});

describe('previews', () => {
  it('returns a cached cat image and normalises the caption', async () => {
    const ctx = setup();
    const body = await preview(ctx, 'happy', '  Hello   there  ');

    expect(body.caption).toBe('Hello there');
    expect(body.fallback).toBe(false);
    expect(body.imageUrl).toMatch(/^\/media\/[a-f0-9]{24}\.png$/);
    expect(ctx.cataas.calls).toEqual([{ moodId: 'happy', caption: 'Hello there' }]);

    const image = await ctx.api.get(body.imageUrl);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/png');
    expect(image.headers['cache-control']).toContain('immutable');
  });

  it('serves an SVG placeholder when Cataas is unavailable', async () => {
    const ctx = setup();
    ctx.cataas.unavailable = true;

    const body = await preview(ctx, 'grumpy', 'not today');
    expect(body.fallback).toBe(true);
    expect(body.imageUrl).toMatch(/^\/media\/[a-f0-9]{24}\.svg$/);

    const image = await ctx.api.get(body.imageUrl);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/svg+xml');
    const svg = (image.body as Buffer).toString('utf8');
    expect(svg).toContain('GRUMPY');
    expect(svg).toContain('not today');
  });

  it('rejects unknown moods and over-long captions', async () => {
    const ctx = setup();
    const badMood = await ctx.api.post('/api/previews').send({ moodId: 'nsfw', caption: 'hi' });
    expect(badMood.status).toBe(400);
    expect(badMood.body.details.moodId).toBeTruthy();

    const longCaption = await ctx.api
      .post('/api/previews')
      .send({ moodId: 'happy', caption: 'x'.repeat(61) });
    expect(longCaption.status).toBe(400);
    expect(longCaption.body.details.caption).toBeTruthy();
    expect(ctx.cataas.calls).toHaveLength(0);
  });

  it('rate limits previews per client and recovers after the window', async () => {
    const ctx = setup({ rateLimits: { preview: { limit: 1, windowMs: 1000 } } });

    expect((await ctx.api.post('/api/previews').send({ moodId: 'happy', caption: '' })).status).toBe(200);
    const blocked = await ctx.api.post('/api/previews').send({ moodId: 'happy', caption: '' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBe('1');

    ctx.advance(1001);
    expect((await ctx.api.post('/api/previews').send({ moodId: 'happy', caption: '' })).status).toBe(200);
  });
});

describe('participants and live board state', () => {
  it('submits a check-in, reuses the previewed cat, and keeps the client token private', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);
    const cat = await preview(ctx, 'sleepy', 'need coffee');

    const submitted = await ctx.api.post(`/api/boards/${code}/participants`).send({
      token: TOKEN_A,
      name: 'Farah',
      moodId: 'sleepy',
      caption: 'need coffee',
      previewToken: cat.previewToken,
    });

    expect(submitted.status).toBe(201);
    expect(submitted.body.participant).toMatchObject({
      name: 'Farah',
      moodId: 'sleepy',
      caption: 'need coffee',
      imageUrl: cat.imageUrl,
    });
    expect(submitted.body.participant.id).toMatch(/^[a-f0-9]{12}$/);
    expect(submitted.body.participant.id).not.toBe(TOKEN_A);
    expect(submitted.body.board.participantCount).toBe(1);
    expect(ctx.cataas.calls).toHaveLength(1); // preview reused, no second Cataas call

    const publicBoard = await ctx.api.get(`/api/boards/${code}`);
    expect(JSON.stringify(publicBoard.body)).not.toContain(TOKEN_A);
    expect(publicBoard.body.participants).toHaveLength(1);
    expect(publicBoard.body.moods.find((m: { id: string }) => m.id === 'sleepy').count).toBe(1);
  });

  it('edits an existing check-in when the same client token submits again in the same round', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);

    const first = await ctx.api.post(`/api/boards/${code}/participants`).send({
      token: TOKEN_A,
      name: 'Farah',
      moodId: 'sleepy',
      caption: 'need coffee',
    });
    const publicId = first.body.participant.id;
    const versionAfterFirst = first.body.board.version;

    const updated = await ctx.api.post(`/api/boards/${code}/participants`).send({
      token: TOKEN_A,
      name: 'Farah Z.',
      moodId: 'happy',
      caption: 'coffee acquired',
      previewToken: 'stale-preview-token',
    });

    expect(updated.status).toBe(201);
    expect(updated.body.participant.id).toBe(publicId);
    expect(updated.body.participant.name).toBe('Farah Z.');
    expect(updated.body.participant.moodId).toBe('happy');
    expect(updated.body.board.participantCount).toBe(1);
    expect(updated.body.board.version).toBeGreaterThan(versionAfterFirst);
    expect(updated.body.board.moods.find((m: { id: string }) => m.id === 'sleepy').count).toBe(0);
    expect(updated.body.board.moods.find((m: { id: string }) => m.id === 'happy').count).toBe(1);
    // Stale preview token did not match caption, so a fresh cat was resolved.
    expect(ctx.cataas.calls).toHaveLength(2);
  });

  it('re-resolves the cat when the preview token was minted for a different caption', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);
    const cat = await preview(ctx, 'happy', 'first caption');

    const submitted = await ctx.api.post(`/api/boards/${code}/participants`).send({
      token: TOKEN_A,
      name: 'Aiman',
      moodId: 'happy',
      caption: 'second caption',
      previewToken: cat.previewToken,
    });

    expect(submitted.status).toBe(201);
    expect(ctx.cataas.calls).toHaveLength(2);
    expect(submitted.body.participant.imageUrl).not.toBe(cat.imageUrl);
  });

  it('counts multiple participants and moods', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);

    for (const [token, name, moodId] of [
      [TOKEN_A, 'Farah', 'sleepy'],
      [TOKEN_B, 'Aiman', 'excited'],
      ['client-token-cccc', 'Mei', 'sleepy'],
    ] as const) {
      const res = await ctx.api
        .post(`/api/boards/${code}/participants`)
        .send({ token, name, moodId, caption: '' });
      expect(res.status).toBe(201);
    }

    const board = await ctx.api.get(`/api/boards/${code}`);
    expect(board.body.participantCount).toBe(3);
    expect(board.body.participants.map((p: { name: string }) => p.name)).toEqual([
      'Farah',
      'Aiman',
      'Mei',
    ]);
    expect(board.body.moods.find((m: { id: string }) => m.id === 'sleepy').count).toBe(2);
    expect(board.body.moods.find((m: { id: string }) => m.id === 'excited').count).toBe(1);
  });

  it('validates participant input', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);

    const noName = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: '   ', moodId: 'happy', caption: '' });
    expect(noName.status).toBe(400);
    expect(noName.body.details.name).toBeTruthy();

    const badMood = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'sad', caption: '' });
    expect(badMood.status).toBe(400);

    const badToken = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: 'x', name: 'Farah', moodId: 'happy', caption: '' });
    expect(badToken.status).toBe(400);

    const unknownBoard = await ctx.api
      .post('/api/boards/ZZZZZ/participants')
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'happy', caption: '' });
    expect(unknownBoard.status).toBe(404);
  });

  it('still accepts a check-in with a placeholder cat when Cataas is down', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);
    ctx.cataas.unavailable = true;

    const res = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Hafiz', moodId: 'chill', caption: 'all good' });

    expect(res.status).toBe(201);
    expect(res.body.participant.imageUrl).toMatch(/\.svg$/);
  });
});

describe('host controls', () => {
  it('requires the host key for host reads and actions', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);

    expect((await ctx.api.get(`/api/boards/${code}/host`)).status).toBe(401);
    expect((await ctx.api.get(`/api/boards/${code}/host`).set('x-host-key', 'wrong')).status).toBe(401);
    expect((await ctx.api.post(`/api/boards/${code}/round`).send({ prompt: 'New prompt' })).status).toBe(401);
    expect((await ctx.api.post(`/api/boards/${code}/status`).send({ status: 'closed' })).status).toBe(401);

    const ok = await ctx.api.get(`/api/boards/${code}/host`).set('x-host-key', hostKey);
    expect(ok.status).toBe(200);
    expect(ok.body.code).toBe(code);
  });

  it('closes and reopens a board, blocking submissions while closed', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);

    const closed = await ctx.api
      .post(`/api/boards/${code}/status`)
      .set('x-host-key', hostKey)
      .send({ status: 'closed' });
    expect(closed.status).toBe(200);
    expect(closed.body.status).toBe('closed');

    const rejected = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'happy', caption: '' });
    expect(rejected.status).toBe(409);
    expect(rejected.body.error).toMatch(/closed/i);

    const reopened = await ctx.api
      .post(`/api/boards/${code}/status`)
      .set('x-host-key', hostKey)
      .send({ status: 'open' });
    expect(reopened.body.status).toBe('open');

    const accepted = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'happy', caption: '' });
    expect(accepted.status).toBe(201);
  });

  it('starts a new round with a fresh wall while archiving earlier check-ins', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);

    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'sleepy', caption: 'round one' });

    const badPrompt = await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: '' });
    expect(badPrompt.status).toBe(400);

    const next = await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'How was today’s session?' });

    expect(next.status).toBe(200);
    expect(next.body.round).toBe(2);
    expect(next.body.prompt).toBe('How was today’s session?');
    expect(next.body.status).toBe('open');
    expect(next.body.participantCount).toBe(0);
    expect(next.body.participants).toEqual([]);

    // The same client can check in again in the new round without overwriting round 1.
    const second = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'happy', caption: 'round two' });
    expect(second.status).toBe(201);
    expect(second.body.board.round).toBe(2);
    expect(second.body.board.participantCount).toBe(1);
    expect(second.body.participant.caption).toBe('round two');
  });

  it('handles a closed board on a new round by reopening it', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);
    await ctx.api
      .post(`/api/boards/${code}/status`)
      .set('x-host-key', hostKey)
      .send({ status: 'closed' });

    const next = await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'Fresh prompt' });
    expect(next.body.status).toBe('open');
    expect(next.body.round).toBe(2);
  });
});

describe('before / after comparison', () => {
  it('returns the browser’s previous check-in on a later-round submit', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);
    const first = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' });
    expect(first.status).toBe(201);
    expect(first.body.previous).toBeNull();

    await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'How are you leaving today?' });

    const second = await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'happy', caption: 'fully charged' });

    expect(second.status).toBe(201);
    expect(second.body.previous).toMatchObject({
      name: 'Farah',
      moodId: 'sleepy',
      caption: 'running on 20% battery',
      imageUrl: first.body.participant.imageUrl,
    });
    expect(JSON.stringify(second.body)).not.toContain(TOKEN_A);
  });

  it('pairs the same person across rounds by browser token and keeps the token private', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' });
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_B, name: 'Aiman', moodId: 'excited', caption: 'let’s gooo' });
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: 'client-token-cccc', name: 'Mei', moodId: 'curious', caption: 'here to learn' });

    const next = await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'How are you leaving today?' });
    expect(next.status).toBe(200);

    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah Z.', moodId: 'happy', caption: 'fully charged' });
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_B, name: 'Aiman', moodId: 'excited', caption: 'still buzzing' });
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: 'client-token-dddd', name: 'Hafiz', moodId: 'chill', caption: 'late joiner' });

    const response = await ctx.api.get(`/api/boards/${code}/compare`);
    expect(response.status).toBe(200);
    expect(response.body.before).toMatchObject({
      round: 1,
      prompt: 'How are you arriving today?',
      count: 3,
    });
    expect(response.body.after).toMatchObject({
      round: 2,
      prompt: 'How are you leaving today?',
      count: 3,
    });
    expect(response.body.summary).toEqual({
      matched: 2,
      shifted: 1,
      stayed: 1,
      onlyBefore: 1,
      onlyAfter: 1,
    });

    const [farah, aiman, mei, hafiz] = response.body.entries;
    expect(farah).toMatchObject({
      name: 'Farah Z.',
      nameChanged: true,
      before: { name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' },
      after: { name: 'Farah Z.', moodId: 'happy', caption: 'fully charged' },
    });
    expect(farah.before.id).not.toBe(farah.after.id);
    expect(aiman).toMatchObject({
      name: 'Aiman',
      nameChanged: false,
      before: { moodId: 'excited' },
      after: { moodId: 'excited' },
    });
    expect(mei).toMatchObject({ name: 'Mei', before: { moodId: 'curious' }, after: null });
    expect(hafiz).toMatchObject({ name: 'Hafiz', before: null, after: { moodId: 'chill' } });

    expect(
      response.body.pulse.find((entry: { id: string }) => entry.id === 'happy'),
    ).toEqual({ id: 'happy', before: 0, after: 1 });
    expect(
      response.body.pulse.find((entry: { id: string }) => entry.id === 'sleepy'),
    ).toEqual({ id: 'sleepy', before: 1, after: 0 });

    const raw = JSON.stringify(response.body);
    expect(raw).not.toContain(TOKEN_A);
    expect(raw).not.toContain(TOKEN_B);
    expect(raw).not.toContain('client-token');

    // The public wall itself still shows only the current round; only the
    // read-only comparison joins the two rounds.
    const publicBoard = await ctx.api.get(`/api/boards/${code}`);
    expect(publicBoard.body.round).toBe(2);
    expect(publicBoard.body.participants.map((p: { name: string }) => p.name)).toEqual([
      'Farah Z.',
      'Aiman',
      'Hafiz',
    ]);
  });

  it('is readable without a host key, and validates rounds', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx);

    const tooEarly = await ctx.api.get(`/api/boards/${code}/compare`);
    expect(tooEarly.status).toBe(400);
    expect(tooEarly.body.error).toMatch(/after check-in/i);
    expect((await ctx.api.get('/api/boards/ZZZZZ/compare')).status).toBe(404);

    await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'How are you leaving today?' });

    const reversed = await ctx.api.get(`/api/boards/${code}/compare?before=2&after=1`);
    expect(reversed.status).toBe(400);
    const future = await ctx.api.get(`/api/boards/${code}/compare?after=9`);
    expect(future.status).toBe(400);
    const nonsense = await ctx.api.get(`/api/boards/${code}/compare?before=abc`);
    expect(nonsense.status).toBe(400);

    const empty = await ctx.api.get(`/api/boards/${code}/compare`);
    expect(empty.status).toBe(200);
    expect(empty.body.summary).toEqual({
      matched: 0,
      shifted: 0,
      stayed: 0,
      onlyBefore: 0,
      onlyAfter: 0,
    });
    expect(empty.body.entries).toEqual([]);
  });

  it('keeps a prompt per round and can compare any two earlier rounds', async () => {
    const ctx = setup();
    const { code, hostKey } = await makeBoard(ctx, 'Opening question');
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'sleepy', caption: '' });
    await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'After question' });
    await ctx.api
      .post(`/api/boards/${code}/participants`)
      .send({ token: TOKEN_A, name: 'Farah', moodId: 'chill', caption: '' });
    await ctx.api
      .post(`/api/boards/${code}/round`)
      .set('x-host-key', hostKey)
      .send({ prompt: 'Third question' });

    const firstTwo = await ctx.api.get(`/api/boards/${code}/compare?before=1&after=2`);
    expect(firstTwo.status).toBe(200);
    expect(firstTwo.body.before).toMatchObject({
      round: 1,
      prompt: 'Opening question',
      count: 1,
    });
    expect(firstTwo.body.after).toMatchObject({
      round: 2,
      prompt: 'After question',
      count: 1,
    });
    expect(firstTwo.body.summary).toMatchObject({ matched: 1, shifted: 1, stayed: 0 });

    const latest = await ctx.api.get(`/api/boards/${code}/compare`);
    expect(latest.status).toBe(200);
    expect(latest.body.before.prompt).toBe('Opening question');
    expect(latest.body.after).toMatchObject({ round: 3, prompt: 'Third question', count: 0 });
    expect(latest.body.summary).toMatchObject({ matched: 0, onlyBefore: 1 });
  });
});

describe('server-sent events', () => {
  it('announces new check-ins to listeners in real time', async () => {
    const ctx = setup();
    const { code } = await makeBoard(ctx);
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const listening = ctx.app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    const port = (server.address() as AddressInfo).port;
    const controller = new AbortController();

    const readUntil = async (
      reader: ReadableStreamDefaultReader<Uint8Array>,
      needle: string,
    ): Promise<string> => {
      const decoder = new TextDecoder();
      let buffer = '';
      const deadline = Date.now() + 4000;
      while (!buffer.includes(needle)) {
        if (Date.now() > deadline) throw new Error(`Timed out waiting for ${needle}; got: ${buffer}`);
        const chunk = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('read timeout')), 2000),
          ),
        ]);
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
      }
      return buffer;
    };

    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/boards/${code}/events`, {
        signal: controller.signal,
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/event-stream');
      const reader = response.body?.getReader();
      expect(reader).toBeTruthy();
      if (!reader) return;

      const hello = await readUntil(reader, 'event: hello');
      expect(hello).toContain('event: hello');

      await fetch(`http://127.0.0.1:${port}/api/boards/${code}/participants`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: TOKEN_A, name: 'Farah', moodId: 'happy', caption: '' }),
      });

      const update = await readUntil(reader, 'event: board-updated');
      expect(update).toContain('event: board-updated');
      expect(update).toMatch(/"version":\d+/);
    } finally {
      controller.abort();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
