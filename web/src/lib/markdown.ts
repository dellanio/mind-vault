import DOMPurify from 'dompurify';
import { marked } from 'marked';

/** Strips YAML frontmatter from Markdown note for clean body rendering. */
export function stripFrontmatter(md: string): { frontmatter: string; body: string } {
  const match = md.match(/^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: '', body: md };
  }
  return {
    frontmatter: match[1].trim(),
    body: match[2].trim(),
  };
}

/** Converts Markdown body to sanitized HTML safe for dangerouslySetInnerHTML. */
export function renderMarkdownHtml(md: string): string {
  const { body } = stripFrontmatter(md);
  // Highlight [[wikilinks]] neatly as styled spans before Markdown render
  const withWikilinks = body.replace(
    /\[\[([^\]]+)\]\]/g,
    '<span class="mv-wikilink">[[$1]]</span>',
  );
  const rawHtml = marked.parse(withWikilinks, { async: false, breaks: true }) as string;
  return DOMPurify.sanitize(rawHtml);
}
