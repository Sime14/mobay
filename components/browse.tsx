'use client';

import { useState, useEffect, useRef, type FormEvent } from 'react';
import { PosterWall } from '@/components/poster-wall';
import { ShelfRow } from '@/components/shelf-row';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TitleCard } from '@/components/title-card';
import type { FilterOptions, Shelf, Title, TitleType } from '@/lib/types';

interface SearchResponse {
  results: Title[];
  total: number;
  query: string;
}

interface DescribeResponse {
  results: Title[];
  mode: 'semantic' | 'keyword';
  understood: string[];
}

interface SearchState {
  query: string;
  type: '' | TitleType;
  genre: string;
  year: string;
  minRating: string;
  sortBy: string;
}

const PAGE_SIZE = 24;
// Titles in the first row of the widest grid; their posters load without waiting to scroll into view
const FIRST_ROW = 6;

const EMPTY_SEARCH: SearchState = {
  query: '',
  type: '',
  genre: '',
  year: '',
  minRating: '0',
  sortBy: 'relevance',
};

const TYPE_NAMES: Record<TitleType, string> = { movie: 'Movies', series: 'Series', anime: 'Anime' };

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Top picks' },
  { value: 'rating', label: 'Top rated' },
  { value: 'votes', label: 'Most popular' },
  { value: 'year', label: 'Newest' },
  { value: 'gross', label: 'Box office' },
];

const DESCRIBE_EXAMPLES = [
  'A slow, melancholic sci-fi about memory and loss',
  'Cozy anime to unwind with after a long day',
  'Twisty crime series where nobody can be trusted',
  'Funny heist movie with a great ensemble cast',
];

const POPULAR_GENRES = ['Action', 'Comedy', 'Drama', 'Horror', 'Sci-Fi', 'Romance', 'Thriller', 'Animation'];

// A heading for the results, e.g. "Top rated · Horror · Movies"
function describeSearch(search: SearchState): string {
  const query = search.query.trim();
  if (query) return `Results for “${query}”`;
  const parts = [SORT_OPTIONS.find(o => o.value === search.sortBy)?.label ?? 'Top picks'];
  if (search.genre) parts.push(search.genre);
  if (search.year) parts.push(search.year);
  if (search.type) parts.push(TYPE_NAMES[search.type]);
  return parts.join(' · ');
}

// Whether `search` is exactly what a quick link would run, so the link can show as selected
function matchesQuickLink(search: SearchState, overrides: Partial<SearchState>): boolean {
  const expected = { ...EMPTY_SEARCH, ...overrides };
  return (['query', 'genre', 'year', 'minRating', 'sortBy'] as const).every(key => search[key] === expected[key]);
}

// The search lives in the address bar, so it can be shared and Back works
function toUrl(search: SearchState): string {
  const params = new URLSearchParams();
  if (search.query.trim()) params.set('q', search.query.trim());
  if (search.type) params.set('type', search.type);
  if (search.genre) params.set('genre', search.genre);
  if (search.year) params.set('year', search.year);
  if (search.minRating !== '0') params.set('rating', search.minRating);
  if (search.sortBy !== 'relevance') params.set('sort', search.sortBy);
  const text = params.toString();
  return text ? `/?${text}` : '/';
}

function fromUrl(params: URLSearchParams): SearchState {
  const type = params.get('type') ?? '';
  const sortBy = params.get('sort') ?? '';
  const rating = params.get('rating') ?? '';
  return {
    query: params.get('q') ?? '',
    type: type in TYPE_NAMES ? (type as TitleType) : '',
    genre: params.get('genre') ?? '',
    year: params.get('year') ?? '',
    minRating: ['6', '7', '8', '9'].includes(rating) ? rating : '0',
    sortBy: SORT_OPTIONS.some(o => o.value === sortBy) ? sortBy : 'relevance',
  };
}

