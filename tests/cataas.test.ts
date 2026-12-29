import { describe, expect, it } from 'vitest';
import { CataasClient } from '../server/cataas.ts';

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

describe('CataasClient.resolveMoodCat', () => {
  it('renders the caption with the primary mood tag and returns the image bytes', async () => {
    const renderedUrl = `${BASE}/cat/cat-123/says/Hello%20world?fit=cover&width=640&height=640`;
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('json=true')) return meta('cat-123', renderedUrl);
      return image();
    });

    const result = await client(impl).resolveMoodCat('happy', '  Hello   world  ');

    expect(result).not.toBeNull();
    expect(result?.catId).toBe('cat-123');
    expect(result?.sourceUrl).toBe(renderedUrl);
    expect(result?.usedTag).toBe('happy');
    expect(result?.usedFallbackTag).toBe(false);
    expect(result?.contentType).toBe('image/jpeg');
    expect(result?.bytes).toEqual(Buffer.from([1, 2, 3, 4]));

    expect(calls).toHaveLength(2);
    const first = new URL(calls[0] as string);
    expect(first.pathname).toBe('/cat/happy/says/Hello%20world');
    expect(first.searchParams.get('json')).toBe('true');
    expect(first.searchParams.get('width')).toBe('640');
    expect(first.searchParams.get('height')).toBe('640');
    expect(first.searchParams.get('fit')).toBe('cover');
    expect(first.searchParams.get('fontSize')).toBe('40');
    expect(first.searchParams.get('fontBackground')).toBe('#000000');
  });

  it('does not put /says or font options in the URL when the caption is empty', async () => {
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('json=true')) return meta('cat-9', `${BASE}/cat/cat-9?width=640&height=640`);
      return image();
    });

    const result = await client(impl).resolveMoodCat('sleepy', '   ');

    expect(result?.catId).toBe('cat-9');
    const first = new URL(calls[0] as string);
    expect(first.pathname).toBe('/cat/sleepy');
    expect(first.searchParams.has('fontSize')).toBe(false);
  });

  it('falls back to the tested fallback tag when the primary tag returns 404 (no retry)', async () => {
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('/cat/excited/')) return new Response('nope', { status: 404 });
      if (url.includes('json=true')) return meta('cat-silly', `${BASE}/cat/silly/cat-silly?width=640`);
      return image();
    });

    const result = await client(impl).resolveMoodCat('excited', 'yay');

    expect(result?.usedTag).toBe('silly');
    expect(result?.usedFallbackTag).toBe(true);
    expect(calls.filter((url) => url.includes('/cat/excited/'))).toHaveLength(1);
    expect(calls.filter((url) => url.includes('/cat/silly/'))).toHaveLength(2);
  });

  it('retries the primary tag once on a 5xx response before using the fallback', async () => {
    let primaryCalls = 0;
    const { impl, calls } = mockFetch((url) => {
      if (url.includes('/cat/confused/')) {
        primaryCalls += 1;
        // First metadata call 500, second succeeds.
        if (url.includes('json=true') && primaryCalls === 1) return new Response('oops', { status: 500 });
        if (url.includes('json=true')) return meta('cat-retry', `${BASE}/cat/confused/cat-retry?width=640`);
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
    const { impl, calls } = mockFetch(() => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    });

    const result = await client(impl).resolveMoodCat('grumpy', 'ugh');

    expect(result).toBeNull();
    // primary: 2 attempts, fallback: 1 attempt — each attempt fails on metadata.
    expect(calls).toHaveLength(3);
    expect(calls[0]).toContain('/cat/grumpy/says/ugh');
    expect(calls[2]).toContain('/cat/angry/says/ugh');
  });

  it('rejects untrusted or malformed Cataas metadata and never fetches a foreign host', async () => {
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
