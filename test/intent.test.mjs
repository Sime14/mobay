import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from './load-ts.mjs';

const { parseIntent } = await loadTs('../lib/intent.ts');

const GENRES = ['Action', 'Animation', 'Comedy', 'Crime', 'Drama', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'War'];
const parse = text => parseIntent(text, GENRES);

test('reads the type, years and rating out of a sentence', () => {
    assert.equal(parse('cozy anime to unwind with').type, 'anime');
    assert.equal(parse('a crime series').type, 'series');
    assert.equal(parse('a funny film').type, 'movie');
    assert.deepEqual([parse('90s action').yearFrom, parse('90s action').yearTo], [1990, 1999]);
    assert.equal(parse('thrillers after 2010').yearFrom, 2010);
    assert.equal(parse('dramas before 1980').yearTo, 1979);
    assert.equal(parse('something rated 8+').minRating, 8);
});

test('names genres directly or by a common word', () => {
    assert.deepEqual(parse('a funny heist movie').genres.sort(), ['Comedy', 'Crime']);
    assert.deepEqual(parse('a scary sci-fi').genres.sort(), ['Horror', 'Sci-Fi']);
});

test('leaves out genres the description rules out', () => {
    const intent = parse('a ghost story, not too scary, no romance');
    assert.deepEqual(intent.avoid.sort(), ['Horror', 'Romance']);
    assert.deepEqual(intent.genres, []);
});

test('does not mistake ordinary words for filters', () => {
    assert.equal(parse('two best friends on a road trip').minRating, null);
    assert.equal(parse('a love story set in New York').yearFrom, null);
    assert.equal(parse('show me something about chess').type, null);
    assert.deepEqual(parse('a warm story about a reward').genres, []);
});
