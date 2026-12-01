import { ExternalLink, FileText } from 'lucide-react';
import type { MindVaultItem } from '../types';

interface MasonryGridProps {
  items: MindVaultItem[];
  onSelect: (item: MindVaultItem) => void;
  onSelectTopic: (topic: string) => void;
  onSelectAuthor: (author: string) => void;
}

export function MasonryGrid({
  items,
  onSelect,
  onSelectTopic,
  onSelectAuthor,
}: MasonryGridProps) {
  return (
    <div className="mv-masonry" role="list">
      {items.map((item) => {
        const previewSrc = item.thumb_url || item.image_url;
        const aspectRatio =
          item.width && item.height ? `${item.width} / ${item.height}` : undefined;

        return (
          <article
            key={item.id}
            role="listitem"
            className="mv-card"
            onClick={() => onSelect(item)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(item);
              }
            }}
          >
            {previewSrc ? (
              <div className="mv-card-media" style={aspectRatio ? { aspectRatio } : undefined}>
                <img
                  src={previewSrc}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                />
                {item.source_kind === 'x' && (
                  <span className="mv-card-badge">X</span>
                )}
              </div>
            ) : (
              <div className="mv-card-text-hero">
                <FileText size={18} className="mv-text-hero-icon" />
                <p>{item.user_note || item.tweet_text || item.title}</p>
              </div>
            )}

            <div className="mv-card-body">
              <h3 className="mv-card-title">{item.title}</h3>

              {(item.user_note || item.tweet_text) && previewSrc && (
                <p className="mv-card-excerpt">
                  {item.user_note || item.tweet_text}
                </p>
              )}

              <div className="mv-card-meta">
                {item.author && (
                  <button
                    type="button"
                    className="mv-inline-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAuthor(item.author);
                    }}
                  >
                    {item.author}
                  </button>
                )}
                {item.domain && <span>{item.domain}</span>}
                {item.source_url && (
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mv-source-anchor"
                    onClick={(e) => e.stopPropagation()}
                    title="Abrir fonte original"
                  >
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>

              {item.topics.length > 0 && (
                <div className="mv-card-tags">
                  {item.topics.slice(0, 4).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="mv-tag-mini"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTopic(tag);
                      }}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
