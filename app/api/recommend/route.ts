import { NextRequest, NextResponse } from 'next/server';
import { filterOptions, searchTitles } from '@/lib/search';

const MAX_LIMIT = 100;

// The catalog only changes with a deployment, which also clears the CDN's cache
const CACHE = { 'Cache-Control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800' };

function toNumber(value: string | null, fallback: number): number {
    const parsed = parseFloat(value ?? '');
    return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: NextRequest) {
    const params = request.nextUrl.searchParams;
    const text = (name: string) => (params.get(name) ?? '').slice(0, 200);

    try {
        if (params.get('getFilters') === 'true') return NextResponse.json(filterOptions(), { headers: CACHE });

        const limit = Math.min(Math.max(Math.trunc(toNumber(params.get('limit'), 20)), 1), MAX_LIMIT);
        const offset = Math.max(Math.trunc(toNumber(params.get('offset'), 0)), 0);
        const query = text('query').trim();
        const results = searchTitles({
            query,
            type: text('type'),
            genre: text('genre'),
            year: text('year'),
            yearFrom: text('yearFrom'),
            yearTo: text('yearTo'),
            minRating: toNumber(params.get('minRating'), 0),
            maxRating: toNumber(params.get('maxRating'), 10),
            sortBy: text('sortBy') || 'relevance',
            language: text('language'),
            mpa: text('mpa'),
        });

        return NextResponse.json({ results: results.slice(offset, offset + limit), total: results.length, query }, { headers: CACHE });
    } catch (error) {
        console.error('Search error:', error);
        return NextResponse.json({ error: 'Failed to search titles' }, { status: 500 });
    }
}
