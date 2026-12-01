import { describe, expect, it } from 'vitest';
import { sanitizeTopic, sanitizeTopics, TOPIC_REGEX } from '../src/lib/topics';

describe('sanitizeTopics (sb_lint.py compliance)', () => {
  it('normalizes accents, uppercase, spaces, and symbols to ASCII kebab-case', () => {
    expect(sanitizeTopic('Referência UI')).toBe('referencia-ui');
    expect(sanitizeTopic('  Inteligência Artificial & Agentes!! ')).toBe(
      'inteligencia-artificial-agentes',
    );
    expect(sanitizeTopic('Design_System / v2.0')).toBe('design-system-v2-0');
    expect(sanitizeTopic('Coração & Ação --- 2026')).toBe('coracao-acao-2026');
  });

  it('deduplicates equivalent topics and enforces maximum of 5 items', () => {
    const result = sanitizeTopics([
      'Referência UI',
      'referencia ui',
      'REFERÊNCIA-UI',
      'Design Systems',
      'Dark Mode',
      'Tipografia',
      'Microinterações',
      'Extra Tag Ignorada',
      '!!!',
      '',
    ]);

    expect(result).toEqual([
      'referencia-ui',
      'design-systems',
      'dark-mode',
      'tipografia',
      'microinteracoes',
    ]);
    expect(result).toHaveLength(5);
    for (const tag of result) {
      expect(TOPIC_REGEX.test(tag)).toBe(true);
    }
  });

  it('parses comma-separated string topics cleanly', () => {
    expect(sanitizeTopics('UI/UX, Referência Visual, ui ux, Motion Design')).toEqual([
      'ui-ux',
      'referencia-visual',
      'motion-design',
    ]);
  });
});
