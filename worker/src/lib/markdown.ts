import { Document, Scalar } from 'yaml';
import { sanitizeTopic, sanitizeTopics } from './topics';

const GENERIC_TITLE_RE =
  /^(?:(?:post|artigo|repo|v[ií]deo|livro|paper|thread)\s+[—–-]\s+)?(?:sem\s+t[ií]tulo|untitled|sem\s+nome|nova\s+nota)?$/i;

export interface MarkdownInput {
  title?: string;
  createdAt: string;
  updatedAt?: string;
  author?: string;
  sourceUrl?: string;
  imageUrl?: string;
  sha256: string;
  shortHash: string;
  topics?: string[] | string;
  colors?: string[];
  userNote?: string;
  tweetText?: string;
  aiDescription?: string;
  ocrText?: string;
  domain?: string;
  indexNoteName?: string;
}

function quotedScalar(value: string): Scalar {
  const s = new Scalar(value);
  s.type = Scalar.QUOTE_DOUBLE;
  return s;
}

/** Checks whether a title or filename stem would trigger sb_lint E10 (generic title). */
export function isGenericTitle(raw: string): boolean {
  const s = raw.normalize('NFC').trim();
  if (!s) {
    return true;
  }
  if (GENERIC_TITLE_RE.test(s)) {
    return true;
  }
  // Must contain at least one Unicode letter (same spirit as sb_lint.py generic_title)
  return !/\p{L}/u.test(s);
}

/** Normalizes author handle; preserves @handle or safe string, returning "" when empty. */
export function normalizeAuthor(raw?: string): string {
  const trimmed = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('@')) {
    return `@${trimmed.slice(1).trim()}`;
  }
  return trimmed;
}

/** Validates and normalizes hex color list (#rrggbb), max 5 unique items. */
export function normalizeColors(colors?: string[]): string[] {
  if (!colors || colors.length === 0) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of colors) {
    const clean = raw.trim().toLowerCase();
    if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(clean)) {
      continue;
    }
    const expanded =
      clean.length === 4
        ? `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`
        : clean;
    if (!seen.has(expanded)) {
      seen.add(expanded);
      out.push(expanded);
      if (out.length >= 5) {
        break;
      }
    }
  }
  return out;
}

/** Builds a descriptive, non-generic title safe for sb_lint E10. */
export function buildSafeTitle(params: {
  rawTitle?: string;
  userNote?: string;
  tweetText?: string;
  author?: string;
  domain?: string;
  shortHash: string;
}): string {
  const candidates = [
    params.rawTitle,
    params.userNote?.split('\n')[0],
    params.tweetText?.split('\n')[0],
  ];

  for (const c of candidates) {
    const clean = (c ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 96);
    if (clean && !isGenericTitle(clean)) {
      return clean;
    }
  }

  const author = normalizeAuthor(params.author);
  if (author && !isGenericTitle(author)) {
    return `Captura de ${author} (${params.shortHash.slice(0, 8)})`;
  }
  if (params.domain && !isGenericTitle(params.domain)) {
    return `Captura de ${params.domain} (${params.shortHash.slice(0, 8)})`;
  }
  return `Captura visual ${params.shortHash.slice(0, 8)}`;
}

/** Builds a clean Second Brain Inbox filename safe for sb_lint & filesystems. */
export function buildInboxFilename(
  createdAtIso: string,
  title: string,
  shortHash: string,
): string {
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(createdAtIso)
    ? createdAtIso.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const slug = sanitizeTopic(title).slice(0, 48).replace(/-+$/, '') || 'captura-mindvault';
  const suffix = shortHash.slice(0, 8);
  return `${datePart}-${slug}-${suffix}.md`;
}

/**
 * Generates Second Brain compliant Markdown with strict YAML frontmatter
 * (passes .github/scripts/sb_lint.py and PyYAML safe_load).
 */
export function generateMarkdown(input: MarkdownInput): string {
  const createdIso = input.createdAt || new Date().toISOString();
  const updatedIso = input.updatedAt || createdIso;
  const createdDate = /^\d{4}-\d{2}-\d{2}/.test(createdIso)
    ? createdIso.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const updatedDate = /^\d{4}-\d{2}-\d{2}/.test(updatedIso)
    ? updatedIso.slice(0, 10)
    : createdDate;

  const author = normalizeAuthor(input.author);
  const title = buildSafeTitle({
    rawTitle: input.title,
    userNote: input.userNote,
    tweetText: input.tweetText,
    author,
    domain: input.domain,
    shortHash: input.shortHash,
  });

  const sanitizedTopics = sanitizeTopics(input.topics, 5);
  const topics = sanitizedTopics.length > 0 ? sanitizedTopics : ['mindvault'];
  const colors = normalizeColors(input.colors);
  const indexNote = (input.indexNoteName ?? 'Posts do X — Índice por Categoria').trim();

  const doc = new Document();
  const map = doc.createNode({}) as ReturnType<Document['createNode']> & {
    set(k: unknown, v: unknown): void;
  };

  map.set('type', 'source');
  map.set('created', createdDate);
  map.set('updated', updatedDate);
  map.set('status', 'seed');
  map.set('contract', 1);
  map.set('origin', 'mindvault');
  map.set('title', quotedScalar(title));
  map.set('created_at', quotedScalar(createdIso));

  if (author) {
    map.set('author', quotedScalar(author));
  }
  if (input.sourceUrl?.trim()) {
    map.set('source_url', quotedScalar(input.sourceUrl.trim()));
  }
  if (input.imageUrl?.trim()) {
    map.set('image_url', quotedScalar(input.imageUrl.trim()));
  }
  map.set('sha256', quotedScalar(input.sha256));
  map.set('topics', doc.createNode(topics));
  if (colors.length > 0) {
    map.set('colors', doc.createNode(colors.map((c) => quotedScalar(c))));
  }

  doc.contents = map;
  const frontmatter = doc.toString({ lineWidth: 0 }).trimEnd();

  const sections: string[] = [`# ${title}`];

  if (input.imageUrl?.trim()) {
    sections.push(`![](${input.imageUrl.trim()})`);
  }

  if (input.userNote?.trim()) {
    sections.push(`## Nota\n\n${input.userNote.trim()}`);
  }

  if (input.tweetText?.trim()) {
    const quotedTweet = input.tweetText
      .trim()
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `> ${line}` : '>'))
      .join('\n');
    sections.push(`## Post original\n\n${quotedTweet}`);
  }

  if (input.aiDescription?.trim() || input.ocrText?.trim()) {
    const aiParts: string[] = ['## Análise visual (IA)'];
    if (input.aiDescription?.trim()) {
      aiParts.push(input.aiDescription.trim());
    }
    if (input.ocrText?.trim()) {
      aiParts.push(`### Texto extraído (OCR)\n\n\`\`\`text\n${input.ocrText.trim()}\n\`\`\``);
    }
    sections.push(aiParts.join('\n\n'));
  }

  const metadataLines: string[] = [];
  if (author) {
    metadataLines.push(`- **Autor:** ${author}`);
  }
  if (input.sourceUrl?.trim()) {
    metadataLines.push(`- **Fonte:** ${input.sourceUrl.trim()}`);
  }
  if (colors.length > 0) {
    metadataLines.push(`- **Cores:** ${colors.map((c) => `\`${c}\``).join(', ')}`);
  }
  if (metadataLines.length > 0) {
    sections.push(`## Metadados\n\n${metadataLines.join('\n')}`);
  }

  sections.push(`## Relações\n\nParte de [[${indexNote}]]`);

  return `---\n${frontmatter}\n---\n\n${sections.join('\n\n')}\n`;
}
