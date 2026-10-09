import type { Title } from './types';

// Shared by scripts/build-embeddings.mjs and lib/describe.ts, which must agree on
// the model and on the text each title is embedded as

export const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const DIMENSIONS = 384;
// Where the model files are kept, relative to the project root
export const MODEL_DIR = 'Data/models';

// Plot first, since that is what viewers describe. The model reads about 256 words.
export function embeddingText(title: Title): string {
    const genres = title.genres.slice(0, 4).join(', ');
    return `${title.title}. ${genres ? `${genres}. ` : ''}${title.description}`.slice(0, 1200);
}
