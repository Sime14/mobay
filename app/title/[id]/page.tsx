import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShelfRow } from '@/components/shelf-row';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Poster } from '@/components/title-card';
import { WatchlistButton } from '@/components/watchlist-button';
import { findTitle } from '@/lib/catalog';
import { similarTitles } from '@/lib/describe';
import { TYPE_LABELS, formatNumber, lengthLabel, votesLabel } from '@/lib/format';

type Props = { params: Promise<{ id: string }> };

// Each page is made on its first visit, then served from the cache
export const revalidate = false;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const title = findTitle(decodeURIComponent((await params).id));
  if (!title) return { title: 'Not found | Mobay' };
  const name = `${title.title} (${title.year})`;
  const description = title.description.slice(0, 160);
  return {
    title: `${name} | Mobay`,
    description,
    openGraph: { title: name, description, images: title.poster ? [title.poster] : undefined },
  };
}

export default async function TitlePage({ params }: Props) {
  const id = decodeURIComponent((await params).id);
  const title = findTitle(id);
  if (!title) notFound();
  const similar = await similarTitles(id, 18);

  const facts: [string, string][] = [
    [title.type === 'movie' ? 'Director' : title.directors.length > 0 ? 'Created by' : '', title.directors.join(', ')],
    ['Studio', (title.studios ?? []).join(', ')],
    ['Cast', title.stars.slice(0, 8).join(', ')],
    ['Language', title.languages.slice(0, 4).join(', ')],
    ['Rated', title.mpa],
    ['Box office', title.grossWorldwide > 0 ? `$${formatNumber(title.grossWorldwide)} worldwide` : ''],
    ['Status', title.status ?? ''],
  ];
  const source = title.link.includes('imdb.com') ? 'IMDb' : title.link.includes('anilist') ? 'AniList' : 'TMDB';

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 w-full">
        <div className="detail">
          {title.poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={title.poster} alt="" className="detail-backdrop" aria-hidden="true" />
          )}
          <div className="detail-inner">
            <div className="title-poster detail-poster">
              <Poster title={title} priority />
            </div>
            <div className="min-w-0">
              <p className="detail-kind">{[TYPE_LABELS[title.type], title.year, lengthLabel(title)].filter(Boolean).join(' · ')}</p>
              <h1 className="detail-title">{title.title}</h1>
              {title.altTitle && title.altTitle !== title.title && <p className="text-muted mt-1">{title.altTitle}</p>}
              {title.rating !== null && (
                <p className="detail-rating">
                  <span aria-hidden="true">★</span> {title.rating.toFixed(1)}
                  {title.votes > 0 && <small>{votesLabel(title)}</small>}
                </p>
              )}
              <p className="detail-plot">{title.description}</p>
              <div className="flex flex-wrap gap-2 mt-5">
                {title.genres.slice(0, 6).map(genre => (
                  <Link key={genre} href={`/?genre=${encodeURIComponent(genre)}`} prefetch={false} className="chip">
                    {genre}
                  </Link>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 mt-6">
                <WatchlistButton title={title} />
                {title.link && (
                  <a href={title.link} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                    View on {source}
                  </a>
                )}
              </div>
              <dl className="detail-facts">
                {facts
                  .filter(([label, value]) => label && value)
                  .map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          </div>
        </div>
        {similar.length > 0 && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <ShelfRow shelf={{ label: 'More like this', more: '', titles: similar }} />
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
