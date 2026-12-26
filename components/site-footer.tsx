import { LogoMark } from '@/components/logo';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:justify-between gap-4 text-sm text-muted">
        <p className="wordmark">
          <LogoMark className="wordmark-icon" />
          Mobay
        </p>
        <p className="sm:max-w-sm sm:text-right">
          Data from IMDb, TMDB and AniList. This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </footer>
  );
}
