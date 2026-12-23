import { useEffect, useMemo, useRef, useState } from 'react';
import type { Config, Person, Watch } from '../lib/types';
import { loadCatalog, newId } from '../lib/store';
import { loadRatings } from '../lib/ratings';
import { Picker } from './Picker';
import { RatingForm } from './RatingForm';
import { RatingPlot, type PlotMode } from './RatingPlot';
import { Stars } from './Stars';
import {
  DEFAULT_SHAPE,
  SCALES,
  blankRating,
  deriveAll,
  awaitingRewatch,
  driftCheck,
  formatScore,
  PEAK_MAX,
  PEAK_MIN,
  floorForATopAxis,
  type FilmRating,
  type OverallShape,
  type ScaleId,
} from '../lib/rating';
import type { PickOption } from '../lib/pickOptions';

const SCALE_KEY = 'movies.ratingScale';
const readScale = (): ScaleId => {
  try {
    const v = localStorage.getItem(SCALE_KEY);
    return v === 'ten' || v === 'stars' ? v : 'hundred';
  } catch {
    return 'hundred';
  }
};

const yearFromMovieId = (id: string | null) => {
  const m = id ? /-(\d{4})$/.exec(id) : null;
  return m ? Number(m[1]) : null;
};

const daysSince = (iso: string) =>
  Math.floor((Date.now() - new Date(`${iso}T00:00:00Z`).getTime()) / 86_400_000);

