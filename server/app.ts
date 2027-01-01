import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { generateBoardCode, generateHostKey, generatePublicId, normalizeCode } from './codes.ts';
import type { CataasLike, ResolvedCat } from './cataas.ts';
import type { Store } from './db.ts';
import { fallbackSvg, MediaStore } from './media.ts';
import { SlidingWindowLimiter } from './rateLimit.ts';
import type { RateLimitRule } from './rateLimit.ts';
import {
  boardStatusSchema,
  createBoardSchema,
  newRoundSchema,
  previewSchema,
  submitParticipantSchema,
} from '../shared/schemas.ts';
import type {
  CreateBoardResponse,
  PreviewResponse,
  PublicBoard,
  SubmitResponse,
} from '../shared/types.ts';

export interface AppOptions {
  store: Store;
  media: MediaStore;
  cataas: CataasLike;
  now?: () => number;
  ttlMs?: number;
  clientDir?: string;
  rateLimits?: {
    preview?: RateLimitRule;
    create?: RateLimitRule;
    submit?: RateLimitRule;
  };
  log?: (message: string, meta?: Record<string, unknown>) => void;
}

export interface AppBundle {
  app: express.Express;
  /** Push a "board-updated" SSE event to every listener on a board. */
  broadcast: (code: string, version: number) => void;
  closeStreams: () => void;
}

interface PreviewRecord {
  catId: string;
  imageUrl: string;
  sourceUrl: string;
  moodId: string;
  caption: string;
  fallback: boolean;
  createdAt: number;
}

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PREVIEWS = 500;
const HOST_KEY_HEADER = 'x-host-key';

/**
 * Generous enough for a room of ~50 participants sharing one venue Wi-Fi IP
 * (each check-in can involve a mood preview + a shuffle or two), tight enough
 * to stop a script from hammering Cataas through our preview endpoint.
 */
const DEFAULT_LIMITS = {
  preview: { limit: 150, windowMs: 10 * 60 * 1000 },
  create: { limit: 30, windowMs: 60 * 60 * 1000 },
  submit: { limit: 200, windowMs: 10 * 60 * 1000 },
} satisfies Record<string, RateLimitRule>;

function parseBody<T>(schema: ZodType<T>, body: unknown, res: Response): T | null {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;

  const details: Record<string, string[]> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.map(String).join('.') || 'body';
    (details[key] ??= []).push(issue.message);
  }
  res.status(400).json({ error: 'Please check the highlighted fields.', details });
  return null;
}

