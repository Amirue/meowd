import { afterEach, describe, expect, it, vi } from 'vitest';
import { CataasClient } from '../server/cataas.ts';
import { getMood } from '../shared/moods.ts';

const BASE = 'https://cataas.test';

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function mockFetch(handler: Handler) {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    return handler(url, init);
  }) as typeof fetch;
  return { impl, calls };
}

function meta(catId: string, url: string): Response {
  return new Response(JSON.stringify({ id: catId, url, tags: ['x'] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function image(contentType = 'image/jpeg', bytes = [1, 2, 3, 4]): Response {
  return new Response(new Uint8Array(bytes), { status: 200, headers: { 'content-type': contentType } });
}

function client(impl: typeof fetch) {
  return new CataasClient({
    baseUrl: BASE,
    jsonTimeoutMs: 50,
    imageTimeoutMs: 50,
    fetchImpl: impl,
  });
}

function moodCats(moodId: string): readonly string[] {
  const mood = getMood(moodId);
  if (!mood) throw new Error(`Missing mood ${moodId}`);
  return mood.catIds;
}

/** First path segment after /cat/ — the pinned cat id or tag being requested. */
function requestedCat(url: string): string {
  return new URL(url).pathname.split('/')[2] ?? '';
}

/** Math.random() = 0 makes pinned-cat picks deterministic (first eligible id). */
function pinRandom(): void {
  vi.spyOn(Math, 'random').mockReturnValue(0);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CataasClient.resolveMoodCat', () => {
  it('renders the caption with a hand-picked cat for the mood and returns the image bytes', async () => {
    pinRandom();
    const cats = moodCats('happy');
    const pinnedId = cats[0] as string;
    const renderedUrl = `${BASE}/cat/${pinnedId}/says/Hello%20world?fit=cover&width=640&height=640`;
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('json=true')) return meta(pinnedId, renderedUrl);
      return image();
    });

    const result = await client(impl).resolveMoodCat('happy', '  Hello   world  ');

    expect(result).not.toBeNull();
    expect(result?.catId).toBe(pinnedId);
    expect(result?.sourceUrl).toBe(renderedUrl);
    expect(result?.usedTag).toBe(pinnedId);
    expect(result?.usedFallbackTag).toBe(false);
    expect(result?.contentType).toBe('image/jpeg');
    expect(result?.bytes).toEqual(Buffer.from([1, 2, 3, 4]));

    expect(calls).toHaveLength(2);
    const first = new URL(calls[0] as string);
    expect(first.pathname).toBe(`/cat/${pinnedId}/says/Hello%20world`);
    expect(first.searchParams.get('json')).toBe('true');
    expect(first.searchParams.get('width')).toBe('640');
    expect(first.searchParams.get('height')).toBe('640');
    expect(first.searchParams.get('fit')).toBe('cover');
    expect(first.searchParams.get('fontSize')).toBe('40');
    expect(first.searchParams.get('fontBackground')).toBe('#000000');
  });

  it('does not put /says or font options in the URL when the caption is empty', async () => {
    pinRandom();
    const cats = moodCats('sleepy');
    const pinnedId = cats[0] as string;
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('json=true')) return meta(pinnedId, `${BASE}/cat/${pinnedId}?width=640&height=640`);
      return image();
    });

    const result = await client(impl).resolveMoodCat('sleepy', '   ');

    expect(result?.catId).toBe(pinnedId);
    const first = new URL(calls[0] as string);
    expect(first.pathname).toBe(`/cat/${pinnedId}`);
    expect(first.searchParams.has('fontSize')).toBe(false);
  });

  it('cycles through every pinned cat for a mood before repeating one', async () => {
    pinRandom();
    const cats = moodCats('happy');
    const { impl } = mockFetch((url) => {
      const id = requestedCat(url);
      if (url.includes('json=true')) return meta(id, `${BASE}/cat/${id}/says/hi?width=640`);
      return image();
    });
    const cataas = client(impl);

    const served: string[] = [];
    for (let i = 0; i < cats.length; i += 1) {
      const result = await cataas.resolveMoodCat('happy', 'hi');
      served.push(result?.usedTag ?? '');
    }

    // Eight people in the same mood each get a different pinned cat.
    expect(served).toEqual([...cats]);
    expect(new Set(served).size).toBe(cats.length);

    // The ninth starts the cycle again from the first cat.
    const ninth = await cataas.resolveMoodCat('happy', 'hi');
    expect(ninth?.usedTag).toBe(cats[0]);
  });

  it('moves to the next pinned cat when one returns a 4xx', async () => {
    pinRandom();
    const cats = moodCats('excited');
    const firstId = cats[0] as string;
    const secondId = cats[1] as string;
    const { impl, calls } = mockFetch((url) => {
      if (requestedCat(url) === firstId) return new Response('nope', { status: 404 });
      if (url.includes('json=true')) return meta(secondId, `${BASE}/cat/${secondId}/says/yay?width=640`);
      return image();
    });

    const result = await client(impl).resolveMoodCat('excited', 'yay');

    expect(result?.usedTag).toBe(secondId);
    expect(result?.usedFallbackTag).toBe(false);
    expect(calls.filter((url) => requestedCat(url) === firstId)).toHaveLength(1);
  });

  it('falls back to the tested fallback tag when every pinned cat and the primary tag return 404', async () => {
    pinRandom();
    const pinnedIds = new Set(moodCats('excited'));
    const { impl, calls } = mockFetch((url) => {
      const first = requestedCat(url);
      if (pinnedIds.has(first) || first === 'excited') return new Response('nope', { status: 404 });
      if (url.includes('json=true')) return meta('cat-silly', `${BASE}/cat/silly/cat-silly?width=640`);
      return image();
    });

    const result = await client(impl).resolveMoodCat('excited', 'yay');

    expect(result?.usedTag).toBe('silly');
    expect(result?.usedFallbackTag).toBe(true);
    expect(calls.filter((url) => pinnedIds.has(requestedCat(url)))).toHaveLength(2);
    expect(calls.filter((url) => url.includes('/cat/excited/'))).toHaveLength(1);
    expect(calls.filter((url) => url.includes('/cat/silly/'))).toHaveLength(2);
  });

  it('retries the primary tag once on a 5xx response before using the fallback', async () => {
    pinRandom();
    const pinnedIds = new Set(moodCats('confused'));
    let primaryMetaCalls = 0;
    const { impl, calls } = mockFetch((url) => {
      const first = requestedCat(url);
      if (pinnedIds.has(first)) return new Response('nope', { status: 404 });
      if (first === 'confused') {
        if (url.includes('json=true')) {
          primaryMetaCalls += 1;
          // First primary metadata call 500, second succeeds.
          if (primaryMetaCalls === 1) return new Response('oops', { status: 500 });
          return meta('cat-retry', `${BASE}/cat/confused/cat-retry?width=640`);
        }
        return image();
      }
      return new Response('should not reach fallback', { status: 500 });
    });

    const result = await client(impl).resolveMoodCat('confused', 'what?');

    expect(result?.catId).toBe('cat-retry');
    expect(result?.usedTag).toBe('confused');
    expect(calls.filter((url) => url.includes('/cat/confused/'))).toHaveLength(3); // meta fail, meta ok, image
  });

  it('returns null when every attempt fails so the caller can draw a placeholder', async () => {
    pinRandom();
    const cats = moodCats('grumpy');
    const { impl, calls } = mockFetch(() => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    });

    const result = await client(impl).resolveMoodCat('grumpy', 'ugh');

    expect(result).toBeNull();
    // pinned: 2 attempts, primary: 2 attempts, fallback: 1 attempt — each fails on metadata.
    expect(calls).toHaveLength(5);
    expect(calls[0]).toContain(`/cat/${cats[0]}/says/ugh`);
    expect(calls[1]).toContain(`/cat/${cats[1]}/says/ugh`);
    expect(calls[2]).toContain('/cat/grumpy/says/ugh');
    expect(calls[4]).toContain('/cat/angry/says/ugh');
  });

  it('rejects untrusted or malformed Cataas metadata and never fetches a foreign host', async () => {
    pinRandom();
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('json=true')) {
        return new Response(JSON.stringify({ id: 'x', url: 'https://evil.example/pixel.jpg' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return image();
    });

    const result = await client(impl).resolveMoodCat('chill', 'ok');

    expect(result).toBeNull();
    expect(calls.some((url) => url.includes('evil.example'))).toBe(false);
  });

  it('treats a non-image response from the image URL as a failure', async () => {
    pinRandom();
    const { impl } = mockFetch((url) => {
      if (url.includes('json=true')) return meta('cat-1', `${BASE}/cat/cat-1`);
      return new Response('<html>not an image</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    });

    const result = await client(impl).resolveMoodCat('happy', 'hi');
    expect(result).toBeNull();
  });

  it('throws on an unknown mood id instead of guessing a tag', async () => {
    const { impl } = mockFetch(() => image());
    await expect(client(impl).resolveMoodCat('nsfw-tag', 'hi')).rejects.toThrow(/Unknown mood/);
  });
});
