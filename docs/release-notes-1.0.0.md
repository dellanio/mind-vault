# MindVault v1.0.0 — Release Notes

First public release of **MindVault**, a self-hosted visual personal library inspired by *mymind*.

## Highlights

- **Microsoft Edge Extension (Manifest V3 — `extension/`):**
  - Right-click context menu (**Salvar no MindVault**) on images, selected text, links, and pages.
  - Toolbar action & `Ctrl+Shift+S` shortcut opening the Side Panel pre-filled with capture context.
  - Omnibox search (`mv <term>`) directly from Edge's address bar.
  - Dedicated **X.com** integration: injects a subtle `🧠 MindVault` button on tweets, extracts tweet permalink, `@author`, and post text, upgrades `pbs.twimg.com/media/` URLs to `name=orig` (with `4096x4096` → `large` fallback), generates ~400 px WebP thumbnails via `OffscreenCanvas`, and performs all downloads/uploads strictly inside the Service Worker.
- **Cloudflare Worker + R2 + D1 Backend (`worker/`):**
  - Bearer token authentication (`timingSafeEqual`), configurable CORS, 10 MB upload guard (HTTP 413), and default pagination of 60 items.
  - SHA-256 content-addressed deduplication (16-char hex prefix) with deterministic R2 paths (`x/YYYY-MM/`, `web/YYYY-MM/`, `thumbs/YYYY-MM/`, and `.md` mirrors) and immutable caching on media.
  - Pluggable Second Brain sync (`SB_MODE = off | github | gateway`) and optional AI Vision enrichment (OpenAI-compatible or Gemini, off by default).
- **Masonry Web Gallery (`web/`):**
  - Responsive multi-column masonry layout with lazy-loaded WebP thumbnails, instant search, facet filters (`@author`, topic, domain, type, source, dominant color), and split-screen detail modal (high-res image, rendered/raw Markdown, inline note/tag editing, copy `.md`, and delete).

## Verification

- TypeScript (`tsc --noEmit`), ESLint, Vitest (19 automated tests across `worker/`, `extension/`, `web/`), `esbuild`, `vite build`, `wrangler deploy --dry-run`, and PyYAML + Second Brain lint schema validation.
