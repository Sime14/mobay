import { useSyncExternalStore } from 'react';
import type { Title } from './types';

// Titles the visitor saved. Kept in their own browser, so there is no account and
// nothing is sent to the server.

const KEY = 'mobay-watchlist';
const EMPTY: Title[] = [];

let cached: Title[] = EMPTY;
let cachedText: string | null = null;
const listeners = new Set<() => void>();

function isTitle(value: unknown): value is Title {
    const title = value as Title | null;
    return typeof title?.id === 'string' && typeof title.title === 'string' && Array.isArray(title.genres) && Array.isArray(title.directors);
}

function read(): Title[] {
    let text: string | null = null;
    try {
        text = localStorage.getItem(KEY);
    } catch {
        // Storage can be blocked; keep what this visit has
        return cached;
    }
    // useSyncExternalStore needs the same array back until something changes
    if (text === cachedText) return cached;
    cachedText = text;
    try {
        const parsed: unknown = JSON.parse(text ?? '[]');
        cached = Array.isArray(parsed) ? parsed.filter(isTitle) : EMPTY;
    } catch {
        cached = EMPTY;
    }
    return cached;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    // Fires when another tab changes the list
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

export function useWatchlist(): Title[] {
    return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function toggleSaved(title: Title): void {
    const current = read();
    const next = current.some(t => t.id === title.id) ? current.filter(t => t.id !== title.id) : [title, ...current];
    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        cached = next;
    }
    listeners.forEach(listener => listener());
}
