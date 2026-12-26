import fs from 'fs';
import path from 'path';
import { findTitle, loadCatalog, type IndexedTitle } from './catalog';
import { DIMENSIONS, MODEL_DIR, MODEL_ID } from './embedding-config';
import { parseIntent, type Intent } from './intent';
import type { Title } from './types';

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
    if (intent.avoid.length > 0 && title.genres.some(g => intent.avoid.includes(g))) return false;
    const year = parseInt(title.year);
    if (intent.yearFrom !== null && !(year >= intent.yearFrom)) return false;
    if (intent.yearTo !== null && !(year <= intent.yearTo)) return false;
    if (intent.minRating !== null && (title.rating === null || title.rating < intent.minRating)) return false;
    return true;
}

// Plots on the same subject score within about 0.1 of each other, so how well known and
// well liked a title is decides between them: 1M votes adds 0.15, 1K adds 0.075
function qualityBoost(title: Title, intent: Intent): number {
    const wanted = new Set(intent.genres);
    const genreHits = title.genres.filter(g => wanted.has(g)).length;
    // Hardly anyone has seen it: unreleased, or too obscure to recommend without a close match
    const unproven = title.rating === null || title.votes < 100 ? -0.06 : 0;
    return unproven + genreHits * 0.03 + ((title.rating ?? 5.5) - 6) * 0.015 + Math.log10(title.votes + 1) * 0.025;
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

// Titles whose plots are closest in meaning to this one. Only compares stored vectors,
// so it doesn't need the model.
export async function similarTitles(id: string, limit = 12): Promise<Title[]> {
    const index = await loadIndex();
    const row = index?.rows.get(id);
    const catalog = loadCatalog();
    const self = findTitle(id);
    if (!index || row === undefined || !self) return [];

    const own = index.vectors.subarray(row * DIMENSIONS, (row + 1) * DIMENSIONS);
    const genres = new Set(self.genres);
    const scored: { title: Title; score: number }[] = [];
    for (const { item: title } of catalog) {
        const other = index.rows.get(title.id);
        // A same-named remake or a double entry isn't a recommendation
        if (other === undefined || title.id === id || title.title === self.title) continue;
        let dot = 0;
        const offset = other * DIMENSIONS;
        for (let d = 0; d < DIMENSIONS; d++) dot += index.vectors[offset + d] * own[d];
        const shared = title.genres.filter(g => genres.has(g)).length;
        const score =
            dot / (127 * 127) +
            Math.min(shared, 4) * 0.02 +
            (title.type === self.type ? 0.03 : 0) +
            ((title.rating ?? 5.5) - 6) * 0.012 +
            Math.log10(title.votes + 1) * 0.015;
        scored.push({ title, score });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(s => s.title);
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
