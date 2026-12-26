'use client';

import Link from 'next/link';
import type { MouseEvent } from 'react';
import { LogoMark } from '@/components/logo';
import { useWatchlist } from '@/lib/watchlist';
import type { TitleType } from '@/lib/types';

const TABS: { value: '' | TitleType; label: string }[] = [
  { value: '', label: 'Home' },
  { value: 'movie', label: 'Movies' },
  { value: 'series', label: 'Series' },
  { value: 'anime', label: 'Anime' },
];

interface Props {
  // Selected tab; null when none applies
  type?: '' | TitleType | null;
  watchlist?: boolean;
  // The front page searches in place. Other pages leave these out and the
  // header's plain links and form open the front page instead.
  query?: string;
  onQueryChange?: (query: string) => void;
  onSearch?: () => void;
  onType?: (type: '' | TitleType) => void;
  onHome?: () => void;
}

// Runs the action in place on a plain click, but still lets people open the link in a new tab
function inPlace(event: MouseEvent, action?: () => void) {
  if (!action || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action();
}

export function SiteHeader({ type = null, watchlist = false, query, onQueryChange, onSearch, onType, onHome }: Props) {
  const saved = useWatchlist().length;

  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light');
    } catch {
      // Storage can be blocked; the theme still changes for this visit
    }
  };

  return (
    <header className="site-header">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center gap-x-8 gap-y-2">
        <Link href="/" className="wordmark" onClick={e => inPlace(e, onHome)}>
          <LogoMark className="wordmark-icon" />
          Mobay
        </Link>

        <nav aria-label="Browse" className="order-last w-full md:order-none md:w-auto flex gap-4 sm:gap-6 overflow-x-auto no-scrollbar">
          {TABS.map(tab => (
            <Link
              key={tab.label}
              href={tab.value ? `/?type=${tab.value}` : '/'}
              onClick={e => inPlace(e, onType && (() => onType(tab.value)))}
              aria-current={type === tab.value ? 'page' : undefined}
              className={`nav-tab ${type === tab.value ? 'active' : ''}`}
            >
              {tab.label}
            </Link>
          ))}
          <Link href="/watchlist" aria-current={watchlist ? 'page' : undefined} className={`nav-tab ${watchlist ? 'active' : ''}`}>
            Watchlist{saved > 0 && <span className="nav-count">{saved}</span>}
          </Link>
        </nav>

        <form
          action="/"
          role="search"
          className="flex-1 min-w-0 md:max-w-md md:ml-auto"
          onSubmit={e => {
            if (!onSearch) return;
            e.preventDefault();
            onSearch();
          }}
        >
          <label htmlFor="search" className="sr-only">
            Search
          </label>
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              id="search"
              name="q"
              type="search"
              {...(onQueryChange ? { value: query, onChange: e => onQueryChange(e.target.value) } : {})}
              placeholder="Search titles, people or plots"
              className="search-input"
              autoComplete="off"
              maxLength={200}
            />
          </div>
        </form>

        {/* Which icon shows is decided in CSS, from the theme set before the first paint */}
        <button type="button" onClick={toggleTheme} className="icon-button" aria-label="Switch between light and dark">
          <svg className="w-5 h-5 theme-sun" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <svg className="w-5 h-5 theme-moon" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
        </button>
      </div>
    </header>
  );
}
