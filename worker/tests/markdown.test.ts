import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import {
  buildInboxFilename,
  buildSafeTitle,
  generateMarkdown,
  isGenericTitle,
} from '../src/lib/markdown';
import { TOPIC_REGEX } from '../src/lib/topics';

function extractFrontmatterAndBody(md: string): { yamlRaw: string; data: Record<string, unknown>; body: string } {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    throw new Error('Frontmatter missing');
  }
  return {
    yamlRaw: match[1],
    data: parseYaml(match[1]) as Record<string, unknown>,
    body: match[2],
  };
}

describe('generateMarkdown (Second Brain sb_lint.py compliance)', () => {
  it('generates valid YAML frontmatter with quoted @author, origin: mindvault, and Relações block', () => {
    const md = generateMarkdown({
      title: 'Dashboard escuro com glassmorphism',
      createdAt: '2026-11-30T19:30:00.000Z',
      author: '@fulano_ui',
      sourceUrl: 'https://x.com/fulano_ui/status/18888888888',
      imageUrl: 'https://media.example.com/x/2026-11/0123456789abcdef.jpg',
      sha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      shortHash: '0123456789abcdef',
      topics: ['Referência UI', 'Dark Mode', 'Glassmorphism'],
      colors: ['#0F172A', '#38BDF8', '#E2E8F0'],
      userNote: 'Excelente hierarquia visual para o MindVault.',
      tweetText: 'New exploration for our spatial canvas.\nThoughts?',
      aiDescription: 'Interface escura com cartões translúcidos e tipografia limpa.',
      ocrText: 'MindVault Studio [[ignore-wikilink-inside-ocr]]',
      domain: 'x.com',
    });

    const { yamlRaw, data, body } = extractFrontmatterAndBody(md);

    // Ensure author starting with @ is double-quoted in raw YAML
    expect(yamlRaw).toContain('author: "@fulano_ui"');
    expect(yamlRaw).toContain('title: "Dashboard escuro com glassmorphism"');

    // Check required sb_lint.py & MindVault fields
    expect(data.type).toBe('source');
    expect(data.created).toBe('2026-11-30');
    expect(data.updated).toBe('2026-11-30');
    expect(data.status).toBe('seed');
    expect(data.origin).toBe('mindvault');
    expect(data.author).toBe('@fulano_ui');
    expect(data.title).toBe('Dashboard escuro com glassmorphism');
    expect(data.created_at).toBe('2026-11-30T19:30:00.000Z');
    expect(data.source_url).toBe('https://x.com/fulano_ui/status/18888888888');
    expect(data.image_url).toBe('https://media.example.com/x/2026-11/0123456789abcdef.jpg');
    expect(data.topics).toEqual(['referencia-ui', 'dark-mode', 'glassmorphism']);
    for (const t of data.topics as string[]) {
      expect(TOPIC_REGEX.test(t)).toBe(true);
    }
    expect(data.colors).toEqual(['#0f172a', '#38bdf8', '#e2e8f0']);

    // Check body structure & final Relações block
    expect(body).toContain('![](https://media.example.com/x/2026-11/0123456789abcdef.jpg)');
    expect(body).toContain('## Nota\n\nExcelente hierarquia visual para o MindVault.');
    expect(body).toContain('## Post original\n\n> New exploration for our spatial canvas.\n> Thoughts?');
    expect(body).toContain('## Análise visual (IA)');
    expect(body.trimEnd().endsWith('## Relações\n\nParte de [[Posts do X — Índice por Categoria]]')).toBe(
      true,
    );
  });

  it('prevents generic titles (E10) and omits empty author cleanly', () => {
    expect(isGenericTitle('Sem Título')).toBe(true);
    expect(isGenericTitle('Untitled')).toBe(true);
    expect(isGenericTitle('Post — Sem título')).toBe(true);

    const safe = buildSafeTitle({
      rawTitle: 'Sem Título',
      author: '',
      domain: 'figma.com',
      shortHash: 'abcdef1234567890',
    });
    expect(isGenericTitle(safe)).toBe(false);
    expect(safe).toBe('Captura de figma.com (abcdef12)');

    const md = generateMarkdown({
      title: 'Untitled',
      createdAt: '2026-11-30T10:00:00.000Z',
      sha256: 'a'.repeat(64),
      shortHash: 'aaaaaaaaaaaaaaaa',
      domain: 'example.com',
    });
    const { data } = extractFrontmatterAndBody(md);
    expect(data.author).toBeUndefined();
    expect(data.topics).toEqual(['mindvault']);
    expect(isGenericTitle(String(data.title))).toBe(false);

    const fname = buildInboxFilename('2026-11-30T10:00:00.000Z', String(data.title), 'aaaaaaaaaaaaaaaa');
    expect(fname).toMatch(/^2026-11-30-[a-z0-9-]+-aaaaaaaa\.md$/);
  });
});
