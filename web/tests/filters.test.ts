import { describe, expect, it } from 'vitest';
import {
  buildItemsQueryString,
  EMPTY_FILTERS,
  normalizeHexColor,
  sanitizeTopics,
} from '../src/lib/filters';
import { stripFrontmatter } from '../src/lib/markdown';

describe('Web gallery filter & markdown utilities', () => {
  it('builds URLSearchParams for search, tag, author, domain, color, type, and pagination', () => {
    const qs = buildItemsQueryString(
      {
        ...EMPTY_FILTERS,
        q: 'glassmorphism',
        tag: 'referencia-ui',
        author: '@designer',
        domain: 'x.com',
        color: '#abc',
        type: 'image',
        source: 'x',
      },
      2,
      25,
    );

    const parsed = new URLSearchParams(qs);
    expect(parsed.get('q')).toBe('glassmorphism');
    expect(parsed.get('tag')).toBe('referencia-ui');
    expect(parsed.get('author')).toBe('@designer');
    expect(parsed.get('domain')).toBe('x.com');
    expect(parsed.get('color')).toBe('#aabbcc');
    expect(parsed.get('type')).toBe('image');
    expect(parsed.get('source')).toBe('x');
    expect(parsed.get('page')).toBe('2');
    expect(parsed.get('limit')).toBe('25');
  });

  it('normalizes hex colors and sanitizes topics consistently', () => {
    expect(normalizeHexColor('fff')).toBe('#ffffff');
    expect(normalizeHexColor('#1A2B3C')).toBe('#1a2b3c');
    expect(normalizeHexColor('invalid')).toBe('');
    expect(sanitizeTopics('UI Design, Referência UI, ui-design, Ação!')).toEqual([
      'ui-design',
      'referencia-ui',
      'acao',
    ]);
  });

  it('strips YAML frontmatter cleanly from Markdown notes', () => {
    const md = '---\ntitle: "Teste"\n---\n\n# Teste\n\nConteúdo';
    const { frontmatter, body } = stripFrontmatter(md);
    expect(frontmatter).toBe('title: "Teste"');
    expect(body).toBe('# Teste\n\nConteúdo');
  });
});
