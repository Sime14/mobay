import { filterOptions, searchTitles, type SearchOptions } from './search';
import type { FilterOptions, Shelf, Title } from './types';

const SHELF_SIZE = 18;

// Front page rows only show titles that have a poster
function pick(options: SearchOptions, keep: (title: Title) => boolean = () => true): Title[] {
    return searchTitles(options)
        .filter(title => title.poster && keep(title))
        .slice(0, SHELF_SIZE);
}

export function frontPage(): { shelves: Shelf[]; wall: Title[]; filters: Pick<FilterOptions, 'genres' | 'years' | 'totalMovies'> } {
    const { genres, years, totalMovies } = filterOptions();
    const recent = String(parseInt(years[0]) - 1);

    const shelves: Shelf[] = [
        { label: 'Top picks', more: 'sort=rating', titles: pick({ sortBy: 'rating' }) },
        { label: 'New movies', more: `type=movie&year=${years[0]}&sort=votes`, titles: pick({ type: 'movie', yearFrom: recent, sortBy: 'votes' }) },
        { label: 'Series to start', more: 'type=series&sort=rating', titles: pick({ type: 'series', sortBy: 'rating' }) },
        { label: 'Anime favourites', more: 'type=anime&sort=votes', titles: pick({ type: 'anime', sortBy: 'votes' }) },
        // Loved by the people who saw them, but not by millions
        { label: 'Hidden gems', more: '', titles: pick({ type: 'movie', sortBy: 'rating', minRating: 7.8 }, t => t.votes >= 5_000 && t.votes <= 60_000) },
        { label: 'Laugh out loud', more: 'genre=Comedy&type=movie&sort=votes', titles: pick({ type: 'movie', genre: 'Comedy', sortBy: 'votes', minRating: 7 }) },
    ].filter(shelf => shelf.titles.length >= 6);

    const wall = searchTitles({ sortBy: 'votes' })
        .filter(title => title.poster.includes('image.tmdb.org'))
        .slice(0, 40);

    return { shelves, wall, filters: { genres, years, totalMovies } };
}
