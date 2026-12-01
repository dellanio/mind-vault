<div align="center">

<img src="assets/icon-preview.png" alt="MindVault icon" width="128" />

# MindVault

**Self-hosted visual personal library inspired by *mymind* — Microsoft Edge MV3 Extension, Cloudflare Worker + R2 + D1 Backend, and Masonry Web Gallery**

[![Browser](https://img.shields.io/badge/Browser-Microsoft%20Edge%20(MV3)-0078D7.svg?style=flat&logo=microsoftedge)](extension/)
[![Backend](https://img.shields.io/badge/Backend-Cloudflare%20Workers%20%2B%20R2%20%2B%20D1-F38020.svg?style=flat&logo=cloudflare)](worker/)
[![Frontend](https://img.shields.io/badge/Gallery-Cloudflare%20Pages%20(Masonry)-38BDF8.svg?style=flat)](web/)
[![Language](https://img.shields.io/badge/Language-TypeScript-3178C6.svg?style=flat&logo=typescript)](package.json)
[![Cost](https://img.shields.io/badge/Hosting-Cloudflare%20Free%20Tier-success.svg?style=flat)](worker/wrangler.toml)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=flat)](LICENSE)

*Save full-resolution images from X.com and the web in one click, deduplicate automatically in R2, search via Omnibox, and browse everything in a fast Masonry gallery.*

[Português (README.pt-BR.md)](README.pt-BR.md)

</div>

---

## 🧩 Modules Overview

| Module | Directory | Role |
|---|---|---|
| **Edge Extension (MV3)** | [`extension/`](extension/) | Right-click menu, `Ctrl+Shift+S`, Omnibox (`mv <term>`), Side Panel capture, `OffscreenCanvas` 400 px WebP thumbnails, and dedicated X.com integration |
| **Cloudflare Worker API** | [`worker/`](worker/) | Bearer auth, SHA-256 16-char deduplication in R2, D1 metadata index, `.md` self-contained R2 mirror, `/media/*` fallback, optional AI Vision & Second Brain sync |
| **Masonry Web Gallery** | [`web/`](web/) | Lazy-loaded WebP masonry grid, instant search, filters (`@author`, topic, domain, type, source, dominant color), split detail modal, and inline note/tag editing |

---

## ⚡ The Problem

Visual inspiration, UI references, and X.com posts are scattered across browser bookmarks, downloads folders, and dead links:
- Saving images from **X.com** via the browser often grabs compressed `name=small` or `name=900x900` previews, loses the author `@handle` and tweet text, or hits CSP/CORS walls from page scripts.
- Cloud bookmarking tools charge recurring subscriptions, lock your files in proprietary formats, and leave you without local Markdown backups.

---

## 💡 The Solution: MindVault

**MindVault** turns your own **Cloudflare free-tier** account into a private, fast, self-contained visual memory vault:

1. **Full-resolution X.com capture without CSP blocks:** The Content Script extracts tweet permalink, `@handle`, and original text from `article[data-testid="tweet"]` (via right-click or an injected `🧠 MindVault` button), while `background.ts` (Service Worker) rewrites `pbs.twimg.com/media/` URLs to `name=orig` (with `4096x4096` → `large` fallbacks), fetches the image bytes, generates a ~400 px WebP thumbnail via `OffscreenCanvas`, and uploads directly to your Worker.
2. **Content-addressed R2 storage + Markdown mirror:** The Worker hashes the image with SHA-256 (16-char hex prefix), deduplicates repeats without creating duplicates, stores originals (`x/YYYY-MM/` or `web/YYYY-MM/`), thumbnails (`thumbs/YYYY-MM/`), and a self-contained `.md` note right inside the R2 bucket.
3. **Instant visual retrieval:** Search from Edge's address bar (`mv <term>`), the Extension Side Panel, or the Masonry Web Gallery by free text, `#topic`, `@author`, domain, or dominant hex color.

---

## 🚀 Key Features

- **Edge Manifest V3 Extension (`extension/`):**
  - Context menu **"Salvar no MindVault"** on images, selected text, links, and pages.
  - Toolbar button and `Ctrl+Shift+S` shortcut opening Edge's Side Panel (`chrome.sidePanel`) pre-filled with capture context.
  - Omnibox search: type `mv` + `Space` + search term in Edge's address bar.
  - ~400 px WebP thumbnails generated client-side with `OffscreenCanvas` before upload.
- **Cloudflare Worker + R2 + D1 (`worker/`):**
  - Constant-time Bearer token auth (`API_TOKEN` secret), restricted production CORS, 10 MB upload cap (HTTP 413), and default pagination of 60 items.
  - Immutable caching (`public, max-age=31536000, immutable`) on hashed media, plus `GET /media/*` fallback when no custom domain or `r2.dev` URL is set.
  - Pluggable Second Brain sync (`SB_MODE = off | github | gateway`) generating YAML frontmatter validated against `PyYAML` & `sb_lint.py` rules (topics normalized to ASCII kebab-case max 5, quoted `@author`, `origin: mindvault`, ending with `## Relações`).
  - Optional AI Vision enrichment (`VISION_API_URL`, `VISION_API_KEY`, `VISION_MODEL` — OpenAI-compatible or Gemini; **off by default**).
- **Masonry Web Gallery (`web/`):**
  - Responsive 1–5 column masonry grid with lazy-loaded WebP thumbnails and dark/light themes.
  - Split detail modal: full-resolution image + color swatches alongside rendered/raw Markdown, inline note & tag editing (`PATCH`), **Copy .md**, source link, and delete (`DELETE`).

---

## 🏗️ Architecture & Data Flow

```text
Edge Extension (MV3)
  ├─ X.com Content Script ──▶ extracts tweet URL, @author, text (no network fetch)
  └─ Service Worker (background.ts)
       ├─ upgrades pbs.twimg.com -> name=orig (fallback 4096x4096 -> large)
       ├─ generates ~400px WebP thumb via OffscreenCanvas
       └─ POST /api/items (Bearer API_TOKEN)
             │
             ▼
Cloudflare Worker (mindvault-api)
  ├─ R2 Bucket (mindvault-media)
  │    ├─ x/YYYY-MM/<sha256_16>.<ext>  (or web/YYYY-MM/...)
  │    ├─ thumbs/YYYY-MM/<sha256_16>.webp
  │    └─ x/YYYY-MM/<sha256_16>.md     (self-contained Markdown mirror)
  ├─ D1 Database (mindvault-db)        (metadata, search, facets)
  └─ Second Brain Sync (optional, SB_MODE=off|github|gateway)
             ▲
             │ GET/PATCH/DELETE /api/items
             │
Masonry Web Gallery (Cloudflare Pages)
```

### Worker API Endpoints

| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Worker health check |
| `GET` | `/media/*` | Public | R2 fallback with `ETag` & strong `Cache-Control` |
| `POST` | `/api/items` | Bearer | Upload media (<= 10 MB) + thumb + `.md` to R2, upsert D1 (SHA-256 dedup) |
| `GET` | `/api/items` | Bearer | Free-text search (`q`) + filters (`tag`, `color`, `author`, `domain`, `type`, `source`, `page`, `limit`) |
| `GET` | `/api/facets` | Bearer | Aggregated counts for topics, authors, domains, and colors |
| `GET` | `/api/items/:id` | Bearer | Fetch single item |
| `PATCH` | `/api/items/:id` | Bearer | Edit title/note/topics across D1, R2 `.md`, and Second Brain |
| `DELETE` | `/api/items/:id` | Bearer | Remove item from D1 and delete R2 objects |

---

## 📦 Installation & Deployment

### 1. Cloudflare Backend (`worker/`)

```bash
cd worker
npm install

# 1. Enable R2 once in Cloudflare Dashboard -> R2 Object Storage -> Enable R2
# 2. Create the R2 bucket
npx wrangler r2 bucket create mindvault-media

# 3. Create the D1 database and copy its database_id into worker/wrangler.toml
npx wrangler d1 create mindvault-db
npx wrangler d1 migrations apply mindvault-db --remote

# 4. Configure required API_TOKEN secret (never commit tokens)
npx wrangler secret put API_TOKEN

# 5. Deploy Worker
npx wrangler deploy
```

> **Public Media URL:** Out of the box (`PUBLIC_MEDIA_BASE_URL = ""`), media is served via `https://<your-worker>.workers.dev/media/...`. To serve directly from R2, enable `r2.dev` or connect a Custom Domain (e.g. `media.example.com`) and set `PUBLIC_MEDIA_BASE_URL` in `worker/wrangler.toml`.

> **Production CORS:** Update `ALLOWED_ORIGINS` in `worker/wrangler.toml` with your Cloudflare Pages URL (e.g. `https://mindvault.pages.dev,chrome-extension://*`). For local `wrangler dev`, create `worker/.dev.vars` (gitignored) with `ALLOWED_ORIGINS=*` and `API_TOKEN=dev-token`.

### 2. Masonry Web Gallery (`web/` — Cloudflare Pages)

```bash
cd web
npm install
npm run build
npx wrangler pages deploy dist --project-name mindvault
```

On first visit, click **Settings (gear icon)**, enter your **Worker API URL** and **API Token** (saved only in browser `localStorage`), and click **Testar conexão**.

### 3. Microsoft Edge Extension (`extension/`)

1. Download the `mindvault-extension-v*.zip` from [GitHub Releases](https://github.com/dellanio/mind-vault/releases) and extract it (or build from source — `extension/dist/` is already included).
2. Open `edge://extensions` in Microsoft Edge and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted extension folder (or `extension/` from this repo).
4. Open the extension's **Options**, enter your **Worker API URL**, **API Token**, and optional **Web Gallery URL**, then click **Testar conexão** and save.

---

## ⚠️ Honest Limitations

- **Unpacked Extension Mode:** The extension is designed for self-hosted personal use via **Load unpacked** in `edge://extensions` (not published to the Microsoft Edge Add-ons Store).
- **One-Time R2 Activation:** Cloudflare requires enabling R2 once in the Dashboard before `wrangler r2 bucket create` succeeds (free tier still applies: 10 GB/month storage included).
- **X.com DOM Dependency:** Tweet context extraction relies on X.com `data-testid` attributes (`tweet`, `User-Name`, `tweetText`), which may need selector updates if X changes its markup.
- **Upload Cap & Optional Features:** Single-image uploads are capped at **10 MB** (HTTP 413 above that). AI Vision enrichment (`VISION_*`) and Second Brain synchronization (`SB_MODE`) ship **disabled by default** so nothing runs or incurs external API calls without explicit opt-in.

---

## 🔒 Security & Privacy Model

- **Zero Telemetry & Self-Hosted:** All data lives in your own Cloudflare R2 bucket and D1 database.
- **No Hardcoded Secrets:** Secrets are stored strictly in Cloudflare Worker Secrets (`wrangler secret put`) and local browser storage (`chrome.storage.local` / `localStorage`).
- **Constant-Time Auth & Strict CORS:** `API_TOKEN` is verified with `timingSafeEqual`, and production CORS restricts origins to your Pages domain and Edge extension origin.
- **Full Policy:** See [docs/PRIVACY.md](docs/PRIVACY.md) for both English and Portuguese details.

---

## 🛠️ Building & Automated Testing

```bash
# Install dependencies across all 3 modules
npm run install:all

# Run typecheck, ESLint, Vitest suites (19 tests), builds, and wrangler --dry-run
npm run verify
```

To also validate generated Markdown notes against `PyYAML` and Second Brain rules:

```bash
# Standalone (PyYAML + schema rules)
# Or set SECOND_BRAIN_ROOT=/path/to/second-brain to also run .github/scripts/sb_lint.py
python worker/tests/sb_lint_verify.py < sample.md
```

---

## 📄 License

This project is licensed under the **MIT License**. See [LICENSE](LICENSE) for details.
