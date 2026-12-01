-- MindVault D1 Initial Schema

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL UNIQUE,
  short_hash TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'image', -- image | link | note | page
  source_kind TEXT NOT NULL DEFAULT 'web', -- x | web
  title TEXT NOT NULL,
  user_note TEXT NOT NULL DEFAULT '',
  tweet_text TEXT NOT NULL DEFAULT '',
  ai_description TEXT NOT NULL DEFAULT '',
  ocr_text TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL DEFAULT '',
  image_key TEXT NOT NULL DEFAULT '',
  thumb_key TEXT NOT NULL DEFAULT '',
  md_key TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  thumb_url TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  width INTEGER,
  height INTEGER,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  topics_json TEXT NOT NULL DEFAULT '[]',
  colors_json TEXT NOT NULL DEFAULT '[]',
  markdown_content TEXT NOT NULL DEFAULT '',
  github_path TEXT NOT NULL DEFAULT '',
  github_sha TEXT NOT NULL DEFAULT '',
  sb_sync_status TEXT NOT NULL DEFAULT 'pending',
  sb_sync_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_items_created_at ON items (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_source_kind ON items (source_kind);
CREATE INDEX IF NOT EXISTS idx_items_domain ON items (domain);
CREATE INDEX IF NOT EXISTS idx_items_author ON items (author);
CREATE INDEX IF NOT EXISTS idx_items_item_type ON items (item_type);
CREATE INDEX IF NOT EXISTS idx_items_short_hash ON items (short_hash);
