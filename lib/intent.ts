import type { TitleType } from './types';

// Turns the filters hidden in a free-text description into real ones: "series",
// "after 2010", "90s", "rated 8+", "not scary"

export interface Intent {
    type: TitleType | null;
    yearFrom: number | null;
    yearTo: number | null;
    minRating: number | null;
    genres: string[];
    // Genres the description rules out ("not scary")
    avoid: string[];
    understood: string[];
}

// Words people use for a genre, beyond the genre's own name
const GENRE_ALIASES: Record<string, string> = {
    scary: 'Horror',
    creepy: 'Horror',
    funny: 'Comedy',
    hilarious: 'Comedy',
    'sci fi': 'Sci-Fi',
    scifi: 'Sci-Fi',
    'science fiction': 'Sci-Fi',
    'love story': 'Romance',
    romantic: 'Romance',
    detective: 'Mystery',
    heist: 'Crime',
    gangster: 'Crime',
    spy: 'Action',
    'martial arts': 'Action',
    cartoon: 'Animation',
    war: 'War',
    superhero: 'Action',
};

export function parseIntent(text: string, genres: string[]): Intent {
    // Phrases that contain a filter word but don't ask for that filter
    const lower = text
        .toLowerCase()
        .replace(/\bnew (york|orleans|zealand|jersey|mexico|england|delhi|life|home|job|world|school|town|city|baby)\b/g, '$1')
        .replace(/\bbest (friends?|man|men|mates?)\b/g, '$1')
        .replace(/\b(show me|shows? (?:how|that|what|why)|(?:talk|game|tv|reality|talent|magic|variety) show host)\b/g, ' ');
    // "not scary", "no romance", "nothing violent": the genre is unwanted
    const negated = (word: string) => new RegExp(`\\b(?:not|no|without|isn't|nothing|never)(?: (?:too|very|a|an|any|so|really))* ${word}\\b`).test(lower);
    const intent: Intent = { type: null, yearFrom: null, yearTo: null, minRating: null, genres: [], avoid: [], understood: [] };
    const thisYear = new Date().getFullYear();

    if (/\b(anime|manga)\b/.test(lower)) intent.type = 'anime';
    else if (/\b(series|tv shows?|shows?|sitcoms?|miniseries|seasons?|episodes?)\b/.test(lower)) intent.type = 'series';
    else if (/\b(movies?|films?|flicks?)\b/.test(lower)) intent.type = 'movie';
    if (intent.type) intent.understood.push({ movie: 'Movies', series: 'Series', anime: 'Anime' }[intent.type]);

    // Decades: "90s", "1990s", "the eighties" is left to the embedding
    const decade = lower.match(/\b(?:(19|20)(\d)0|(\d)0)'?s\b/);
    const after = lower.match(/\b(?:after|since|newer than|from)\s+(?:the\s+year\s+)?((?:19|20)\d{2})\b/);
    const before = lower.match(/\b(?:before|older than|until|prior to)\s+((?:19|20)\d{2})\b/);
    const inYear = lower.match(/\b(?:in|from|released in)\s+((?:19|20)\d{2})\b/);
    if (decade) {
        const start = decade[1] ? parseInt(`${decade[1]}${decade[2]}0`) : parseInt(decade[3]) >= 3 ? 1900 + parseInt(decade[3]) * 10 : 2000 + parseInt(decade[3]) * 10;
        intent.yearFrom = start;
        intent.yearTo = start + 9;
        intent.understood.push(`${start}s`);
    } else if (before) {
        intent.yearTo = parseInt(before[1]) - 1;
        intent.understood.push(`Before ${before[1]}`);
    } else if (after && /\b(after|since|newer than)\b/.test(after[0])) {
        intent.yearFrom = parseInt(after[1]);
        intent.understood.push(`After ${after[1]}`);
    } else if (inYear) {
        intent.yearFrom = intent.yearTo = parseInt(inYear[1]);
        intent.understood.push(inYear[1]);
    } else if (/\b(recent|latest|brand new|modern|nothing too old|not too old|new)\b/.test(lower)) {
        intent.yearFrom = thisYear - 10;
        intent.understood.push('Recent');
    } else if (/\b(old school|old-school|vintage|golden age)\b/.test(lower)) {
        intent.yearTo = 1985;
        intent.understood.push('Before 1986');
    }

    const rated = lower.match(/\b(\d(?:\.\d)?)\s*\+|\brated\s+(?:above|over|at least)?\s*(\d(?:\.\d)?)\b|\b(?:above|over|at least)\s+(\d(?:\.\d)?)\s+(?:stars?|rating)/);
    const ratedValue = rated ? parseFloat(rated[1] ?? rated[2] ?? rated[3]) : NaN;
    if (Number.isFinite(ratedValue) && ratedValue >= 1 && ratedValue <= 10) {
        intent.minRating = ratedValue;
    } else if (/\b(highly rated|well rated|well-rated|acclaimed|critically|award[- ]winning|masterpiece|top rated|best)\b/.test(lower)) {
        intent.minRating = 7;
    }
    if (intent.minRating) intent.understood.push(`${intent.minRating}+ rated`);

    // Genres named outright or by a common word; these boost rather than filter
    const found = new Set<string>();
    const unwanted = new Set<string>();
    for (const genre of genres) {
        if (new RegExp(`(?<![\\p{L}\\p{N}])${genre.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(lower)) (negated(genre.toLowerCase()) ? unwanted : found).add(genre);
    }
    for (const [word, genre] of Object.entries(GENRE_ALIASES)) {
        if (genres.includes(genre) && new RegExp(`\\b${word}\\b`).test(lower)) (negated(word) ? unwanted : found).add(genre);
    }
    for (const genre of unwanted) found.delete(genre);
    intent.avoid = [...unwanted];
    intent.genres = [...found].slice(0, 3);
    intent.understood.push(...intent.genres, ...intent.avoid.map(g => `No ${g.toLowerCase()}`));
    intent.understood = [...new Set(intent.understood)];

    return intent;
}
