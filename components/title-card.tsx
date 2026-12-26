'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { WatchlistButton } from '@/components/watchlist-button';
import { TYPE_LABELS, lengthLabel, titleHref, votesLabel } from '@/lib/format';
import type { Title } from '@/lib/types';

// TMDB serves every poster at several widths. The data stores w342, so offer w185 too
// (a third of the bytes) and let the browser pick by card width and screen density.
export function posterSrcSet(url: string): string | undefined {
  const match = url.match(/^(https:\/\/image\.tmdb\.org\/t\/p\/)w342(\/.+)$/);
  return match ? `${match[1]}w185${match[2]} 185w, ${url} 342w` : undefined;
}

// Card width at each grid breakpoint (see .title-grid), so the browser can choose a size
const POSTER_SIZES = '(min-width: 1280px) 185px, (min-width: 1024px) 18vw, (min-width: 768px) 22vw, (min-width: 640px) 29vw, 47vw';

// A steady colour per title for covers without a poster
function placeholderHue(title: Title): number {
  let hash = 0;
  for (const char of title.genres[0] ?? title.title) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

// `priority` is for posters that are on screen at first, which shouldn't wait to be lazy-loaded
export function Poster({ title, priority }: { title: Title; priority: boolean }) {
  const [failed, setFailed] = useState(false);

  if (title.poster && !failed) {
    const srcSet = posterSrcSet(title.poster);
    return (
      // A plain img: the posters come straight from TMDB/AniList's image CDNs, and next/image
      // can't pick between the CDN's own sizes
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={title.poster}
        srcSet={srcSet}
        sizes={srcSet ? POSTER_SIZES : undefined}
        alt=""
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className="poster-placeholder" style={{ '--hue': placeholderHue(title) } as CSSProperties} aria-hidden="true">
      {title.genres[0] && <span className="poster-placeholder-genre">{title.genres[0]}</span>}
      <span className="poster-placeholder-title">{title.title}</span>
      <span className="poster-placeholder-year">{title.year}</span>
    </div>
  );
}

export function TitleCard({ title, showType = true, priority = false }: { title: Title; showType?: boolean; priority?: boolean }) {
  const detail = lengthLabel(title);
  const meta = [title.year, showType && title.type !== 'movie' ? TYPE_LABELS[title.type] : '', detail].filter(Boolean);
  const credits = title.directors.length > 0 ? title.directors : (title.studios ?? []);

  return (
    <article className="title-card">
      <div className="title-poster">
        <Poster title={title} priority={priority} />
        {(title.description || title.genres.length > 0) && (
          <div className="title-overlay" aria-hidden="true">
            {title.genres.length > 0 && <p className="overlay-genres">{title.genres.slice(0, 3).join(' · ')}</p>}
            {title.description && <p className="overlay-description">{title.description}</p>}
            {credits.length > 0 && <p className="overlay-credits">{credits.slice(0, 2).join(', ')}</p>}
            {title.votes > 0 && (
              <p className="overlay-credits">
                {votesLabel(title)}
              </p>
            )}
          </div>
        )}
      </div>
      <WatchlistButton title={title} compact />
      <h3 className="title-name">
        {/* The link covers the whole card, so the save button can sit beside it rather than inside it */}
        <Link href={titleHref(title)} prefetch={false} className="title-link">
          {title.title}
        </Link>
      </h3>
      <p className="title-meta">
        {title.rating !== null && (
          <span className="title-rating">
            <span aria-hidden="true">★</span> {title.rating.toFixed(1)}
          </span>
        )}
        <span className="truncate">{meta.join(' · ')}</span>
      </p>
    </article>
  );
}
