export type ItemType = 'image' | 'link' | 'note' | 'page';
export type SourceKind = 'x' | 'web';

export interface Env {
  MEDIA_BUCKET: R2Bucket;
  DB: D1Database;
  API_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
  PUBLIC_MEDIA_BASE_URL?: string;
  SB_MODE?: string;
  SB_GATEWAY_URL?: string;
  SB_GATEWAY_TOKEN?: string;
  GITHUB_TOKEN?: string;
  GITHUB_OWNER?: string;
  GITHUB_REPO?: string;
  GITHUB_BRANCH?: string;
  GITHUB_INBOX_DIR?: string;
  SECOND_BRAIN_INDEX_NOTE?: string;
  SECOND_BRAIN_WEBHOOK_URL?: string;
  SECOND_BRAIN_WEBHOOK_TOKEN?: string;
  VISION_API_URL?: string;
  VISION_API_KEY?: string;
  VISION_MODEL?: string;
}

export interface ItemRow {
  id: string;
  sha256: string;
  short_hash: string;
  item_type: ItemType;
  source_kind: SourceKind;
  title: string;
  user_note: string;
  tweet_text: string;
  ai_description: string;
  ocr_text: string;
  author: string;
  author_name: string;
  source_url: string;
  domain: string;
  image_key: string;
  thumb_key: string;
  md_key: string;
  image_url: string;
  thumb_url: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  size_bytes: number;
  topics_json: string;
  colors_json: string;
  markdown_content: string;
  github_path: string;
  github_sha: string;
  sb_sync_status: string;
  sb_sync_error: string;
  created_at: string;
  updated_at: string;
}

export interface ItemDTO {
  id: string;
  sha256: string;
  short_hash: string;
  item_type: ItemType;
  source_kind: SourceKind;
  title: string;
  user_note: string;
  tweet_text: string;
  ai_description: string;
  ocr_text: string;
  author: string;
  author_name: string;
  source_url: string;
  domain: string;
  image_key: string;
  thumb_key: string;
  md_key: string;
  image_url: string;
  thumb_url: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  size_bytes: number;
  topics: string[];
  colors: string[];
  markdown_content: string;
  github_path: string;
  github_sha: string;
  sb_sync_status: string;
  sb_sync_error: string;
  created_at: string;
  updated_at: string;
}

export interface VisionAnalysis {
  title: string;
  description: string;
  ocr_text: string;
  colors: string[];
  topics: string[];
}

export interface SecondBrainSyncResult {
  mode: 'off' | 'github' | 'gateway';
  githubStatus: 'synced' | 'failed' | 'skipped';
  githubPath: string;
  githubSha: string;
  githubError: string;
  gatewayStatus: 'synced' | 'failed' | 'skipped';
  gatewayError: string;
  webhookStatus: 'synced' | 'failed' | 'skipped';
  webhookError: string;
}
