import { useMemo, useState } from 'react';
import {
  contour,
  formatScore,
  topGenres,
  type Derived,
  type FilmRating,
  type OverallShape,
  type ScaleId,
} from '../lib/rating';

/**
 * Artistry against enjoyment, one dot per rating.
 *
 * Three genres carry a colour and no more. A scatter puts every colour beside
 * every other, and past three the hues stop being reliably distinguishable —
 * for a colourblind reader first, and then for everyone. The rest share a
 * neutral, which is honest about what the plot can actually tell you.
 */

/** Validated against this panel's surface for every pair, in this order. */
const GENRE_HUES = ['#338ced', '#e76624', '#00a888'];
/**
 * Neither of the two states below is a genre, so neither gets a hue — and
 * two greys side by side are two greys. They are told apart by shape: a
 * square for a genre outside the top three, a faded circle for a rating made
 * from memory, where the genre is deliberately not shown at all.
 */
const NEUTRAL = '#9aa3b2';

export type PlotMode = 'percentile' | 'raw';

interface Point {
  id: string;
  title: string;
  x: number;
  y: number;
  colour: string;
  series: string;
  shape: 'circle' | 'square';
  faded: boolean;
  provisional: boolean;
  overall: number;
  artistry: number;
  enjoyment: number;
}

const BOX = { w: 420, h: 420, pad: 34 };