export function createApp(options: AppOptions): AppBundle {
  const { store, media, cataas } = options;
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const log = options.log ?? (() => {});
  const rules = {
    preview: options.rateLimits?.preview ?? DEFAULT_LIMITS.preview,
    create: options.rateLimits?.create ?? DEFAULT_LIMITS.create,
    submit: options.rateLimits?.submit ?? DEFAULT_LIMITS.submit,
  };
  const limiters = {
    preview: new SlidingWindowLimiter(rules.preview, now),
    create: new SlidingWindowLimiter(rules.create, now),
    submit: new SlidingWindowLimiter(rules.submit, now),
  };

  /** token -> rendered cat. In-memory: previews are short-lived and disposable. */
  const previews = new Map<string, PreviewRecord>();

  /** code -> open SSE responses */
  const streams = new Map<string, Set<Response>>();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const broadcast = (code: string, version: number): void => {
    const listeners = streams.get(code);
    if (!listeners || listeners.size === 0) return;
    const frame = `event: board-updated\ndata: ${JSON.stringify({ version })}\n\n`;
    for (const listener of listeners) {
      try {
        listener.write(frame);
      } catch {
        listeners.delete(listener);
      }
    }
  };

  const heartbeat = setInterval(() => {
    for (const listeners of streams.values()) {
      for (const listener of listeners) {
        try {
          listener.write(': ping\n\n');
        } catch {
          listeners.delete(listener);
        }
      }
    }
  }, 20_000);
  heartbeat.unref?.();

  const closeStreams = (): void => {
    clearInterval(heartbeat);
    for (const listeners of streams.values()) {
      for (const listener of listeners) {
        try {
          listener.end();
        } catch {
          // already closed
        }
      }
    }
    streams.clear();
  };

  function enforceLimit(kind: keyof typeof limiters, req: Request, res: Response): boolean {
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const result = limiters[kind].check(`${kind}:${ip}`);
    if (result.allowed) return true;
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(429).json({
      error:
        kind === 'preview'
          ? 'Whoa, that is a lot of cats! Take a short breather and try again in a minute.'
          : 'Too many requests right now. Please try again shortly.',
    });
    return false;
  }

  function allocateBoardCode(): string {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const code = generateBoardCode();
      if (!store.hasBoard(code)) return code;
    }
    throw new Error('Could not allocate a free board code');
  }

  function requireOpenBoard(codeParam: unknown, res: Response): PublicBoard | null {
    const code = normalizeCode(codeParam);
    const board = code ? store.getBoard(code, now()) : undefined;
    if (!board || !code) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return null;
    }
    return board;
  }

  function requireHost(req: Request, res: Response): string | null {
    const code = normalizeCode(req.params.code);
    const board = code ? store.getBoard(code, now()) : undefined;
    if (!board || !code) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return null;
    }
    const key = req.header(HOST_KEY_HEADER);
    if (!key || !store.verifyHost(code, key, now())) {
      res.status(401).json({ error: 'Host key missing or invalid. Open the host link you got when creating the board.' });
      return null;
    }
    return code;
  }

  function prunePreviews(): void {
    while (previews.size > MAX_PREVIEWS) {
      const oldestKey = previews.keys().next().value;
      if (oldestKey === undefined) break;
      previews.delete(oldestKey);
    }
  }

  /**
   * Resolve a mood + caption into a ready-to-serve cat card. Never throws for
   * Cataas problems — falls back to an SVG illustration so a submission always
   * succeeds.
   */
  async function createCatCard(
    moodId: string,
    caption: string,
  ): Promise<{ previewToken: string; record: PreviewRecord; response: PreviewResponse }> {
    let resolved: ResolvedCat | null;
    try {
      resolved = await cataas.resolveMoodCat(moodId, caption);
    } catch (error) {
      log('cataas.resolve failed', { error: error instanceof Error ? error.message : String(error) });
      resolved = null;
    }

    let record: PreviewRecord;
    if (resolved) {
      const imageUrl = media.saveImage(
        `${resolved.catId}|${resolved.sourceUrl}`,
        resolved.bytes,
        resolved.contentType,
      );
      record = {
        catId: resolved.catId,
        imageUrl,
        sourceUrl: resolved.sourceUrl,
        moodId,
        caption,
        fallback: false,
        createdAt: now(),
      };
    } else {
      const imageUrl = media.saveSvg(`fallback|${moodId}|${caption}`, fallbackSvg(moodId, caption));
      record = {
        catId: 'placeholder',
        imageUrl,
        sourceUrl: '',
        moodId,
        caption,
        fallback: true,
        createdAt: now(),
      };
      log('cataas unavailable — served placeholder', { moodId });
    }

    const previewToken = randomBytes(18).toString('base64url');
    previews.set(previewToken, record);
    prunePreviews();

    return {
      previewToken,
      record,
      response: {
        previewToken,
        moodId,
        caption,
        catId: record.catId,
        imageUrl: record.imageUrl,
        fallback: record.fallback,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Health
  // ---------------------------------------------------------------------------
  const healthHandler = (_req: Request, res: Response): void => {
    res.json({
      ok: true,
      service: 'meowd',
      uptimeSeconds: Math.round(process.uptime()),
      boards: store.countBoards(),
    });
  };
  app.get('/healthz', healthHandler);
  app.get('/api/health', healthHandler);

  // ---------------------------------------------------------------------------
  // Boards
  // ---------------------------------------------------------------------------
  app.post('/api/boards', (req: Request, res: Response) => {
    if (!enforceLimit('create', req, res)) return;
    const input = parseBody(createBoardSchema, req.body, res);
    if (!input) return;

    const code = allocateBoardCode();
    const hostKey = generateHostKey();
    store.createBoard({
      code,
      hostKey,
      prompt: input.prompt,
      template: input.template,
      now: now(),
      ttlMs,
    });
    const board = store.getBoard(code, now());
    if (!board) {
      res.status(500).json({ error: 'Could not create the board. Please try again.' });
      return;
    }
    log('board created', { code });
    const body: CreateBoardResponse = { code, hostKey, board };
    res.status(201).json(body);
  });

  app.get('/api/boards/:code', (req: Request, res: Response) => {
    const board = requireOpenBoard(req.params.code, res);
    if (!board) return;
    res.json(board);
  });

  /** Host-only: returns the board only if the key is valid (used to unlock host controls). */
  app.get('/api/boards/:code/host', (req: Request, res: Response) => {
    const code = requireHost(req, res);
    if (!code) return;
    const board = store.getBoard(code, now());
    if (!board) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }
    res.json(board);
  });

  app.post('/api/boards/:code/round', (req: Request, res: Response) => {
    const code = requireHost(req, res);
    if (!code) return;
    const input = parseBody(newRoundSchema, req.body, res);
    if (!input) return;

    const board = store.nextRound(code, input.prompt, now());
    if (!board) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }
    broadcast(code, board.version);
    log('new round', { code, round: board.round });
    res.json(board);
  });

  app.post('/api/boards/:code/status', (req: Request, res: Response) => {
    const code = requireHost(req, res);
    if (!code) return;
    const input = parseBody(boardStatusSchema, req.body, res);
    if (!input) return;

    const board = store.setStatus(code, input.status, now());
    if (!board) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }
    broadcast(code, board.version);
    log('board status', { code, status: input.status });
    res.json(board);
  });

  /**
   * Read-only before/after comparison, available to anyone with the board link
   * (the same audience as the public wall). Defaults to round 1 against the
   * current round; `?before=&after=` picks other rounds. Never returns tokens.
   */
  app.get('/api/boards/:code/compare', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const board = code ? store.getBoard(code, now()) : undefined;
    if (!board || !code) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }

    const parseRound = (raw: unknown): number | null | undefined => {
      if (raw === undefined) return undefined;
      if (typeof raw !== 'string' || !/^[1-9]\d{0,3}$/.test(raw)) return null;
      return Number(raw);
    };
    const beforeParam = parseRound(req.query.before);
    const afterParam = parseRound(req.query.after);
    if (beforeParam === null || afterParam === null) {
      res.status(400).json({ error: 'Round numbers must be positive whole numbers.' });
      return;
    }

    const beforeRound = beforeParam ?? 1;
    const afterRound = afterParam ?? board.round;
    if (afterRound > board.round) {
      res.status(400).json({ error: 'That round has not started yet.' });
      return;
    }
    if (beforeRound >= afterRound) {
      res.status(400).json({
        error:
          board.round < 2
            ? 'There is only one round so far. Start the after check-in first.'
            : 'Pick two different rounds, with the before round first.',
      });
      return;
    }

    const comparison = store.getComparison(code, beforeRound, afterRound, now());
    if (!comparison) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }
    res.json(comparison);
  });

  app.get('/api/boards/:code/events', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const board = code ? store.getBoard(code, now()) : undefined;
    if (!board || !code) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write('retry: 3000\n\n');
    res.write(`event: hello\ndata: ${JSON.stringify({ version: board.version })}\n\n`);

    let listeners = streams.get(code);
    if (!listeners) {
      listeners = new Set<Response>();
      streams.set(code, listeners);
    }
    listeners.add(res);

    req.on('close', () => {
      listeners?.delete(res);
      if (listeners && listeners.size === 0) streams.delete(code);
    });
  });

  // ---------------------------------------------------------------------------
  // Cats (preview + submit)
  // ---------------------------------------------------------------------------
  app.post('/api/previews', async (req: Request, res: Response) => {
    if (!enforceLimit('preview', req, res)) return;
    const input = parseBody(previewSchema, req.body, res);
    if (!input) return;

    const { response } = await createCatCard(input.moodId, input.caption);
    res.json(response);
  });

  app.post('/api/boards/:code/participants', async (req: Request, res: Response) => {
    if (!enforceLimit('submit', req, res)) return;
    const board = requireOpenBoard(req.params.code, res);
    if (!board) return;

    const input = parseBody(submitParticipantSchema, req.body, res);
    if (!input) return;

    if (board.status !== 'open') {
      res.status(409).json({ error: 'This board is closed. Ask the host to reopen it or start a new prompt.' });
      return;
    }

    let record: PreviewRecord | undefined;
    if (input.previewToken) {
      const cached = previews.get(input.previewToken);
      if (cached && cached.moodId === input.moodId && cached.caption === input.caption) {
        record = cached;
      }
    }
    if (!record) {
      record = (await createCatCard(input.moodId, input.caption)).record;
    }

    const participant = store.upsertParticipant({
      boardId: board.code,
      clientToken: input.token,
      round: board.round,
      publicId: generatePublicId(),
      name: input.name,
      moodId: input.moodId,
      caption: input.caption,
      catId: record.catId,
      imageUrl: record.imageUrl,
      sourceUrl: record.sourceUrl,
      now: now(),
    });

    const updated = store.getBoard(board.code, now());
    if (!updated) {
      res.status(404).json({ error: 'We could not find that board. It may have expired.' });
      return;
    }
    broadcast(board.code, updated.version);
    log('check-in saved', { code: board.code, round: board.round, moodId: input.moodId });
    const previous = store.getPreviousParticipant(board.code, input.token, board.round);
    const body: SubmitResponse = { participant, board: updated, previous };
    res.status(201).json(body);
  });

  // ---------------------------------------------------------------------------
  // Media cache
  // ---------------------------------------------------------------------------
  app.get('/media/:file', (req: Request, res: Response) => {
    const fileParam = Array.isArray(req.params.file) ? req.params.file[0] : req.params.file;
    const file = media.read(fileParam ?? '');
    if (!file) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(file.bytes);
  });

  // ---------------------------------------------------------------------------
  // Unknown API routes → JSON 404 (before the SPA fallback)
  // ---------------------------------------------------------------------------
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // ---------------------------------------------------------------------------
  // Static client + SPA fallback (production build)
  // ---------------------------------------------------------------------------
  const clientDir = options.clientDir;
  const indexHtml = clientDir ? path.join(clientDir, 'index.html') : undefined;
  if (clientDir && indexHtml && existsSync(indexHtml)) {
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && req.accepts('html')) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // ---------------------------------------------------------------------------
  // Error handler
  // ---------------------------------------------------------------------------
  app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('request entity too large')) {
      res.status(413).json({ error: 'Request body is too large.' });
      return;
    }
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: 'Request body must be valid JSON.' });
      return;
    }
    log('unhandled error', { path: req.path, error: message });
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });

  return { app, broadcast, closeStreams };
}
