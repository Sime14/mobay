#!/usr/bin/env node
// Finds a poster on TMDB for every IMDb film that doesn't have one yet.
//
//   npm run fetch-posters                 (TMDB_API_KEY in .env.local)
//   npm run fetch-posters -- --limit=500  (only the 500 best-known)
//
// Writes Data/tmdb/posters.json: { "<imdb id>": "/path.jpg" }, or "" when TMDB has
// no poster, so a second run only asks about films it hasn't seen.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'Data');
const OUT = process.env.POSTERS_FILE || path.join(DATA, 'tmdb', 'posters.json');
const BASE = process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3';
const KEY = (process.env.TMDB_API_KEY ?? '').trim();
const LIMIT = parseInt(process.argv.find(a => a.startsWith('--limit='))?.slice(8) ?? '', 10) || Infinity;
// TMDB allows about 40 requests a second; stay below it
const PER_SECOND = 35;
const WORKERS = 24;

if (!KEY) {
    console.error('Set TMDB_API_KEY in .env.local. Free keys: https://www.themoviedb.org/settings/api');
    process.exit(1);
}
// The long "API Read Access Token" goes in a header, the short "API Key" in the address
const isToken = KEY.length > 40;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let slot = 0;
async function lookUp(id, attempt = 1) {
    const now = Date.now();
    slot = Math.max(slot + 1000 / PER_SECOND, now);
    await sleep(slot - now);
    let response;
    try {
        response = await fetch(`${BASE}/find/${id}?external_source=imdb_id${isToken ? '' : `&api_key=${KEY}`}`, {
            headers: isToken ? { Authorization: `Bearer ${KEY}` } : {},
            signal: AbortSignal.timeout(20_000),
        });
    } catch {
        response = null;
    }
    if (response?.status === 401) throw new Error('TMDB refused the key. Check TMDB_API_KEY.');
    if (response?.status === 404) return '';
    if (!response?.ok) {
        if (attempt >= 5) return null; // Ask again on the next run
        await sleep((parseInt(response?.headers.get('retry-after') ?? '', 10) || 2 ** attempt) * 1000);
        return lookUp(id, attempt + 1);
    }
    const found = await response.json();
    return [...(found.movie_results ?? []), ...(found.tv_results ?? [])].find(r => r.poster_path)?.poster_path ?? '';
}

function votes(text = '') {
    const number = parseFloat(text.replace(/,/g, '')) || 0;
    return number * (/K$/i.test(text) ? 1e3 : /M$/i.test(text) ? 1e6 : 1);
}

const posters = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf-8')) : {};
const known = new Set(Object.keys(posters));
for (const title of JSON.parse(fs.readFileSync(path.join(DATA, 'tmdb', 'movies.json'), 'utf-8')).items) {
    if (title.poster) known.add(title.id);
}

const wanted = new Map();
for (const year of fs.readdirSync(DATA).filter(name => /^\d{4}$/.test(name))) {
    const file = path.join(DATA, year, `merged_movies_data_${year}.csv`);
    if (!fs.existsSync(file)) continue;
    for (const row of Papa.parse(fs.readFileSync(file, 'utf-8'), { header: true, skipEmptyLines: true }).data) {
        const id = row['Movie Link']?.match(/\/title\/(tt\d+)/)?.[1];
        if (id && row.description && !known.has(id)) wanted.set(id, votes(row.Votes));
    }
}
const queue = [...wanted].sort((a, b) => b[1] - a[1]).slice(0, LIMIT).map(([id]) => id);
console.log(`${queue.length.toLocaleString()} films to look up, about ${Math.ceil(queue.length / PER_SECOND / 60)} min`);

function save() {
    fs.writeFileSync(`${OUT}.tmp`, JSON.stringify(posters));
    fs.renameSync(`${OUT}.tmp`, OUT);
}

let next = 0;
let done = 0;
let found = 0;
let failed = 0;
async function worker() {
    while (next < queue.length) {
        const id = queue[next++];
        const poster = await lookUp(id);
        if (poster === null) failed++;
        else posters[id] = poster;
        if (poster) found++;
        if (++done % 2000 === 0) {
            save();
            console.log(`${done.toLocaleString()} / ${queue.length.toLocaleString()}, ${found.toLocaleString()} posters`);
        }
    }
}

try {
    await Promise.all(Array.from({ length: WORKERS }, worker));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    save();
    console.log(`Looked up ${done.toLocaleString()}: ${found.toLocaleString()} posters found, ${failed} to retry next time.`);
}
// Other workers may still be waiting on a request after a refused key
if (process.exitCode) process.exit();
