export type ItemType = 'image' | 'link' | 'note' | 'page';
export type SourceKind = 'x' | 'web';

export interface MindVaultItem {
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

export interface FacetBucket {
  value: string;
  count: number;
}

export interface FacetsResponse {
  topics: FacetBucket[];
  authors: FacetBucket[];
  domains: FacetBucket[];
  colors: FacetBucket[];
  total: number;
}

export interface FilterState {
  q: string;
  tag: string;
  author: string;
  domain: string;
  color: string;
  type: '' | ItemType;
  source: '' | SourceKind;
}

export interface GalleryConfig {
  apiUrl: string;
  apiToken: string;
}
