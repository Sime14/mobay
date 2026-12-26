'use client';

import Link from 'next/link';
import { TitleCard } from '@/components/title-card';
import { useWatchlist } from '@/lib/watchlist';

export function WatchlistGrid() {
  const titles = useWatchlist();
  if (titles.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="text-main font-medium mb-1">Nothing saved yet</p>
        <p className="text-muted text-sm mb-5">Tap the bookmark on any title to keep it here. The list stays on this device.</p>
        <Link href="/" className="btn-ghost">
          Find something to watch
        </Link>
      </div>
    );
  }
  return (
    <div className="title-grid">
      {titles.map(title => (
        <TitleCard key={title.id} title={title} />
      ))}
    </div>
  );
}
