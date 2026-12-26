import Link from 'next/link';
import { SiteHeader } from '@/components/site-header';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="py-28 px-4 text-center">
        <h1 className="section-title mb-2">That title isn&rsquo;t here</h1>
        <p className="text-muted mb-6">The link may be old, or mistyped.</p>
        <Link href="/" className="btn-ghost">
          Back to Mobay
        </Link>
      </main>
    </>
  );
}
