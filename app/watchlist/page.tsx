import type { Metadata } from 'next';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { WatchlistGrid } from '@/components/watchlist-grid';

export const metadata: Metadata = { title: 'Your watchlist | Mobay' };

export default function WatchlistPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader watchlist />
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="section-title mb-6">Your watchlist</h1>
        <WatchlistGrid />
      </main>
      <SiteFooter />
    </div>
  );
}
