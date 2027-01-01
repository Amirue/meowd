import { getMood } from '../shared/moods.ts';

export interface ResolvedCat {
  catId: string;
  /** The exact rendered image URL Cataas gave back for this cat + caption. */
  sourceUrl: string;
  bytes: Buffer;
  contentType: string;
  usedTag: string;
  usedFallbackTag: boolean;
}

export interface CataasLike {
  resolveMoodCat(moodId: string, caption: string): Promise<ResolvedCat | null>;
}

interface CataasOptions {
  baseUrl?: string;
  jsonTimeoutMs?: number;
  imageTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface CataasMeta {
  id?: unknown;
  url?: unknown;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
/** How many pinned cats to try per resolve before dropping through to tag pools. */
const PINNED_ATTEMPTS = 2;

class CataasHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** 4xx (except 429) means "this tag/cat won't work"; retrying the same tag won't help. */
function isWorthRetrying(error: unknown): boolean {
  if (error instanceof CataasHttpError) {
    return error.status >= 500 || error.status === 429;
  }
  return true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Thin, defensive client for the Cataas endpoints Meowd actually needs.
 *
 * Design notes
 * - The mood catalogue (shared/moods.ts) is the only source of cat ids and
 *   tags. No user-supplied tag ever reaches Cataas.
 * - Each mood first tries its hand-picked `catIds`, so the cat visibly matches
 *   the mood. Pinned cats are served in a cycle with a random start per mood,
 *   so a room sees all 8 before any repeats and "Shuffle cat" moves to the next
 *   one. If those fail, we fall back to the allowlisted tag pools below.
 * - `json=true` gives us the cat id plus the exact rendered image URL, which
 *   we persist so a participant's cat is stable across refreshes and viewers.
 * - Each tag is tried once (with one quick retry for the primary tag), then the
 *   tested fallback tag, then we give up and let the caller draw a placeholder.
 * - A Cataas outage returns null; it must never crash a board.
 */
export class CataasClient implements CataasLike {
  private readonly baseUrl: string;
  private readonly jsonTimeoutMs: number;
  private readonly imageTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  /** Last pinned cat served per mood; the next pick continues after it. */
  private readonly lastPinnedByMood = new Map<string, string>();

  constructor(options: CataasOptions = {}) {
    this.baseUrl = (options.baseUrl ?? 'https://cataas.com').replace(/\/+$/, '');
    this.jsonTimeoutMs = options.jsonTimeoutMs ?? 3500;
    this.imageTimeoutMs = options.imageTimeoutMs ?? 6000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async resolveMoodCat(moodId: string, caption: string): Promise<ResolvedCat | null> {
    const mood = getMood(moodId);
    if (!mood) throw new Error(`Unknown mood: ${moodId}`);

    const cleanCaption = caption.replace(/\s+/g, ' ').trim().slice(0, 200);

    // 1) Hand-picked cats that visibly match the mood (bounded to 2 attempts).
    for (const catId of this.pickPinnedCats(moodId, mood.catIds)) {
      try {
        const cat = await this.fetchCat(catId, cleanCaption);
        this.lastPinnedByMood.set(moodId, catId);
        return { ...cat, usedTag: catId, usedFallbackTag: false };
      } catch {
        // Try the next pinned cat; tag pools below are the safety net.
      }
    }

    // 2) Allowlisted tag pools: only reached when the pinned cats failed.
    const tags = [mood.tag, mood.fallbackTag].filter((tag, index, all) => all.indexOf(tag) === index);

    for (let index = 0; index < tags.length; index += 1) {
      const tag = tags[index] as string;
      const attempts = index === 0 ? 2 : 1;

      for (let attempt = 0; attempt < attempts; attempt += 1) {
        try {
          const cat = await this.fetchCat(tag, cleanCaption);
          return { ...cat, usedTag: tag, usedFallbackTag: tag !== mood.tag };
        } catch (error) {
          // Brief pause before retrying the primary tag; skip straight to fallback otherwise.
          if (attempt + 1 < attempts && isWorthRetrying(error)) await sleep(250);
          else break;
        }
      }
    }

    return null;
  }

  /**
   * Up to two distinct pinned cat ids: the next cats in this mood's cycle.
   * The cycle starts at a random cat the first time a mood is used, then walks
   * through all 8 before wrapping, so 20–30 people in one mood get all 8 cats
   * before anyone sees a repeat (captions still make their cards unique).
   * Bounded to two attempts so a Cataas outage stays fast before falling
   * through to the tag pools.
   */
  private pickPinnedCats(moodId: string, catIds: readonly string[]): string[] {
    const last = this.lastPinnedByMood.get(moodId);
    const lastIndex = last ? catIds.indexOf(last) : -1;
    const start =
      lastIndex >= 0 ? lastIndex + 1 : Math.floor(Math.random() * catIds.length);
    const wanted = Math.min(PINNED_ATTEMPTS, catIds.length);
    const picks: string[] = [];
    for (let offset = 0; offset < wanted; offset += 1) {
      picks.push(catIds[(start + offset) % catIds.length] as string);
    }
    return picks;
  }

  private async fetchCat(
    tag: string,
    caption: string,
  ): Promise<{ catId: string; sourceUrl: string; bytes: Buffer; contentType: string }> {
    const path = caption
      ? `/cat/${encodeURIComponent(tag)}/says/${encodeURIComponent(caption)}`
      : `/cat/${encodeURIComponent(tag)}`;
    const query = new URLSearchParams({
      json: 'true',
      width: '640',
      height: '640',
      fit: 'cover',
      position: 'center',
    });
    if (caption) {
      query.set('font', 'Impact');
      query.set('fontSize', '40');
      query.set('fontColor', 'white');
      query.set('fontBackground', '#000000');
    }

    const metaResponse = await this.fetchImpl(`${this.baseUrl}${path}?${query.toString()}`, {
      signal: AbortSignal.timeout(this.jsonTimeoutMs),
      headers: { accept: 'application/json' },
    });
    if (!metaResponse.ok) {
      throw new CataasHttpError(
        metaResponse.status,
        `Cataas metadata request failed with ${metaResponse.status}`,
      );
    }

    const meta = (await metaResponse.json()) as CataasMeta;
    if (typeof meta.id !== 'string' || typeof meta.url !== 'string' || !meta.id) {
      throw new Error('Cataas returned an unexpected metadata payload');
    }
    if (!meta.url.startsWith(this.baseUrl)) {
      throw new Error('Cataas returned an unexpected image host');
    }

    const imageResponse = await this.fetchImpl(meta.url, {
      signal: AbortSignal.timeout(this.imageTimeoutMs),
      headers: { accept: 'image/*' },
    });
    if (!imageResponse.ok) {
      throw new CataasHttpError(
        imageResponse.status,
        `Cataas image request failed with ${imageResponse.status}`,
      );
    }

    const contentType = (imageResponse.headers.get('content-type') ?? 'image/jpeg')
      .split(';')[0]
      ?.trim()
      .toLowerCase();
    if (!contentType?.startsWith('image/')) {
      throw new Error('Cataas did not return an image');
    }

    const buffer = await imageResponse.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('Cataas returned an empty or oversized image');
    }

    return {
      catId: meta.id,
      sourceUrl: meta.url,
      bytes: Buffer.from(buffer),
      contentType,
    };
  }
}
