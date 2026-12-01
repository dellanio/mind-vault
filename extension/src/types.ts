export type CaptureType = 'image' | 'link' | 'note' | 'page';

export interface ExtensionSettings {
  apiUrl: string;
  apiToken: string;
  galleryUrl: string;
  secondBrainWebhookUrl: string;
  secondBrainWebhookToken: string;
}

export interface PendingCapture {
  id: string;
  item_type: CaptureType;
  source_kind: 'x' | 'web';
  title: string;
  source_url: string;
  image_url: string;
  image_fallbacks: string[];
  author: string;
  author_name: string;
  tweet_text: string;
  user_note: string;
  topics: string[];
  captured_at: string;
}

export interface TweetContext {
  source_url: string;
  author: string;
  author_name: string;
  tweet_text: string;
  image_url: string;
  image_fallbacks: string[];
}

export interface SavedItemSummary {
  id: string;
  title: string;
  user_note: string;
  tweet_text: string;
  author: string;
  source_url: string;
  domain: string;
  image_url: string;
  thumb_url: string;
  topics: string[];
  colors: string[];
  created_at: string;
  sb_sync_status: string;
}
