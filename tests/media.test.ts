import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fallbackSvg, MediaStore } from '../server/media.ts';

const dirs: string[] = [];

function tempStore(): MediaStore {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'meowd-media-'));
  dirs.push(dir);
  return new MediaStore(dir);
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('MediaStore', () => {
  it('stores images under a content hash and serves the same URL for the same source', () => {
    const store = tempStore();
    const bytes = Buffer.from([9, 8, 7]);

    const first = store.saveImage('cat-1|https://cataas.com/cat/cat-1', bytes, 'image/png');
    const second = store.saveImage('cat-1|https://cataas.com/cat/cat-1', bytes, 'image/png');

    expect(first).toMatch(/^\/media\/[a-f0-9]{24}\.png$/);
    expect(second).toBe(first);

    const name = first.replace('/media/', '');
    const read = store.read(name);
    expect(read?.contentType).toBe('image/png');
    expect(read?.bytes.equals(bytes)).toBe(true);
  });

  it('refuses path traversal and unknown filenames', () => {
    const store = tempStore();
    expect(store.read('../meowd.db')).toBeNull();
    expect(store.read('..%2Fmeowd.db')).toBeNull();
    expect(store.read('abc.png')).toBeNull();
    expect(store.read('z'.repeat(24) + '.exe')).toBeNull();
  });

  it('builds an escaped SVG placeholder with the mood label and caption', () => {
    const svg = fallbackSvg('grumpy', '<script>alert(1)</script> & "quotes"');
    expect(svg).toContain('GRUMPY');
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(svg).not.toContain('<script>alert(1)</script>');
    expect(svg).toContain('role="img"');
  });

  it('wraps long captions onto at most two lines', () => {
    const svg = fallbackSvg(
      'sleepy',
      'this is a fairly long caption that should wrap across two lines nicely and then keep going until it has to be cut',
    );
    const textMatches = svg.match(/<text[^>]*>[^<]+<\/text>/g) ?? [];
    // label text + two caption lines
    expect(textMatches.length).toBeGreaterThanOrEqual(3);
    expect(svg).toContain('…');
  });
});
