import type { CSSProperties } from 'react';
import type { Title } from '@/lib/types';

const COLUMNS = 8;

// Slowly drifting columns of posters behind the front page's question. Decoration only.
export function PosterWall({ titles }: { titles: Title[] }) {
  const perColumn = Math.floor(titles.length / COLUMNS);
  if (perColumn < 2) return null;
  return (
    <div className="wall" aria-hidden="true">
      <div className="wall-columns">
        {Array.from({ length: COLUMNS }, (_, c) => {
          const column = titles.slice(c * perColumn, (c + 1) * perColumn);
          return (
            <div key={c} className="wall-column" style={{ '--drift': `${70 + ((c * 17) % 40)}s` } as CSSProperties}>
              {/* Twice, so the drift can loop without a jump */}
              {[...column, ...column].map((title, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={title.poster.replace('/w342/', '/w185/')} alt="" decoding="async" fetchPriority="low" />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
