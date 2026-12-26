import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(execFile);

test('looks up missing posters, retries a hiccup and carries on where it stopped', async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobay-'));
    const out = path.join(dir, 'posters.json');
    const asked = [];
    const server = http.createServer((request, response) => {
        const id = request.url.match(/\/find\/(tt\d+)/)[1];
        asked.push(id);
        if (asked.length === 1) return response.writeHead(429, { 'retry-after': '1' }).end();
        response.end(JSON.stringify({ movie_results: [{ poster_path: `/${id}.jpg` }] }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
        server.close();
        fs.rmSync(dir, { recursive: true });
    });
    const env = { ...process.env, TMDB_API_KEY: 'test', POSTERS_FILE: out, TMDB_BASE_URL: `http://127.0.0.1:${server.address().port}` };

    await run('node', ['scripts/fetch-posters.mjs', '--limit=5'], { env });
    const first = JSON.parse(fs.readFileSync(out, 'utf-8'));
    assert.equal(Object.keys(first).length, 5);
    for (const [id, poster] of Object.entries(first)) assert.equal(poster, `/${id}.jpg`);
    assert.equal(asked.length, 6);

    await run('node', ['scripts/fetch-posters.mjs', '--limit=5'], { env });
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(out, 'utf-8'))).length, 10);
});
