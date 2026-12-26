'use client';

import Link from 'next/link';
import { useRef, type MouseEvent } from 'react';
import { TitleCard } from '@/components/title-card';
import type { Shelf } from '@/lib/types';

// One sideways-scrolling row of titles
export function ShelfRow({ shelf, priority = false, onMore }: { shelf: Shelf; priority?: boolean; onMore?: () => void }) {
  const row = useRef<HTMLDivElement>(null);

  const scroll = (direction: 1 | -1) => row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.85, behavior: 'smooth' });

  const openMore = (event: MouseEvent) => {
    if (!onMore || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onMore();
    window.scrollTo({ top: 0 });
  };

  return (
    <section className="shelf" aria-label={shelf.label}>
      <div className="shelf-head">
        <h2 className="section-title">{shelf.label}</h2>
        {shelf.more && (
          <Link href={`/?${shelf.more}`} onClick={openMore} className="shelf-more" aria-label={`See all: ${shelf.label}`}>
            See all
          </Link>
        )}
        <div className="shelf-arrows">
          <button type="button" onClick={() => scroll(-1)} aria-label={`Scroll ${shelf.label} back`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label={`Scroll ${shelf.label} forward`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
      <div ref={row} className="shelf-row no-scrollbar">
        {shelf.titles.map((title, i) => (
          <TitleCard key={title.id} title={title} priority={priority && i < 6} />
        ))}
      </div>
    </section>
  );
}