/** Every distinct film in the history, solo viewings included. */
function watchedFilms(watches: Watch[]) {
  const out = new Map<string, { filmId: string; title: string; movieId: string | null }>();
  for (const w of watches) {
    const filmId = w.movieId ?? w.id;
    if (!out.has(filmId)) out.set(filmId, { filmId, title: w.title, movieId: w.movieId });
  }
  return [...out.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export function Ratings({
  whoami,
  config,
  watches,
  canEdit,
  busy,
  onSaveRating,
  onDeleteRating,
  onSaveConfig,
}: {
  whoami: Person | null;
  config: Config;
  watches: Watch[];
  canEdit: boolean;
  busy: boolean;
  onSaveRating: (r: FilmRating) => Promise<boolean>;
  onDeleteRating: (r: FilmRating) => Promise<boolean>;
  onSaveConfig: (c: Config) => Promise<boolean>;
}) {
  const [ratings, setRatings] = useState<FilmRating[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<FilmRating | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [scale, setScale] = useState<ScaleId>(readScale);
  const [mode, setMode] = useState<PlotMode>('raw');
  const [showShape, setShowShape] = useState(false);
  const genreCache = useRef(new Map<number, Map<string, { genre: string | null; year: number | null }>>());

  const shape: OverallShape = config.ratingShape ?? DEFAULT_SHAPE;

  useEffect(() => {
    if (!whoami) return;
    let live = true;
    setRatings(null);
    loadRatings(whoami)
      .then((rs) => live && setRatings(rs))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [whoami, busy]);

  useEffect(() => {
    try {
      localStorage.setItem(SCALE_KEY, scale);
    } catch {
      // A browser that refuses storage still gets the toggle, just not the memory of it.
    }
  }, [scale]);

  const list = ratings ?? [];
  const derived = useMemo(() => deriveAll(list, shape), [list, shape]);
  const drift = useMemo(() => driftCheck(list), [list]);
  const rewatch = useMemo(() => awaitingRewatch(list), [list]);
  const rated = new Set(list.map((r) => r.filmId));

  const unrated = useMemo<PickOption[]>(
    () =>
      watchedFilms(watches)
        .filter((f) => !rated.has(f.filmId))
        .map((f) => ({ key: f.filmId, label: f.title })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watches, ratings]
  );

  const due = list.filter((r) => r.stayingPower == null && daysSince(r.ratedAt) >= 7);

  /** The film's genre, so the plot can colour it without loading a catalog. */
  async function lookUp(movieId: string | null): Promise<{ genre: string | null; year: number | null }> {
    const year = yearFromMovieId(movieId);
    if (!movieId || !year) return { genre: null, year: null };
    if (!genreCache.current.has(year)) {
      try {
        const catalog = await loadCatalog(year);
        genreCache.current.set(
          year,
          new Map(catalog.map((m) => [m.id, { genre: m.genres?.[0] ?? null, year: m.computedYear ?? year }]))
        );
      } catch {
        genreCache.current.set(year, new Map());
      }
    }
    return genreCache.current.get(year)?.get(movieId) ?? { genre: null, year };
  }

  async function startRating(filmId: string) {
    const film = watchedFilms(watches).find((f) => f.filmId === filmId);
    if (!film) return;
    const { genre, year } = await lookUp(film.movieId);
    setDraft(blankRating(newId('r'), { filmId, title: film.title, filmYear: year, genre }));
    setSelected(null);
  }

  if (!whoami) {
    return (
      <div className="panel">
        <h2>Ratings</h2>
        <div className="banner warn" style={{ marginBottom: 0 }}>
          Say who you are under Settings first — ratings are yours, kept on your own shelf.
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel">
        <h2>Ratings</h2>
        <div className="banner error" style={{ marginBottom: 0 }}>{error}</div>
      </div>
    );
  }

  if (!ratings) {
    return (
      <div className="panel">
        <div className="empty">Loading your ratings…</div>
      </div>
    );
  }

  const byOverall = [...list].sort(
    (a, b) => (derived.get(b.id)?.overall ?? 0) - (derived.get(a.id)?.overall ?? 0)
  );

  return (
    <>
      <div className="panel">
        <div className="row spread">
          <h2 style={{ marginBottom: 0 }}>
            Ratings
            <span className="sub">
              {config.people[whoami]} · {list.length} rated
            </span>
          </h2>
          <div className="seg">
            {SCALES.map((s) => (
              <button key={s.id} aria-selected={scale === s.id} onClick={() => setScale(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {canEdit && (
          <div className="row" style={{ marginTop: 10 }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <Picker
                options={unrated}
                value=""
                onType={() => {}}
                onPick={(o) => startRating(o.key)}
                placeholder="Rate a film you have watched"
              />
            </div>
          </div>
        )}


        {rewatch.length > 0 && (
          <div className="banner" style={{ marginTop: 10, marginBottom: 0 }}>
            {rewatch.length} {rewatch.length === 1 ? 'rating is' : 'ratings are'} from memory and
            still a ballpark — {rewatch.slice(0, 3).map((r) => r.title).join(', ')}
            {rewatch.length > 3 && ` and ${rewatch.length - 3} more`}.
          </div>
        )}

        {drift.drifting && (
          <div className="banner warn" style={{ marginTop: 10, marginBottom: 0 }}>
            Your averages are running high — artistry {drift.artistry.toFixed(1)}, enjoyment{' '}
            {drift.enjoyment.toFixed(1)}. Nothing rescales for you, so the 1–10 scale only means what
            you make it mean. Worth checking a recent score against a film you know is a 5.
          </div>
        )}

        {due.length > 0 && (
          <div className="banner" style={{ marginTop: 10, marginBottom: 0 }}>
            A week has passed on {due.length} {due.length === 1 ? 'film' : 'films'} — staying power is
            waiting on {due.slice(0, 3).map((r) => r.title).join(', ')}
            {due.length > 3 && ` and ${due.length - 3} more`}.
          </div>
        )}
      </div>

      {list.length > 0 && (
        <RatingPlot
          ratings={list}
          derived={derived}
          shape={shape}
          scale={scale}
          mode={mode}
          onModeChange={setMode}
          onSelect={(id) => {
            setSelected(id);
            setDraft(list.find((r) => r.id === id) ?? null);
          }}
          selectedId={selected}
        />
      )}

      {draft && (
        <RatingForm
          rating={draft}
          library={list}
          onChange={setDraft}
          scale={scale}
          canEdit={canEdit}
          busy={busy}
          onSave={async () => {
            // Closing the form on a refused write would throw away a rating
            // you just filled in, so the form stays open and the banner says why.
            if (await onSaveRating(draft)) setDraft(null);
          }}
          onDelete={
            list.some((r) => r.id === draft.id)
              ? async () => {
                  if (await onDeleteRating(draft)) setDraft(null);
                }
              : null
          }
          onClose={() => setDraft(null)}
        />
      )}

      {list.length > 0 && (
        <div className="panel">
          <h2>
            Every rating
            <span className="sub">highest first</span>
          </h2>
          <ul className="rating-list">
            {byOverall.map((r) => {
              const d = derived.get(r.id);
              if (!d) return null;
              return (
                <li key={r.id} className={selected === r.id ? 'on' : ''}>
                  <button
                    className="ghost r-row"
                    onClick={() => {
                      setSelected(r.id);
                      setDraft(r);
                    }}
                  >
                    <span className="r-title">
                      {r.title}
                      {r.fromMemory && <span className="badge">from memory</span>}
                      {d.provisional && <span className="badge">provisional</span>}
                      {(d.artistryOverridden || d.enjoymentOverridden || d.overallOverridden) && (
                        <span className="badge free">overridden</span>
                      )}
                    </span>
                    <span className="r-axes small muted">
                      A {d.artistry.toFixed(1)} · E {d.enjoyment.toFixed(1)}
                    </span>
                    <span className="r-overall">
                      {scale === 'stars' ? <Stars score={d.overall} /> : formatScore(d.overall, scale)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="panel">
        <button className="ghost" onClick={() => setShowShape((s) => !s)}>
          {showShape ? 'Hide' : 'Show'} how the overall score is shaped
        </button>
        {showShape && (
          <div style={{ marginTop: 10 }}>
            <p className="small muted">
              The overall score reads each axis as a position either side of the middle of your library. The
              middle of the plot is 50 whatever this is set to. Above 1 the stronger axis counts for more, so
              a film that is the best of its kind on one axis is not dragged back to the middle by the other
              — the same principle the aims already use, one level up.
            </p>
            <label className="slider">
              <span className="slider-head">
                <span className="slider-label">Peak — how much the stronger axis counts</span>
                <output>{shape.peak.toFixed(1)}</output>
              </span>
              <input
                type="range"
                min={PEAK_MIN}
                max={PEAK_MAX}
                step={0.1}
                value={shape.peak}
                disabled={!canEdit}
                onChange={(e) => onSaveConfig({ ...config, ratingShape: { peak: Number(e.target.value) } })}
              />
            </label>
            <p className="small muted" style={{ marginBottom: 0 }}>
              At {shape.peak.toFixed(1)}, topping your library on one axis puts a floor of{' '}
              <strong>{formatScore(floorForATopAxis(shape), scale)}</strong> under a film however badly it
              does on the other. At 1 there is no floor at all — that setting is the plain average, where the
              two axes cancel out exactly. Nothing reaches the top of the scale without being near the top on
              both, on any setting.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
