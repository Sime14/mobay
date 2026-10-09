import fs from 'fs';
import path from 'path';
import { loadCatalog, type IndexedTitle } from './catalog';
import { DIMENSIONS, MODEL_DIR, MODEL_ID } from './embedding-config';
import type { Title, TitleType } from './types';

// Finds titles from a free-text description ("a slow, sad sci-fi about memory, nothing
// too old"). The description is embedded with a small local model and compared with
// the plot vectors built by `npm run build-embeddings`, so it matches on meaning
// rather than on shared words. Phrases like "series", "after 2010" or "8+" become
// filters. If the vectors or the model are missing, it falls back to matching words.

const RESULTS = 24;
const EMBEDDINGS_DIR = path.join(process.cwd(), 'Data', 'embeddings');

export interface DescribeResult {
    results: Title[];
    // "semantic" when matched by meaning, "keyword" when the fallback was used
    mode: 'semantic' | 'keyword';
    // What was understood from the description, e.g. ["Series", "After 2010"]
    understood: string[];
}

interface Intent {
    type: TitleType | null;
    yearFrom: number | null;
    yearTo: number | null;
    minRating: number | null;
    genres: string[];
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

function parseIntent(text: string, genres: string[]): Intent {
    const lower = text.toLowerCase();
    const intent: Intent = { type: null, yearFrom: null, yearTo: null, minRating: null, genres: [], understood: [] };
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
    for (const genre of genres) {
        if (new RegExp(`(?<![\\p{L}\\p{N}])${genre.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(lower)) found.add(genre);
    }
    for (const [word, genre] of Object.entries(GENRE_ALIASES)) {
        if (lower.includes(word) && genres.includes(genre)) found.add(genre);
    }
    intent.genres = [...found].slice(0, 3);
    intent.understood.push(...intent.genres);
    intent.understood = [...new Set(intent.understood)];

    return intent;
}

// --- Semantic index ---------------------------------------------------------

interface Index {
    vectors: Int8Array;
    // Row in `vectors` for each title id
    rows: Map<string, number>;
}

let indexPromise: Promise<Index | null> | null = null;

function loadIndex(): Promise<Index | null> {
    indexPromise ??= (async () => {
        try {
            const bin = fs.readFileSync(path.join(EMBEDDINGS_DIR, 'vectors.bin'));
            const ids: string[] = JSON.parse(fs.readFileSync(path.join(EMBEDDINGS_DIR, 'ids.json'), 'utf-8'));
            // Copy into an aligned buffer; a Buffer from readFileSync may sit at an odd offset
            const vectors = new Int8Array(bin.byteLength);
            vectors.set(bin);
            if (vectors.length !== ids.length * DIMENSIONS) throw new Error('vectors.bin and ids.json disagree');
            return { vectors, rows: new Map(ids.map((id, row) => [id, row])) };
        } catch (error) {
            console.warn('Describe: no semantic index, using keyword matching. Run `npm run build-embeddings`.', error instanceof Error ? error.message : '');
            return null;
        }
    })();
    return indexPromise;
}

type Embedder = (text: string, options: { pooling: 'mean'; normalize: boolean }) => Promise<{ data: Float32Array }>;
let embedderPromise: Promise<Embedder> | null = null;

function loadEmbedder(): Promise<Embedder> {
    embedderPromise ??= (async () => {
        const { env, pipeline } = await import('@huggingface/transformers');
        env.cacheDir = path.join(process.cwd(), MODEL_DIR);
        // The model is shipped with the site; never fetch it while serving a visitor
        env.allowRemoteModels = false;
        return (await pipeline('feature-extraction', MODEL_ID, { dtype: 'q8' })) as unknown as Embedder;
    })();
    // Let a failed load be retried by the next request
    embedderPromise.catch(() => {
        embedderPromise = null;
    });
    return embedderPromise;
}

// --- Ranking ----------------------------------------------------------------

function passesFilters(title: Title, intent: Intent): boolean {
    if (intent.type && title.type !== intent.type) return false;
    const year = parseInt(title.year);
    if (intent.yearFrom !== null && !(year >= intent.yearFrom)) return false;
    if (intent.yearTo !== null && !(year <= intent.yearTo)) return false;
    if (intent.minRating !== null && (title.rating === null || title.rating < intent.minRating)) return false;
    return true;
}

// Small nudges so that, between equally good matches, well-liked and well-known titles come first
function qualityBoost(title: Title, intent: Intent): number {
    const wanted = new Set(intent.genres);
    const genreHits = title.genres.filter(g => wanted.has(g)).length;
    return genreHits * 0.04 + ((title.rating ?? 6) - 6) * 0.008 + Math.log10(title.votes + 1) * 0.006;
}

function rankSemantic(catalog: IndexedTitle[], index: Index, query: Float32Array, intent: Intent): Title[] {
    const scored: { title: Title; score: number }[] = [];
    for (const { item: title } of catalog) {
        const row = index.rows.get(title.id);
        if (row === undefined || !passesFilters(title, intent)) continue;

        let dot = 0;
        const offset = row * DIMENSIONS;
        for (let d = 0; d < DIMENSIONS; d++) dot += index.vectors[offset + d] * query[d];
        scored.push({ title, score: dot / 127 + qualityBoost(title, intent) });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, RESULTS).map(s => s.title);
}

const STOP_WORDS = new Set([
    'the', 'and', 'for', 'with', 'from', 'about', 'into', 'that', 'this', 'what', 'want', 'watch', 'something',
    'like', 'some', 'where', 'who', 'are', 'was', 'but', 'not', 'too', 'very', 'movie', 'movies', 'film', 'films',
    'show', 'shows', 'series', 'anime', 'have', 'has', 'there', 'their', 'they', 'them', 'his', 'her',
]);

// Fallback when the semantic index is unavailable: count the description's words in each plot
function rankKeywords(catalog: IndexedTitle[], text: string, intent: Intent): Title[] {
    const words = [...new Set((text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).filter(w => w.length > 2 && !STOP_WORDS.has(w)))];
    const patterns = words.map(w => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu'));

    const scored: { title: Title; score: number }[] = [];
    for (const { item: title, searchTitle } of catalog) {
        if (!passesFilters(title, intent)) continue;
        let matched = 0;
        for (const pattern of patterns) {
            if (pattern.test(title.description) || pattern.test(searchTitle)) matched++;
        }
        if (matched === 0) continue;
        scored.push({ title, score: matched + qualityBoost(title, intent) * 10 });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, RESULTS).map(s => s.title);
}

export async function describeSearch(text: string): Promise<DescribeResult> {
    const catalog = loadCatalog();
    const genres = [...new Set(catalog.flatMap(c => c.item.genres))];
    let intent = parseIntent(text, genres);

    const index = await loadIndex();
    if (index) {
        try {
            const embedder = await loadEmbedder();
            const query = (await embedder(text, { pooling: 'mean', normalize: true })).data;

            let results = rankSemantic(catalog, index, query, intent);
            // Too few matches means the filters were too strict, so keep only the type
            if (results.length < 8 && (intent.yearFrom !== null || intent.yearTo !== null || intent.minRating !== null)) {
                intent = { ...intent, yearFrom: null, yearTo: null, minRating: null, understood: intent.understood.slice(0, 1) };
                results = rankSemantic(catalog, index, query, intent);
            }
            return { results, mode: 'semantic', understood: intent.understood };
        } catch (error) {
            console.error('Describe: semantic search failed, using keyword matching:', error instanceof Error ? error.message : error);
        }
    }

    return { results: rankKeywords(catalog, text, intent), mode: 'keyword', understood: intent.understood };
}
