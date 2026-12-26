import type { Title, TitleType } from './types';

export const TYPE_LABELS: Record<TitleType, string> = { movie: 'Movie', series: 'Series', anime: 'Anime' };

// Format large numbers (e.g. 3000000 -> "3.0M")
export function formatNumber(num: number): string {
    if (num >= 1000000000) return `${(num / 1000000000).toFixed(1)}B`;
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toString();
}

export function titleHref(title: Pick<Title, 'id'>): string {
    return `/title/${encodeURIComponent(title.id)}`;
}

// Length for movies; seasons, episodes or format for series and anime
export function lengthLabel(title: Title): string {
    if (title.type === 'movie') return title.duration;
    if (title.seasons) return `${title.seasons} season${title.seasons === 1 ? '' : 's'}`;
    if (title.episodes && title.episodes > 1) return `${title.episodes} episodes`;
    return title.format ?? '';
}

// AniList counts members who added the anime to a list, not votes
export function votesLabel(title: Title): string {
    return `${formatNumber(title.votes)} ${title.id.startsWith('anilist-') ? 'fans' : 'votes'}`;
}
