// Builds the semantic index behind "describe what you want to watch".
//
//   npm run build-embeddings
//
// Embeds every title's genres and plot with a small local model and writes:
//   Data/embeddings/ids.json     title ids, in vector order
//   Data/embeddings/vectors.bin  one int8 vector per title (DIMENSIONS bytes each)
// The model itself is saved under Data/models/ so the deployed site never has to
// download it. Re-run this after `npm run update-data`, then commit Data/embeddings/.
//
// Needs Node 22.18 or later, which can import lib/catalog.ts directly.

import fs from 'node:fs';
import path from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { loadCatalog } from '../lib/catalog.ts';
import { DIMENSIONS, MODEL_ID, MODEL_DIR, embeddingText } from '../lib/embedding-config.ts';

const OUT_DIR = path.join(process.cwd(), 'Data', 'embeddings');
const BATCH = 32;

env.cacheDir = path.join(process.cwd(), MODEL_DIR);

const catalog = loadCatalog().map(c => c.item);
console.log(`Embedding ${catalog.length.toLocaleString()} titles with ${MODEL_ID}...`);

const extractor = await pipeline('feature-extraction', MODEL_ID, { dtype: 'q8' });

fs.mkdirSync(OUT_DIR, { recursive: true });
const vectors = new Int8Array(catalog.length * DIMENSIONS);
const started = Date.now();

for (let i = 0; i < catalog.length; i += BATCH) {
    const batch = catalog.slice(i, i + BATCH);
    const output = await extractor(batch.map(embeddingText), { pooling: 'mean', normalize: true });
    const data = output.data; // Float32Array, unit length per row
    for (let j = 0; j < batch.length * DIMENSIONS; j++) {
        // Unit vectors have components in [-1, 1]; keep 7 bits of each
        vectors[i * DIMENSIONS + j] = Math.max(-127, Math.min(127, Math.round(data[j] * 127)));
    }
    if ((i / BATCH) % 50 === 0) {
        const done = i + batch.length;
        const perSecond = done / ((Date.now() - started) / 1000);
        const minutesLeft = (catalog.length - done) / perSecond / 60;
        console.log(`${done.toLocaleString()} / ${catalog.length.toLocaleString()}  (~${minutesLeft.toFixed(1)} min left)`);
    }
}

// Write both files only once everything is done, so an interrupted run keeps the old index
fs.writeFileSync(path.join(OUT_DIR, 'vectors.bin'), vectors);
fs.writeFileSync(path.join(OUT_DIR, 'ids.json'), JSON.stringify(catalog.map(t => t.id)));
console.log(`Done in ${((Date.now() - started) / 60000).toFixed(1)} min. Wrote ${(vectors.length / 1e6).toFixed(1)} MB of vectors.`);
