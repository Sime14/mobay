'use client';

import { toggleSaved, useWatchlist } from '@/lib/watchlist';
import type { Title } from '@/lib/types';

export function WatchlistButton({ title, compact = false }: { title: Title; compact?: boolean }) {
  const saved = useWatchlist().some(t => t.id === title.id);
  return (
    <button
      type="button"
      onClick={() => toggleSaved(title)}
      aria-pressed={saved}
      aria-label={compact ? `${title.title}: watchlist` : undefined}
      className={compact ? `save-button ${saved ? 'saved' : ''}` : saved ? 'btn-ghost with-icon' : 'btn with-icon'}
    >
      <svg viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 4h12v16l-6-4.5L6 20z" />
      </svg>
      {!compact && (saved ? 'In your watchlist' : 'Add to watchlist')}
    </button>
  );
}
