import { timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { MOODS } from '../shared/moods.ts';
import type { BoardStatus, PublicBoard, PublicParticipant } from '../shared/types.ts';

export interface BoardRow {
  code: string;
  host_key: string;
  prompt: string;
  template: string;
  round: number;
  status: string;
  version: number;
  created_at: number;
  expires_at: number;
}

interface ParticipantRow {
  board_id: string;
  client_token: string;
  round: number;
  public_id: string;
  name: string;
  mood_id: string;
  caption: string;
  cat_id: string;
  image_url: string;
  source_url: string;
  created_at: number;
  updated_at: number;
}

export interface CreateBoardRecord {
  code: string;
  hostKey: string;
  prompt: string;
  template: string;
  now: number;
  ttlMs: number;
}

export interface UpsertParticipantRecord {
  boardId: string;
  /** Secret, client-held token. Never returned on public board endpoints. */
  clientToken: string;
  round: number;
  publicId: string;
  name: string;
  moodId: string;
  caption: string;
  catId: string;
  imageUrl: string;
  sourceUrl: string;
  now: number;
}

function toPublicParticipant(row: ParticipantRow): PublicParticipant {
  return {
    id: row.public_id,
    name: row.name,
    moodId: row.mood_id,
    caption: row.caption,
    imageUrl: row.image_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * SQLite persistence via Node's built-in `node:sqlite` — no native build step,
 * one file, synchronous queries (fine at workshop scale).
 */
export class Store {
  private readonly db: DatabaseSync;

  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
    if (filename !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS boards (
        code TEXT PRIMARY KEY,
        host_key TEXT NOT NULL,
        prompt TEXT NOT NULL,
        template TEXT NOT NULL,
        round INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'open',
        version INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS participants (
        board_id TEXT NOT NULL REFERENCES boards(code) ON DELETE CASCADE,
        client_token TEXT NOT NULL,
        round INTEGER NOT NULL,
        public_id TEXT NOT NULL,
        name TEXT NOT NULL,
        mood_id TEXT NOT NULL,
        caption TEXT NOT NULL DEFAULT '',
        cat_id TEXT NOT NULL,
        image_url TEXT NOT NULL,
        source_url TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (board_id, client_token, round)
      );

      CREATE INDEX IF NOT EXISTS idx_participants_board_round
        ON participants (board_id, round);
    `);
  }

  close(): void {
    this.db.close();
  }

  createBoard(record: CreateBoardRecord): void {
    this.db
      .prepare(
        `INSERT INTO boards (code, host_key, prompt, template, round, status, version, created_at, expires_at)
         VALUES (?, ?, ?, ?, 1, 'open', 1, ?, ?)`,
      )
      .run(
        record.code,
        record.hostKey,
        record.prompt,
        record.template,
        record.now,
        record.now + record.ttlMs,
      );
  }

  /** True when the code exists at all — including expired rows not yet purged. */
  hasBoard(code: string): boolean {
    const row = this.db.prepare('SELECT 1 AS present FROM boards WHERE code = ?').get(code);
    return row !== undefined;
  }

  private rawBoardRow(code: string): BoardRow | undefined {
    return this.db.prepare('SELECT * FROM boards WHERE code = ?').get(code) as unknown as
      | BoardRow
      | undefined;
  }

  private boardRow(code: string, now: number): BoardRow | undefined {
    const row = this.rawBoardRow(code);
    if (!row) return undefined;
    if (row.expires_at <= now) {
      this.deleteBoard(code);
      return undefined;
    }
    return row;
  }

  getBoard(code: string, now: number): PublicBoard | undefined {
    const row = this.boardRow(code, now);
    if (!row) return undefined;
    return this.toPublicBoard(row);
  }

  verifyHost(code: string, hostKey: string, now: number): boolean {
    const row = this.boardRow(code, now);
    if (!row) return false;
    const provided = Buffer.from(hostKey);
    const expected = Buffer.from(row.host_key);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  }

  nextRound(code: string, prompt: string, now: number): PublicBoard | undefined {
    const row = this.boardRow(code, now);
    if (!row) return undefined;
    this.db
      .prepare(
        `UPDATE boards
         SET round = round + 1, prompt = ?, status = 'open', version = version + 1
         WHERE code = ?`,
      )
      .run(prompt, code);
    return this.getBoard(code, now);
  }

  setStatus(code: string, status: BoardStatus, now: number): PublicBoard | undefined {
    const row = this.boardRow(code, now);
    if (!row) return undefined;
    this.db
      .prepare('UPDATE boards SET status = ?, version = version + 1 WHERE code = ?')
      .run(status, code);
    return this.getBoard(code, now);
  }

  upsertParticipant(record: UpsertParticipantRecord): PublicParticipant {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `INSERT INTO participants
             (board_id, client_token, round, public_id, name, mood_id, caption, cat_id, image_url, source_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (board_id, client_token, round) DO UPDATE SET
             name = excluded.name,
             mood_id = excluded.mood_id,
             caption = excluded.caption,
             cat_id = excluded.cat_id,
             image_url = excluded.image_url,
             source_url = excluded.source_url,
             updated_at = excluded.updated_at`,
        )
        .run(
          record.boardId,
          record.clientToken,
          record.round,
          record.publicId,
          record.name,
          record.moodId,
          record.caption,
          record.catId,
          record.imageUrl,
          record.sourceUrl,
          record.now,
          record.now,
        );
      this.db.prepare('UPDATE boards SET version = version + 1 WHERE code = ?').run(record.boardId);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const row = this.db
      .prepare(
        'SELECT * FROM participants WHERE board_id = ? AND client_token = ? AND round = ?',
      )
      .get(record.boardId, record.clientToken, record.round) as unknown as ParticipantRow;
    return toPublicParticipant(row);
  }

  deleteBoard(code: string): void {
    this.db.prepare('DELETE FROM participants WHERE board_id = ?').run(code);
    this.db.prepare('DELETE FROM boards WHERE code = ?').run(code);
  }

  purgeExpired(now: number): number {
    const expired = this.db
      .prepare('SELECT code FROM boards WHERE expires_at <= ?')
      .all(now) as unknown as { code: string }[];
    for (const row of expired) {
      this.deleteBoard(row.code);
    }
    return expired.length;
  }

  countBoards(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS total FROM boards').get() as unknown as {
      total: number;
    };
    return row.total;
  }

  private toPublicBoard(row: BoardRow): PublicBoard {
    const participants = this.db
      .prepare(
        'SELECT * FROM participants WHERE board_id = ? AND round = ? ORDER BY created_at ASC, rowid ASC',
      )
      .all(row.code, row.round) as unknown as ParticipantRow[];

    const counts = new Map<string, number>();
    for (const participant of participants) {
      counts.set(participant.mood_id, (counts.get(participant.mood_id) ?? 0) + 1);
    }

    return {
      code: row.code,
      prompt: row.prompt,
      template: row.template,
      round: row.round,
      status: row.status === 'closed' ? 'closed' : 'open',
      version: row.version,
      participantCount: participants.length,
      participants: participants.map(toPublicParticipant),
      moods: MOODS.map((mood) => ({ id: mood.id, count: counts.get(mood.id) ?? 0 })),
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  }
}
