import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getMood } from '../shared/moods.ts';

const EXT_BY_CONTENT_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

const MEDIA_FILE_PATTERN = /^[a-f0-9]{24}\.[a-z0-9]{3,4}$/;

/**
 * Stores rendered cat cards on local disk under a content-addressed filename.
 *
 * Filenames are derived from a hash of the upstream source URL, so they can be
 * cached forever by browsers and a repeated cat never costs another Cataas
 * round-trip. On Render's free tier the disk is ephemeral — acceptable because
 * boards themselves are ephemeral (24h TTL); the cache simply warms again.
 */
export class MediaStore {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
  }

  saveImage(sourceKey: string, bytes: Buffer, contentType: string): string {
    const normalizedType = contentType.split(';')[0]?.trim().toLowerCase() ?? 'image/jpeg';
    const ext = EXT_BY_CONTENT_TYPE[normalizedType] ?? 'jpg';
    return this.write(sourceKey, bytes, ext);
  }

  saveSvg(sourceKey: string, svg: string): string {
    return this.write(sourceKey, Buffer.from(svg, 'utf8'), 'svg');
  }

  read(name: string): { bytes: Buffer; contentType: string } | null {
    if (!MEDIA_FILE_PATTERN.test(name)) return null;
    const ext = name.split('.').pop() ?? '';
    const contentType = CONTENT_TYPE_BY_EXT[ext];
    if (!contentType) return null;
    const file = path.join(this.dir, name);
    if (!existsSync(file)) return null;
    try {
      return { bytes: readFileSync(file), contentType };
    } catch {
      return null;
    }
  }

  private write(sourceKey: string, bytes: Buffer, ext: string): string {
    const hash = createHash('sha1').update(sourceKey).digest('hex').slice(0, 24);
    const name = `${hash}.${ext}`;
    const file = path.join(this.dir, name);
    if (!existsSync(file)) {
      writeFileSync(file, bytes);
    }
    return `/media/${name}`;
  }
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    switch (char) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      default:
        return '&quot;';
    }
  });
}

function wrapCaption(caption: string, maxCharsPerLine = 28): string[] {
  const words = caption.split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length > 2) {
    const second = lines[1] ?? '';
    const trimmed =
      second.length >= maxCharsPerLine
        ? `${second.slice(0, maxCharsPerLine - 1)}…`
        : `${second}…`;
    return [lines[0] ?? '', trimmed];
  }

  return lines.map((line) =>
    line.length > maxCharsPerLine ? `${line.slice(0, maxCharsPerLine - 1)}…` : line,
  );
}

/**
 * A hand-drawn SVG stand-in used when Cataas is unavailable (timeout, 5xx,
 * unknown tag, empty response). Submissions never fail just because the cat
 * API is having a bad day.
 */
export function fallbackSvg(moodId: string, caption: string): string {
  const mood = getMood(moodId);
  const tint = mood?.tint ?? '#FFD66B';
  const label = mood?.label ?? 'Mood';
  const lines = wrapCaption(caption.trim());
  const labelForAria = escapeXml(`A cat illustration for ${label}${caption ? ` saying ${caption}` : ''}`);

  const captionBlock =
    lines.length === 0
      ? ''
      : `<rect x="52" y="492" width="536" height="${lines.length === 1 ? 92 : 124}" rx="22" fill="#1E1A17"/>` +
        lines
          .map(
            (line, index) =>
              `<text x="320" y="${lines.length === 1 ? 552 : 542 + index * 40}" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="28" font-weight="700" fill="#FFFFFF">${escapeXml(line)}</text>`,
          )
          .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640" role="img" aria-label="${labelForAria}">
  <rect width="640" height="640" fill="${tint}"/>
  <circle cx="320" cy="310" r="205" fill="#FFFDF8" opacity="0.55"/>
  <g stroke="#1E1A17" stroke-width="14" stroke-linejoin="round" stroke-linecap="round" fill="#FFFDF8">
    <path d="M188 252 L204 142 L280 206 Z"/>
    <path d="M452 252 L436 142 L360 206 Z"/>
    <circle cx="320" cy="318" r="152"/>
  </g>
  <g fill="#1E1A17">
    <ellipse cx="262" cy="294" rx="15" ry="21"/>
    <ellipse cx="378" cy="294" rx="15" ry="21"/>
    <path d="M304 338 L336 338 L320 359 Z"/>
  </g>
  <g fill="none" stroke="#1E1A17" stroke-width="9" stroke-linecap="round">
    <path d="M320 359 Q320 386 294 393"/>
    <path d="M320 359 Q320 386 346 393"/>
    <path d="M170 330 L86 314"/>
    <path d="M170 356 L86 368"/>
    <path d="M470 330 L554 314"/>
    <path d="M470 356 L554 368"/>
  </g>
  <text x="320" y="72" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="22" font-weight="700" letter-spacing="2" fill="#1E1A17">${escapeXml(label.toUpperCase())} · CATAAS IS NAPPING</text>
  ${captionBlock}
</svg>`;
}
