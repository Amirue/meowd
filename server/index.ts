import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { CataasClient } from './cataas.ts';
import { DEMO_CODE } from './codes.ts';
import { Store } from './db.ts';
import { seedDemoBoard } from './demo.ts';
import { MediaStore } from './media.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
const clientDir = path.join(root, 'dist', 'client');
const ttlMs = (Number(process.env.BOARD_TTL_HOURS) || 24) * 60 * 60 * 1000;

function optionalNumber(name: string): number | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

mkdirSync(dataDir, { recursive: true });

const store = new Store(path.join(dataDir, 'meowd.db'));
const media = new MediaStore(path.join(dataDir, 'media'));
const cataas = new CataasClient({
  baseUrl: process.env.CATAAS_BASE_URL || 'https://cataas.com',
  jsonTimeoutMs: optionalNumber('CATAAS_JSON_TIMEOUT_MS'),
  imageTimeoutMs: optionalNumber('CATAAS_IMAGE_TIMEOUT_MS'),
});

const { app, broadcast, closeStreams } = createApp({
  store,
  media,
  cataas,
  ttlMs,
  clientDir,
  log: (message, meta) => {
    console.log(JSON.stringify({ time: new Date().toISOString(), message, ...meta }));
  },
});

store.purgeExpired(Date.now());
const purgeTimer = setInterval(() => {
  const removed = store.purgeExpired(Date.now());
  if (removed > 0) console.log(JSON.stringify({ message: 'purged expired boards', removed }));
}, 60 * 60 * 1000);
purgeTimer.unref();

const server = app.listen(port, host, () => {
  console.log(`Meowd is purring at http://localhost:${port}`);
});

// Warm up the demo wall without blocking startup.
void seedDemoBoard({
  store,
  media,
  cataas,
  onChange: (version) => broadcast(DEMO_CODE, version),
})
  .then((board) => {
    if (board) {
      console.log(
        JSON.stringify({ message: 'demo board ready', participants: board.participantCount }),
      );
    }
  })
  .catch((error: unknown) => {
    console.log(
      JSON.stringify({
        message: 'demo seeding failed',
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  });

function shutdown(signal: string): void {
  console.log(JSON.stringify({ message: 'shutting down', signal }));
  closeStreams();
  server.close(() => {
    store.close();
    process.exit(0);
  });
  // Do not hang forever on keep-alive connections.
  setTimeout(() => process.exit(0), 4000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