async function fetchTitles(search: SearchState, offset: number): Promise<SearchResponse> {
  const params = new URLSearchParams();
  if (search.query.trim()) params.set('query', search.query.trim());
  if (search.type) params.set('type', search.type);
  if (search.genre) params.set('genre', search.genre);
  if (search.year) params.set('year', search.year);
  if (search.minRating !== '0') params.set('minRating', search.minRating);
  if (search.sortBy !== 'relevance') params.set('sortBy', search.sortBy);
  params.set('limit', String(PAGE_SIZE));
  if (offset > 0) params.set('offset', String(offset));
  const response = await fetch(`/api/recommend?${params.toString()}`);
  if (!response.ok) throw new Error('Could not load titles. Please try again.');
  return response.json();
}

export function Browse({ shelves, wall, filters }: { shelves: Shelf[]; wall: Title[]; filters: Pick<FilterOptions, 'genres' | 'years' | 'totalMovies'> }) {
  // Filters as currently set in the search box and filter panel
  const [draft, setDraft] = useState<SearchState>(EMPTY_SEARCH);
  // The search whose results are on screen, or null on the front page
  const [shown, setShown] = useState<SearchState | null>(null);

  const [titles, setTitles] = useState<Title[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  // "Describe" mode: the text the user wrote, and what was understood from it
  const [description, setDescription] = useState('');
  const [described, setDescribed] = useState<{ text: string; mode: 'semantic' | 'keyword'; understood: string[] } | null>(null);
  // Only the latest search may update the results, even if an older one finishes later
  const latestRequest = useRef(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  const update = (changes: Partial<SearchState>) => setDraft(current => ({ ...current, ...changes }));

  const showHome = () => {
    latestRequest.current++;
    setDraft(EMPTY_SEARCH);
    setShown(null);
    setDescribed(null);
    setDescription('');
    setTitles([]);
    setError('');
    setLoading(false);
    setShowFilters(false);
  };

  // Runs `load` and shows its titles, unless a newer search has started meanwhile
  const show = async (load: () => Promise<{ titles: Title[]; total: number; described: typeof described }>) => {
    const requestId = ++latestRequest.current;
    setError('');
    setLoading(true);
    setLoadingMore(false);
    try {
      const next = await load();
      if (requestId !== latestRequest.current) return;
      setTitles(next.titles);
      setTotal(next.total);
      setDescribed(next.described);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setTitles([]);
      setTotal(0);
    }
    setLoading(false);
  };

  const runSearch = (next: SearchState, record = true) => {
    if (record) window.history.pushState(null, '', toUrl(next));
    setDraft(next);
    setShown(next);
    setDescribed(null);
    setDescription('');
    return show(async () => {
      const data = await fetchTitles(next, 0);
      return { titles: data.results, total: data.total, described: null };
    });
  };

  const runDescribe = (text: string, record = true) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (record) window.history.pushState(null, '', `/?ask=${encodeURIComponent(trimmed)}`);
    setDescription(trimmed);
    setDraft(EMPTY_SEARCH);
    setShown(EMPTY_SEARCH);
    setDescribed({ text: trimmed, mode: 'semantic', understood: [] });
    // The results start below the fold on a phone
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ block: 'start' }));
    return show(async () => {
      const response = await fetch('/api/describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });
      if (!response.ok) throw new Error('Could not find matches. Please try again.');
      const data: DescribeResponse = await response.json();
      return { titles: data.results, total: data.results.length, described: { text: trimmed, mode: data.mode, understood: data.understood } };
    });
  };

  const openUrl = () => {
    const params = new URLSearchParams(window.location.search);
    const ask = params.get('ask');
    const search = fromUrl(params);
    if (ask) runDescribe(ask.slice(0, 500), false);
    else if (toUrl(search) !== '/') runSearch(search, false);
    else showHome();
  };

  useEffect(() => {
    // Opens whatever the address asks for, on arrival and on Back/Forward
    if (window.location.search) openUrl();
    const onPopState = () => {
      if (window.location.pathname === '/') openUrl();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // openUrl only uses state setters and refs, which never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showMore = async () => {
    if (!shown) return;
    const requestId = latestRequest.current;
    setLoadingMore(true);
    try {
      const data = await fetchTitles(shown, titles.length);
      if (requestId !== latestRequest.current) return;
      setTitles(current => [...current, ...data.results]);
    } catch (err) {
      if (requestId === latestRequest.current) setError(err instanceof Error ? err.message : 'Something went wrong');
    }
    setLoadingMore(false);
  };

  const retry = () => (described ? runDescribe(described.text, false) : runSearch(shown ?? EMPTY_SEARCH, false));

  const handleDescribe = (e: FormEvent) => {
    e.preventDefault();
    runDescribe(description);
  };

  // Quick links start a fresh search, but stay within the selected tab
  const runQuickLink = (overrides: Partial<SearchState>) => {
    runSearch({ ...EMPTY_SEARCH, type: shown?.type ?? '', ...overrides });
  };

  // Switching tabs re-runs the search on screen for the new type
  const handleTypeChange = (type: '' | TitleType) => {
    const next = { ...(shown ?? EMPTY_SEARCH), type };
    if (toUrl(next) === '/') goHome();
    else runSearch(next);
  };

  const goHome = () => {
    if (window.location.search) window.history.pushState(null, '', '/');
    showHome();
    window.scrollTo({ top: 0 });
  };

  const activeFiltersCount = shown ? [shown.genre, shown.year, shown.minRating !== '0', shown.sortBy !== 'relevance'].filter(Boolean).length : 0;

  // Sorted newest first
  const latestYear = filters.years[0] ?? '';

  const quickLinks: { label: string; search: Partial<SearchState> }[] = [
    { label: 'Top rated', search: { sortBy: 'rating', minRating: '7' } },
    { label: 'Most popular', search: { sortBy: 'votes' } },
    { label: 'Box office', search: { sortBy: 'gross' } },
    ...(latestYear ? [{ label: 'New releases', search: { year: latestYear } }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader
        type={shown && !described ? shown.type : shown ? null : ''}
        query={draft.query}
        onQueryChange={query => update({ query })}
        onSearch={() => runSearch(draft)}
        onType={handleTypeChange}
        onHome={goHome}
      />

      <section className="hero">
        <PosterWall titles={wall} />
        <div className="hero-inner">
          <p className="hero-title">What do you feel like watching?</p>
          <p className="hero-sub">
            Say it in your own words. Mobay reads the plots of {filters.totalMovies.toLocaleString('en')} movies, series and anime to find it.
          </p>
        <form onSubmit={handleDescribe} className="describe">
          <label htmlFor="describe" className="sr-only">
            Describe what you want to watch
          </label>
          <textarea
            id="describe"
            value={description}
            onChange={e => setDescription(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                runDescribe(description);
              }
            }}
            maxLength={500}
            placeholder="e.g. a feel-good movie about friends road-tripping across Europe, nothing too old"
            className="describe-input"
          />
          <button type="submit" className="btn describe-button" disabled={(loading && described !== null) || !description.trim()}>
            {loading && described ? 'Finding…' : 'Find it'}
          </button>
        </form>
        <div className="hero-examples">
          {DESCRIBE_EXAMPLES.map(example => (
            <button key={example} type="button" className="chip" onClick={() => runDescribe(example)}>
              {example}
            </button>
          ))}
        </div>
        </div>
      </section>

      <main ref={resultsRef} className="results flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Quick links and genres */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {quickLinks.map(link => {
              const active = shown !== null && !described && matchesQuickLink(shown, link.search);
              return (
                <button
                  key={link.label}
                  type="button"
                  onClick={() => runQuickLink(link.search)}
                  aria-pressed={active}
                  className={`chip ${active ? 'active' : ''}`}
                >
                  {link.label}
                </button>
              );
            })}
            <span className="chip-divider" aria-hidden="true" />
            {POPULAR_GENRES.map(g => {
              const active = shown !== null && !described && matchesQuickLink(shown, { genre: g });
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => runQuickLink({ genre: g })}
                  aria-pressed={active}
                  className={`chip ${active ? 'active' : ''}`}
                >
                  {g}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            className={`chip flex-shrink-0 ${showFilters ? 'selected' : ''}`}
          >
            Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </button>
        </div>

        {showFilters && (
          <form
            className="panel mb-8"
            onSubmit={e => {
              e.preventDefault();
              runSearch(draft);
            }}
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="field">
                <span>Genre</span>
                <select value={draft.genre} onChange={e => update({ genre: e.target.value })}>
                  <option value="">Any genre</option>
                  {filters.genres.map(g => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Year</span>
                <select value={draft.year} onChange={e => update({ year: e.target.value })}>
                  <option value="">Any year</option>
                  {filters.years.map(y => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Rating</span>
                <select value={draft.minRating} onChange={e => update({ minRating: e.target.value })}>
                  <option value="0">Any rating</option>
                  {['6', '7', '8', '9'].map(r => (
                    <option key={r} value={r}>
                      {r}+
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Sort by</span>
                <select value={draft.sortBy} onChange={e => update({ sortBy: e.target.value })}>
                  {SORT_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => runSearch({ ...EMPTY_SEARCH, query: draft.query, type: draft.type })} className="btn-ghost">
                Reset
              </button>
              <button type="submit" className="btn">
                Apply
              </button>
            </div>
          </form>
        )}

        {!shown ? (
          shelves.map((shelf, i) => (
            <ShelfRow key={shelf.label} shelf={shelf} priority={i === 0} onMore={() => runSearch(fromUrl(new URLSearchParams(shelf.more)))} />
          ))
        ) : (
        <>
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h1 className="section-title truncate">{described ? 'Matches for your description' : describeSearch(shown)}</h1>
          {!loading && total > 0 && <span className="text-sm text-muted flex-shrink-0">{total.toLocaleString('en')} titles</span>}
        </div>

        {described && !loading && (described.mode === 'keyword' || described.understood.length > 0) && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted mb-5">
            {described.mode === 'keyword' ? 'Matched on the words you used.' : 'Understood:'}
            {described.mode === 'semantic' &&
              described.understood.map(item => (
                <span key={item} className="tag">
                  {item}
                </span>
              ))}
          </p>
        )}

        {error ? (
          <div className="py-24 text-center">
            <p className="text-main font-medium mb-2">{error}</p>
            <button type="button" onClick={retry} className="btn-ghost">
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="title-grid" aria-busy="true" aria-label="Loading titles">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i}>
                <div className="skeleton aspect-[2/3]" />
                <div className="skeleton h-3.5 mt-3 w-4/5" />
                <div className="skeleton h-3 mt-2 w-1/2" />
              </div>
            ))}
          </div>
        ) : titles.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-main font-medium mb-1">No titles found</p>
            <p className="text-muted text-sm mb-5">Try a different search or fewer filters.</p>
            <button type="button" onClick={goHome} className="btn-ghost">
              Back to top picks
            </button>
          </div>
        ) : (
          <>
            <div className="title-grid fade-in">
              {titles.map((title, i) => (
                <TitleCard
                  key={title.id}
                  title={title}
                  showType={!shown.type}
                  priority={i < FIRST_ROW}
                />
              ))}
            </div>
            {!described && titles.length < total && (
              <div className="mt-12 text-center">
                <button type="button" onClick={showMore} disabled={loadingMore} className="btn-ghost">
                  {loadingMore ? 'Loading…' : 'Show more'}
                </button>
              </div>
            )}
          </>
        )}
        </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