export function RatingPlot({
  ratings,
  derived,
  shape,
  scale,
  mode,
  onModeChange,
  onSelect,
  selectedId,
}: {
  ratings: FilmRating[];
  derived: Map<string, Derived>;
  shape: OverallShape;
  scale: ScaleId;
  mode: PlotMode;
  onModeChange: (m: PlotMode) => void;
  onSelect: (id: string) => void;
  selectedId: string | null;
}) {
  const [hover, setHover] = useState<string | null>(null);

  const genres = useMemo(() => topGenres(ratings, GENRE_HUES.length), [ratings]);

  const { points, xMid, yMid, lo, hi } = useMemo(() => {
    const pts: Point[] = [];
    for (const r of ratings) {
      const d = derived.get(r.id);
      if (!d) continue;
      const slot = r.genre && !r.fromMemory ? genres.indexOf(r.genre) : -1;
      const colour = slot >= 0 ? GENRE_HUES[slot] : NEUTRAL;
      const series = r.fromMemory ? 'From memory' : slot >= 0 ? (r.genre as string) : 'Other';
      pts.push({
        id: r.id,
        title: r.title,
        x: mode === 'percentile' ? (d.artistryPercentile ?? 50) : d.artistry,
        y: mode === 'percentile' ? (d.enjoymentPercentile ?? 50) : d.enjoyment,
        colour,
        series,
        shape: r.fromMemory || slot >= 0 ? 'circle' : 'square',
        faded: Boolean(r.fromMemory),
        provisional: d.provisional,
        overall: d.overall,
        artistry: d.artistry,
        enjoyment: d.enjoyment,
      });
    }
    const range = mode === 'percentile' ? { lo: 0, hi: 100 } : { lo: 1, hi: 10 };
    return {
      points: pts,
      lo: range.lo,
      hi: range.hi,
      // 5.5 rather than the library median: it is the middle of the scale the
      // score is worked out on, so the quadrants mean the same thing on the
      // first film as on the hundredth, and the crosshair is where 50 falls.
      xMid: mode === 'percentile' ? 50 : 5.5,
      yMid: mode === 'percentile' ? 50 : 5.5,
    };
  }, [ratings, derived, genres, mode]);

  const sx = (v: number) => BOX.pad + ((v - lo) / (hi - lo)) * (BOX.w - 2 * BOX.pad);
  const sy = (v: number) => BOX.h - BOX.pad - ((v - lo) / (hi - lo)) * (BOX.h - 2 * BOX.pad);

  // Bands are the overall score's contours, and the score is worked out on
  // the 1–10 scale, so they are only the truth in that view.
  const showBands = mode === 'raw';
  const toAxisX = (u: number) => (mode === 'percentile' ? 50 + u * 50 : 5.5 + u * 4.5);

  const bands = useMemo(() => {
    if (!showBands) return [];
    return [20, 40, 60, 80].map((level) => ({
      level,
      d: contour(level, shape)
        .map((p, i) => `${i ? 'L' : 'M'}${sx(toAxisX(p.u)).toFixed(1)} ${sy(toAxisX(p.v)).toFixed(1)}`)
        .join(' '),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showBands, shape, mode, lo, hi]);

  const active = points.find((p) => p.id === (hover ?? selectedId)) ?? null;

  if (points.length === 0) {
    return (
      <div className="panel">
        <h2>The plot</h2>
        <div className="empty">Rate a film and it appears here.</div>
      </div>
    );
  }

  const legend = [
    ...genres.map((g, i) => ({ label: g, colour: GENRE_HUES[i], shape: 'circle' as const, faded: false })),
    ...(points.some((p) => p.series === 'Other')
      ? [{ label: 'Other genre', colour: NEUTRAL, shape: 'square' as const, faded: false }]
      : []),
    ...(points.some((p) => p.series === 'From memory')
      ? [{ label: 'From memory', colour: NEUTRAL, shape: 'circle' as const, faded: true }]
      : []),
  ];

  return (
    <div className="panel">
      <div className="row spread">
        <h2 style={{ marginBottom: 0 }}>
          The plot
          <span className="sub">{points.length} rated</span>
        </h2>
        <div className="seg">
          {(['raw', 'percentile'] as PlotMode[]).map((m) => (
            <button key={m} aria-selected={mode === m} onClick={() => onModeChange(m)}>
              {m === 'percentile' ? 'Ranked' : 'Scores'}
            </button>
          ))}
        </div>
      </div>

      <div className="plot-wrap">
        <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} className="plot" role="img" aria-label="Artistry against enjoyment">
          <rect x={BOX.pad} y={BOX.pad} width={BOX.w - 2 * BOX.pad} height={BOX.h - 2 * BOX.pad} className="plot-face" />

          {bands.map((b) => (
            <path key={b.level} d={b.d} className="plot-band" />
          ))}

          <line x1={sx(xMid)} y1={BOX.pad} x2={sx(xMid)} y2={BOX.h - BOX.pad} className="plot-mid" />
          <line x1={BOX.pad} y1={sy(yMid)} x2={BOX.w - BOX.pad} y2={sy(yMid)} className="plot-mid" />

          <text x={BOX.w - BOX.pad} y={BOX.pad - 6} className="plot-quad" textAnchor="end">Loved and excellent</text>
          <text x={BOX.pad + 4} y={BOX.pad - 6} className="plot-quad">Guilty pleasures</text>
          <text x={BOX.w - BOX.pad} y={BOX.h - BOX.pad + 13} className="plot-quad" textAnchor="end">Admired, not enjoyed</text>
          <text x={BOX.pad + 4} y={BOX.h - BOX.pad + 13} className="plot-quad">Misses</text>

          {points.map((p) => {
            const r = p.id === (hover ?? selectedId) ? 7.5 : 5.5;
            const common = {
              fill: p.provisional ? 'var(--panel)' : p.colour,
              stroke: p.provisional ? p.colour : 'var(--panel)',
              strokeWidth: 2,
              opacity: p.faded ? 0.5 : 1,
              className: 'plot-dot',
              onMouseEnter: () => setHover(p.id),
              onMouseLeave: () => setHover(null),
              onClick: () => onSelect(p.id),
            };
            const label = <title>{`${p.title} — ${formatScore(p.overall, scale)}`}</title>;
            return p.shape === 'square' ? (
              <rect key={p.id} x={sx(p.x) - r} y={sy(p.y) - r} width={r * 2} height={r * 2} rx={2} {...common}>
                {label}
              </rect>
            ) : (
              <circle key={p.id} cx={sx(p.x)} cy={sy(p.y)} r={r} {...common}>
                {label}
              </circle>
            );
          })}

          <text x={BOX.w / 2} y={BOX.h - 8} className="plot-axis" textAnchor="middle">
            Artistry {mode === 'percentile' ? '(rank in your library)' : '(1–10)'} →
          </text>
          <text x={12} y={BOX.h / 2} className="plot-axis" textAnchor="middle" transform={`rotate(-90 12 ${BOX.h / 2})`}>
            Enjoyment {mode === 'percentile' ? '(rank in your library)' : '(1–10)'} →
          </text>
        </svg>

        {active && (
          <div className="plot-tip" role="status">
            <strong>{active.title}</strong>
            <span className="muted small">
              Artistry {active.artistry.toFixed(1)} · Enjoyment {active.enjoyment.toFixed(1)} ·{' '}
              <strong>{formatScore(active.overall, scale)}</strong>
              {active.provisional && ' · provisional'}
            </span>
          </div>
        )}
      </div>

      <div className="plot-legend small">
        {legend.map((l) => (
          <span key={l.label}>
            <i
              className={`swatch ${l.shape}`}
              style={{ background: l.colour, opacity: l.faded ? 0.5 : 1 }}
            />{' '}
            {l.label}
          </span>
        ))}
        {points.some((p) => p.provisional) && (
          <span>
            <i className="swatch circle hollow" /> Provisional — staying power not scored
          </span>
        )}
      </div>

      {!showBands && (
        <p className="small muted" style={{ marginBottom: 0 }}>
          Band lines are hidden here: this view ranks films against each other, while the overall
          score is worked out on the 1–10 scale. Switch to Scores to see the real contours.
        </p>
      )}
    </div>
  );
}
