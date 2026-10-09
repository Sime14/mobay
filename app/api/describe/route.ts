import { NextRequest, NextResponse } from 'next/server';
import { describeSearch } from '@/lib/describe';

const MAX_LENGTH = 500;

export async function POST(request: NextRequest) {
    let text = '';
    try {
        const body = await request.json();
        text = typeof body?.description === 'string' ? body.description.trim() : '';
    } catch {
        // Falls through to the validation below
    }
    if (!text) return NextResponse.json({ error: 'Describe what you want to watch' }, { status: 400 });

    try {
        return NextResponse.json(await describeSearch(text.slice(0, MAX_LENGTH)));
    } catch (error) {
        console.error('Describe error:', error);
        return NextResponse.json({ error: 'Failed to find titles' }, { status: 500 });
    }
}
