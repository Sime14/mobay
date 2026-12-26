# Mobay

Search movies, TV series and anime by title, person, genre or plot, or describe what you feel like watching ("a cozy series about friends running a restaurant") and get matching titles. Built with Next.js.

- **Describe it:** free-text search that matches on meaning, with filters read out of the sentence ("not scary", "after 2010", "rated 8+")
- **Title pages:** plot, cast, rating and "More like this", picked by comparing plots
- **Watchlist:** saved in the visitor's own browser, no account needed
- **Links that work:** every search is in the address bar, so it can be shared and Back returns to it

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Run the checks with `npm test` and `npm run lint`.

## Data

The `/api/recommend` route combines the following sources:

| Source | Location | Contents |
| --- | --- | --- |
| IMDb scrape | `Data/<year>/merged_movies_data_<year>.csv` | About 60,000 movies from 1920 to early 2025. Only the `merged_*` files are read. |
| [TMDB](https://www.themoviedb.org/) | `Data/tmdb/movies.json`, `Data/tmdb/series.json` | Movies and TV series with posters, cast and crew |
| [AniList](https://anilist.co/) | `Data/anilist/anime.json` | Anime series with posters, studios and scores |

The JSON files are optional; the app works with the CSVs alone.

TMDB movies that are already in the CSVs, matched by IMDb id, are merged rather than duplicated. The merge adds the poster and keeps IMDb's rating and vote count.

Japanese animation is listed under **Anime**. Anime films come from the CSVs and TMDB. Anime series come from AniList, so TMDB's copies of them are skipped.

### Refreshing the data

```bash
TMDB_API_KEY=<your key> npm run update-data
```

- Get a free TMDB key at <https://www.themoviedb.org/settings/api>. Either the "API Key" or the "API Read Access Token" works.
- AniList needs no key. Refresh only anime with `npm run update-data -- --only=anime`.
- By default the script fetches:
  - the 100 most-voted movies of every year since 1920
  - the 1,000 most-voted series, plus what's popular this year
  - the 3,000 most popular anime
- A full run makes about 12,000 TMDB requests and 60 AniList requests, so expect it to take several minutes.
- See the top of `scripts/update-data.mjs` for options, such as `--from-year=2024` for recent movies only.
- Each catalog is written only once it has downloaded completely, so a failed run keeps the previous files.
- Behind an HTTP proxy, add `NODE_USE_ENV_PROXY=1` (Node 22.21 or later), because Node's built-in `fetch` ignores `HTTPS_PROXY` otherwise.

### Posters for the older films

`npm run update-data` only gets the most-voted films of each year. `npm run fetch-posters` looks up the poster of every other film by its IMDb id and writes `Data/tmdb/posters.json`. It reads `TMDB_API_KEY` from `.env.local`, starts with the best-known films, saves as it goes and carries on where it stopped.

After refreshing, commit the files in `Data/tmdb/` and `Data/anilist/` so the deployed site serves them.

This product uses the TMDB API but is not endorsed or certified by TMDB.


## Describe what you want to watch

The box at the top of the page takes a free-text description and matches it against plot summaries by meaning. It needs no API key: a small embedding model (`Xenova/all-MiniLM-L6-v2`, about 23 MB) runs on the server, in `/api/describe`.

- `Data/models/` holds the model, so the deployed site never downloads it.
- `Data/embeddings/` holds one vector per title (about 25 MB).
- Words like "series", "after 2010", "80s" or "rated 7+" become filters.
- The first search after the server starts takes a few seconds while the model loads; later ones take well under a second.
- The model's runtime is listed by hand in `next.config.ts`, because the build can't see that it's needed. Without it the live site falls back to matching words.
- If the vectors are missing, it falls back to matching the words you typed.

After `npm run update-data`, rebuild the vectors and commit them:

```bash
npm run build-embeddings
```

This takes about 25 minutes for 66,000 titles. It only needs a normal Node server (or Vercel); a static-only host can't run it.
