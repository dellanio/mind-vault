import { describe, expect, it } from 'vitest';
import { extensionFromMime, sha256Hex, shortHash16 } from '../src/lib/hash';
import {
  buildPublicMediaUrl,
  buildR2Keys,
  detectSourceKind,
  extractDomain,
} from '../src/lib/storage';

describe('SHA-256 and R2 key layout', () => {
  it('computes deterministic 64-char SHA-256 and 16-char short hash without collision on identical bytes', async () => {
    const payloadA = new TextEncoder().encode('mindvault-sample-image-bytes');
    const payloadB = new TextEncoder().encode('mindvault-sample-image-bytes');
    const payloadC = new TextEncoder().encode('mindvault-different-bytes');

    const hashA = await sha256Hex(payloadA);
    const hashB = await sha256Hex(payloadB);
    const hashC = await sha256Hex(payloadC);

    expect(hashA).toMatch(/^[0-9a-f]{64}$/);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashC);

    const shortA = shortHash16(hashA);
    const shortB = shortHash16(hashB);
    expect(shortA).toHaveLength(16);
    expect(shortA).toMatch(/^[0-9a-f]{16}$/);
    expect(shortA).toBe(shortB);
  });

  it('builds deterministic R2 keys for X and Web items', () => {
    const xKeys = buildR2Keys({
      sourceKind: 'x',
      createdAtIso: '2026-11-30T19:00:00.000Z',
      shortHash: '0123456789abcdef',
      ext: 'png',
      hasImage: true,
    });
    expect(xKeys).toEqual({
      imageKey: 'x/2026-11/0123456789abcdef.png',
      thumbKey: 'thumbs/2026-11/0123456789abcdef.webp',
      mdKey: 'x/2026-11/0123456789abcdef.md',
    });

    const webKeys = buildR2Keys({
      sourceKind: 'web',
      createdAtIso: '2026-11-30T19:00:00.000Z',
      shortHash: 'fedcba9876543210',
      ext: 'jpg',
      hasImage: true,
    });
    expect(webKeys).toEqual({
      imageKey: 'web/2026-11/fedcba9876543210.jpg',
      thumbKey: 'thumbs/2026-11/fedcba9876543210.webp',
      mdKey: 'web/2026-11/fedcba9876543210.md',
    });
  });

  it('detects source kind, domain, extension, and public/fallback URLs', () => {
    expect(detectSourceKind('https://x.com/example_user/status/123')).toBe('x');
    expect(detectSourceKind('https://pbs.twimg.com/media/abc.jpg?name=orig')).toBe('x');
    expect(detectSourceKind('https://www.figma.com/community/file/1')).toBe('web');
    expect(extractDomain('https://www.Example.COM/path')).toBe('example.com');
    expect(extensionFromMime('image/webp')).toBe('webp');
    expect(extensionFromMime('', 'https://pbs.twimg.com/media/abc?format=png&name=orig')).toBe('png');

    expect(
      buildPublicMediaUrl('x/2026-11/0123456789abcdef.jpg', 'https://media.example.com/', 'https://api.example.com'),
    ).toBe('https://media.example.com/x/2026-11/0123456789abcdef.jpg');

    expect(
      buildPublicMediaUrl('x/2026-11/0123456789abcdef.jpg', '', 'https://api.example.com/'),
    ).toBe('https://api.example.com/media/x/2026-11/0123456789abcdef.jpg');
  });
});
