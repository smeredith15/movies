import { useEffect, useMemo, useRef, useState } from 'react';
import type { CatalogMovie, Config, EligibilityOverride, Watch } from '../lib/types';

import type { CatalogAddition } from '../lib/additions';
import { dispatchCatalogRefresh, isNewRun, latestCatalogRun, runProgress } from '../lib/github';
import { loadCatalog, newId } from '../lib/store';
import { applyMark, type Mark, type Marks } from '../lib/marks';
import { BROWSE_DRAFT, clearDraft, commitDraft, draftSize, loadDraft, saveDraft } from '../lib/draft';
import { watchFallsInSeason } from '../../shared/eligibility.js';
import { additionId, parseTmdbId } from '../../shared/additions.js';

/** What the Set button sends back; null clears the corrections entirely. */
export interface OverridePatch {
  eligibilityYear: number | null;
  tmdbId: number | null;
  note: string;
}

/**
 * Whether the catalog we just read is the one the run wrote.
 *
 * A successful run is not the same as readable data: GitHub's raw endpoint
 * goes on serving the previous file for a while after a push, so reloading the
 * moment a run reports success gets the file as it was before it ran. The id
 * we pinned is the thing to look for, because it is the one field we know the
 * answer to in advance.
 */
export function carriesPin(row: { tmdbId?: number | null } | undefined, pinned: number | null) {
  if (pinned === null) return false;
  return row?.tmdbId === pinned;
}

/** A pasted TMDB id on its way through the workflow and back. */
interface Resolve {
  movieId: string;
  title: string;
  note: string;
  url?: string;
  failed?: boolean;
}

type Shown = 'released' | 'upcoming' | 'all';
type Filter = 'all' | 'unseen' | 'seen' | 'rated' | 'review' | 'unverified';

const today = () => new Date().toISOString().slice(0, 10);

/** The date we could first have watched it, or null if no source knows one. */
export function releaseDate(m: CatalogMovie): string | null {
  return (
    [m.usLimitedDate, m.usTheatricalDate, m.homeDate].filter(Boolean).sort()[0] ?? null
  );
}

/**
 * Everything released in a year, as a list to work through.
 *
 * Defaults to what has actually come out, because the sources publish a full
 * year ahead and a list of films nobody could have seen yet is noise.
 */
export function Browse({
  config,
  overrides,
  marks,
  watches,
  onSaveMarks,
  onSaveWatches,
  onOverride,
  onPin,
  onAdd,
  canEdit,
  busy,
}: {
  config: Config;
  overrides: EligibilityOverride[];
  marks: Marks;
  watches: Watch[];
  onSaveMarks: (changes: Marks) => Promise<boolean>;
  onSaveWatches: (add: Watch[], removeIds: string[]) => Promise<boolean>;
  onOverride: (movieId: string, patch: OverridePatch | null) => Promise<boolean>;
  onPin: (movieId: string, patch: OverridePatch) => Promise<void>;
  /** Records a film no source listed, to be built by the next run. */
  /** Throws rather than reporting: Browse must know before it dispatches. */
  onAdd: (addition: CatalogAddition) => Promise<void>;
  canEdit: boolean;
  busy: boolean;
}) {
  const thisYear = new Date().getUTCFullYear();
  const [year, setYear] = useState(thisYear);
  const [catalog, setCatalog] = useState<CatalogMovie[] | null>(null);
  const [shown, setShown] = useState<Shown>('released');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [staged, setStaged] = useState<Record<string, Partial<Mark>>>(() => loadDraft(BROWSE_DRAFT));
  const [resolving, setResolving] = useState<Resolve | null>(null);
  const [addInput, setAddInput] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    // Set on mount as well as cleared on unmount: in development StrictMode
    // runs the effect, cleans it up and runs it again, which would otherwise
    // leave this false on a component that is very much still here.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setCatalog(null);
    setLoadError(null);
    loadCatalog(year)
      .then((c) => current && setCatalog(c))
      .catch((e) => {
        // Without this the page sits on "Loading" for ever, which is what a
        // catalog too big for the contents API used to do.
        if (!current) return;
        setLoadError(e instanceof Error ? e.message : String(e));
        setCatalog([]);
      });
    return () => {
      current = false;
    };
  }, [year, attempt]);

  useEffect(() => {
    saveDraft(BROWSE_DRAFT, staged);
  }, [staged]);

  const overrideFor = useMemo(
    () => new Map(overrides.map((o) => [o.movieId, o])),
    [overrides]
  );

  const watchFor = useMemo(() => {
    const map = new Map<string, Watch>();
    for (const w of watches) if (w.movieId) map.set(w.movieId, w);
    return map;
  }, [watches]);

  const rows = useMemo(() => {
    if (!catalog) return [];
    const now = today();
    return catalog
      .map((m) => {
        const merged = applyMark(m, marks);
        const stage = staged[m.id];
        return {
          ...merged,
          seen: stage?.seen ?? (merged.seen || watchFor.has(m.id)),
          wantToSee: stage?.wantToSee !== undefined ? stage.wantToSee : merged.wantToSee,
          dirty: Boolean(stage),
          released: releaseDate(m),
        };
      })
      .filter((m) => {
        if (shown === 'released') return m.released !== null && m.released <= now;
        if (shown === 'upcoming') return m.released !== null && m.released > now;
        return true;
      })
      .sort((a, b) => {
        if (a.released && b.released && a.released !== b.released) {
          return a.released < b.released ? 1 : -1;
        }
        if (a.released !== b.released) return a.released ? -1 : 1;
        return a.title.localeCompare(b.title);
      });
  }, [catalog, marks, staged, shown, watchFor]);

  const visible = rows.filter((m) => {
    if (query && !m.title.toLowerCase().includes(query.toLowerCase())) return false;
    if (filter === 'unseen') return !m.seen;
    if (filter === 'seen') return m.seen;
    if (filter === 'rated') return m.wantToSee != null;
    if (filter === 'review') return m.confidence === 'low' || Boolean(overrideFor.get(m.id));
    if (filter === 'unverified') return m.tmdbVerified === false;
    return true;
  });

  const stage = (id: string, patch: Partial<Mark>) =>
    setStaged((s) => ({ ...s, [id]: { ...s[id], ...patch } }));

  async function save() {
    const now = new Date().toISOString();
    const changes: Marks = {};
    const addWatches: Watch[] = [];
    const dropWatches: string[] = [];

    for (const [id, patch] of Object.entries(staged)) {
      changes[id] = { ...patch, at: now, by: config.people.me };
      if (patch.seen === undefined) continue;

      const existing = watchFor.get(id);
      if (patch.seen && !existing) {
        // Ticking it now means we watched it at or before now. So if today is
        // still inside the film year's window, the viewing was inside it too —
        // that much is certain, and worth recording. Once the ceremony has
        // passed there is no telling which side of it we watched on, so the
        // answer is left open for History to settle.
        const film = catalog?.find((m) => m.id === id);
        const filmYear = film?.computedYear ?? year;
        const stillOpen = watchFallsInSeason(today(), filmYear, config.oscarDates ?? {});

        // A tick says we watched it, not who picked it or when. Recording it
        // as a viewing keeps the ballot and the history from disagreeing.
        addWatches.push({
          id: newId('w'),
          date: '',
          title: film?.title ?? id,
          movieId: id,
          venue: 'home',
          picker: 'unknown',
          consumesTurn: false,
          ...(stillOpen ? { onBallot: true } : {}),
        });
      } else if (!patch.seen && existing && !existing.date && existing.picker === 'unknown') {
        // Only undo the stub this tick created. A viewing with a date or a
        // picker was recorded deliberately and is not ours to delete.
        dropWatches.push(existing.id);
      }
    }

    const ok = await commitDraft(BROWSE_DRAFT, async () => {
      if (!(await onSaveMarks(changes))) return false;
      if (!addWatches.length && !dropWatches.length) return true;
      return onSaveWatches(addWatches, dropWatches);
    });
    if (ok) setStaged({});
  }

  /**
   * Save a pasted TMDB id and then actually go and use it.
   *
   * Writing the id to overrides.json is only half an answer: the title, the
   * dates and the cast all come from a catalog file that nothing in the
   * browser can rebuild, because the TMDB key is a repository secret and a
   * static page cannot keep one. So the id goes to the file, the workflow is
   * asked to resolve that one entry, and the row is reloaded when it lands —
   * which is the whole round trip, visible, rather than a field that silently
   * stores a number for a refresh someone has to remember to run.
   */
  async function resolve(movie: CatalogMovie, patch: OverridePatch) {
    const base = { movieId: movie.id, title: movie.title };
    const say = (note: string, extra: Partial<Resolve> = {}) => {
      if (alive.current) setResolving({ ...base, note, ...extra });
    };

    try {
      say('Saving the id…');
      await onPin(movie.id, patch);

      await runFor(movie.id, movie.title, patch.tmdbId, say);
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), { failed: true });
    }
  }

  /**
   * Ask the workflow to resolve one catalog id, follow the run, and wait for
   * the data to be readable. Shared by correcting a film's id and adding one
   * the scrapers never listed, because past the first write they are the same
   * round trip: the entry is named, the run fetches it, the row appears.
   */
  async function runFor(
    movieId: string,
    title: string,
    tmdbId: number | null,
    say: (note: string, extra?: Partial<Resolve>) => void,
    onFound?: (row: CatalogMovie) => void
  ) {
    // Which run was newest before we asked. The new one is whichever is in
    // that position afterwards — a comparison of identities, not of two clocks
    // that disagree, which is what left this waiting on a finished run.
    const before = (await latestCatalogRun())?.id ?? null;
    say('Starting the lookup…');
    await dispatchCatalogRefresh(year, 'enrich', [movieId]);

    const deadline = Date.now() + 5 * 60_000;
    for (;;) {
      await new Promise((r) => setTimeout(r, 4000));
      if (!alive.current) return;

      const run = isNewRun(await latestCatalogRun(), before);
      const { done, ok, note } = runProgress(run);
      if (done) {
        if (!ok) return say(note, { url: run?.url, failed: true });
        return waitForData({ id: movieId, title } as CatalogMovie, tmdbId, say, run?.url, onFound);
      }
      if (Date.now() > deadline) {
        // Following the run is only ever a progress report. Whether the data
        // arrived is the question that matters, and it can be asked directly —
        // so a run we failed to recognise costs a slower answer, not a wrong
        // one. That distinction is the whole reason this stuck once.
        say('Still following the run — checking the data itself.', { url: run?.url });
        return waitForData({ id: movieId, title } as CatalogMovie, tmdbId, say, run?.url, onFound);
      }
      say(note, { url: run?.url });
    }
  }

  /**
   * Add a film no source listed.
   *
   * There is no row to paste an id onto when every scraper missed it, which
   * until now meant waiting for one of them to catch up. The id goes into
   * data/additions.json — kept, not consumed, so a full rebuild puts the film
   * back while the sources still do not list it — and the same run that
   * resolves a pasted id builds the entry from scratch.
   */
  async function addByTmdbId(raw: string) {
    const tmdbId = parseTmdbId(raw);
    const base = { movieId: 'add', title: `TMDB ${tmdbId ?? '?'}` };
    const say = (note: string, extra: Partial<Resolve> = {}) => {
      if (alive.current) setResolving({ ...base, note, ...extra });
    };

    if (tmdbId === null) {
      return say('That is not a TMDB id. Paste the number, or the film’s TMDB link.', {
        failed: true,
      });
    }

    const already = catalog?.find((m) => m.tmdbId === tmdbId);
    if (already) {
      return say(`${already.title} is already in ${year} — search for it above.`, { failed: true });
    }

    try {
      say('Saving it…');
      await onAdd({ tmdbId, year, at: new Date().toISOString(), by: config.people.me });
      setAddInput('');
      await runFor(additionId(tmdbId, year), `TMDB ${tmdbId}`, tmdbId, say, (row) => {
        // The default view shows only what has come out, and a film TMDB has
        // no US date for has no release date at all — so the run would succeed
        // and the row stay hidden, which looks exactly like it having failed.
        setShown('all');
        setFilter('all');
        setQuery(row.title);
      });
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), { failed: true });
    }
  }

  /**
   * Wait until the file GitHub serves is the one the run wrote.
   *
   * The run pushes its commit and finishes seconds later, while raw.github
   * can still be handing out the previous version — so the obvious thing,
   * reloading as soon as the run goes green, reliably reloads the old data and
   * then clears its own banner, which looks exactly like a button that does
   * nothing. Read until the pinned id comes back, then show what arrived.
   */
  async function waitForData(
    movie: CatalogMovie,
    pinned: number | null,
    say: (note: string, extra?: Partial<Resolve>) => void,
    url?: string,
    onFound?: (row: CatalogMovie) => void
  ) {
    const deadline = Date.now() + 3 * 60_000;
    for (;;) {
      const fresh = await loadCatalog(year).catch(() => null);
      const row = fresh?.find((m) => m.id === movie.id);
      if (fresh && row && carriesPin(row, pinned)) {
        setCatalog(fresh);
        onFound?.(row);
        say(`Resolved — now “${row.title}”.`, { url });
        setTimeout(() => alive.current && setResolving(null), 5000);
        return;
      }
      if (Date.now() > deadline) {
        return say('Resolved, but GitHub is still serving the old file. Reload in a minute.', {
          url,
          failed: true,
        });
      }
      say('Resolved — waiting for GitHub to serve the new file…', { url });
      await new Promise((r) => setTimeout(r, 5000));
      if (!alive.current) return;
    }
  }

  const datedCount = catalog?.filter((m) => releaseDate(m)).length ?? 0;
  const years = Array.from({ length: thisYear - 2010 + 1 }, (_, i) => thisYear - i);
  const pending = draftSize(staged);

  return (
    <>
      <div className="panel">
        <h2>
          Browse
          <span className="sub">
            {catalog === null
              ? 'loading…'
              : `${visible.length} of ${catalog.length} in ${year}`}
          </span>
        </h2>

        <div className="row spread">
          <div className="row">
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ width: 96 }}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            {(
              [
                ['released', 'Out now'],
                ['upcoming', 'Coming'],
                ['all', 'All'],
              ] as [Shown, string][]
            ).map(([id, label]) => (
              <button key={id} className={shown === id ? 'primary' : 'ghost'} onClick={() => setShown(id)}>
                {label}
              </button>
            ))}
          </div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a title…"
            style={{ maxWidth: 200 }}
          />
        </div>

        <div className="row" style={{ marginTop: 8 }}>
          {(
            [
              ['all', 'Everything'],
              ['unseen', 'Not seen'],
              ['seen', 'Seen'],
              ['rated', 'Rated'],
              ['review', 'Needs a year check'],
              ['unverified', 'Not confirmed'],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button key={id} className={filter === id ? 'primary' : 'ghost'} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>

        {loadError && (
          <div className="banner error" style={{ marginTop: 12, marginBottom: 0 }}>
            {loadError}{' '}
            <button className="ghost" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          </div>
        )}

        {canEdit && (
          <div className="row b-override" style={{ marginTop: 12 }}>
            <span className="small muted">Missing a film?</span>
            <input
              value={addInput}
              onChange={(e) => setAddInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addInput.trim() && void addByTmdbId(addInput)}
              placeholder="TMDB id or link"
              style={{ width: 170 }}
              aria-label={`Add a film to ${year} by TMDB id`}
            />
            <button
              className="primary"
              disabled={busy || !addInput.trim() || Boolean(resolving && !resolving.failed)}
              onClick={() => void addByTmdbId(addInput)}
            >
              Add to {year}
            </button>
            <span className="small muted">
              For anything the scrapes missed — it is built from TMDB, same as Apply.
            </span>
          </div>
        )}

        {resolving && (
          <div
            className={`banner ${resolving.failed ? 'error' : 'warn'}`}
            style={{ marginTop: 12, marginBottom: 0 }}
          >
            <strong>{resolving.title}</strong> — {resolving.note}{' '}
            {resolving.url && (
              <a href={resolving.url} target="_blank" rel="noreferrer">
                see the run
              </a>
            )}{' '}
            {resolving.failed && (
              <button className="ghost" onClick={() => setResolving(null)}>
                Dismiss
              </button>
            )}
          </div>
        )}

        {catalog !== null && !loadError && datedCount === 0 && (
          <div className="banner warn" style={{ marginTop: 12, marginBottom: 0 }}>
            No release dates for {year} yet, so nothing can be filtered by what is out.
            Run <strong>Refresh catalog</strong> for this year, then reload. Showing
            everything in the meantime.
          </div>
        )}
      </div>

      {pending > 0 && (
        <div className="save-bar">
          <span className="small">
            {pending} {pending === 1 ? 'change' : 'changes'} not saved
          </span>
          <div className="row">
            <button
              className="ghost"
              disabled={busy}
              onClick={() => {
                if (confirm(`Discard ${pending} unsaved ${pending === 1 ? 'change' : 'changes'}?`)) {
                  setStaged({});
                  clearDraft(BROWSE_DRAFT);
                }
              }}
            >
              Discard
            </button>
            <button className="primary" onClick={save} disabled={busy}>
              {busy ? 'Saving…' : `Save ${pending}`}
            </button>
          </div>
        </div>
      )}

      <div className="panel">
        {catalog === null ? (
          <div className="empty">Loading {year}…</div>
        ) : visible.length === 0 ? (
          <div className="empty">
            {shown === 'released' && datedCount > 0
              ? `Nothing from ${year} has come out yet.`
              : 'Nothing matches.'}
          </div>
        ) : (
          <ul className="browse">
            {visible.map((m) => {
              const isOpen = expanded === m.id;
              const override = overrideFor.get(m.id);
              return (
                <li key={m.id} className={m.dirty ? 'dirty' : ''}>
                  <div className="b-row">
                    <button
                      className="ghost b-title"
                      onClick={() => setExpanded(isOpen ? null : m.id)}
                      aria-expanded={isOpen}
                    >
                      <span className="b-date">{m.released ?? '—'}</span>
                      <span className="b-name">{m.title}</span>
                      {m.services?.length ? <span className="badge free">{m.services[0]}</span> : null}
                      {m.confidence === 'low' && !override && (
                        <span className="badge traded">year?</span>
                      )}
                      {m.tmdbVerified === false && (
                        <span className="badge danger-badge" title={m.tmdbNote}>
                          unconfirmed
                        </span>
                      )}
                      {override && <span className="badge me">{override.eligibilityYear ?? 'excluded'}</span>}
                    </button>

                    <div className="b-actions">
                      <select
                        className="rate"
                        value={m.wantToSee ?? ''}
                        disabled={!canEdit}
                        onChange={(e) =>
                          stage(m.id, { wantToSee: e.target.value ? Number(e.target.value) : null })
                        }
                        aria-label={`How much we want to see ${m.title}`}
                      >
                        <option value="">–</option>
                        {Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                      <button
                        className={`chip-toggle ${m.seen ? 'on' : ''}`}
                        disabled={!canEdit}
                        onClick={() => stage(m.id, { seen: !m.seen })}
                        aria-pressed={m.seen}
                      >
                        {m.seen ? 'Seen' : 'Not seen'}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <Details
                      movie={m}
                      override={override}
                      onOverride={onOverride}
                      onResolve={resolve}
                      resolving={resolving?.movieId === m.id && !resolving.failed}
                      canEdit={canEdit}
                      busy={busy}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function Details({
  movie,
  override,
  onOverride,
  onResolve,
  resolving,
  canEdit,
  busy,
}: {
  movie: CatalogMovie;
  override?: EligibilityOverride;
  onOverride: (movieId: string, patch: OverridePatch | null) => Promise<boolean>;
  onResolve: (movie: CatalogMovie, patch: OverridePatch) => Promise<void>;
  resolving: boolean;
  canEdit: boolean;
  busy: boolean;
}) {
  const [year, setYear] = useState(String(override?.eligibilityYear ?? movie.computedYear ?? ''));
  const [tmdbId, setTmdbId] = useState(String(override?.tmdbId ?? movie.tmdbId ?? ''));
  const [note, setNote] = useState(override?.note ?? '');
  const patch = (): OverridePatch => ({
    eligibilityYear: year ? Number(year) : null,
    tmdbId: tmdbId ? Number(tmdbId) : null,
    note,
  });
  const r = movie.ratings ?? {};
  const scores = [
    ['IMDb', r.imdb],
    ['Metacritic', r.metacritic],
    ['RT critics', r.rtCritic],
    ['RT audience', r.rtAudience],
  ].filter(([, v]) => v != null);

  return (
    <div className="b-details">
      {movie.overview && <div className="small">{movie.overview}</div>}

      <div className="b-meta small muted">
        {movie.genres?.length ? <span>{movie.genres.join(', ')}</span> : null}
        {movie.kind && <span>{movie.kind}</span>}
        {movie.isDocumentary && <span>documentary</span>}
        {movie.isForeignLanguage && <span>foreign language</span>}
        {movie.services?.length ? <span>{movie.services.join(', ')}</span> : null}
      </div>

      {scores.length > 0 && (
        <div className="row small" style={{ gap: 12 }}>
          {scores.map(([label, v]) => (
            <span key={String(label)}>
              <span className="muted">{label} </span>
              <strong>{String(v)}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="b-dates small muted">
        {movie.usLimitedDate && <span>limited {movie.usLimitedDate}</span>}
        {movie.usTheatricalDate && <span>wide {movie.usTheatricalDate}</span>}
        {movie.homeDate && <span>home {movie.homeDate}</span>}
        {movie.festivalDate && <span>festival {movie.festivalDate}</span>}
      </div>

      {movie.evidence?.length ? <div className="note">{movie.evidence.join(' ')}</div> : null}
      {movie.tmdbVerified === false && (
        <div className="note" style={{ color: 'var(--danger)' }}>
          {movie.tmdbNote} Probably television or a bad parse — exclude it with the
          ballot-year control below if so.
        </div>
      )}

      {canEdit && (
        <div className="row b-override">
          <span className="small muted">Ballot year</span>
          <input
            type="number"
            value={year}
            min={1900}
            max={2100}
            onChange={(e) => setYear(e.target.value)}
            style={{ width: 88 }}
            aria-label={`Ballot year for ${movie.title}`}
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="why (optional)"
            style={{ flex: 1, minWidth: 120 }}
          />
          <button className="primary" disabled={busy} onClick={() => onOverride(movie.id, patch())}>
            Set
          </button>
          {override && (
            <button className="ghost" disabled={busy} onClick={() => onOverride(movie.id, null)}>
              Clear
            </button>
          )}
        </div>
      )}

      {canEdit && (
        <>
          <div className="row b-override">
            <span className="small muted">TMDB id</span>
            <input
              type="number"
              value={tmdbId}
              onChange={(e) => setTmdbId(e.target.value)}
              placeholder="e.g. 438631"
              style={{ width: 120 }}
              aria-label={`TMDB id for ${movie.title}`}
            />
            <button
              className="primary"
              disabled={busy || resolving || !tmdbId.trim()}
              onClick={() => onResolve(movie, patch())}
            >
              {resolving ? 'Looking it up…' : 'Apply'}
            </button>
            <a
              className="small"
              href={`https://www.themoviedb.org/search?query=${encodeURIComponent(movie.title)}`}
              target="_blank"
              rel="noreferrer"
            >
              find it on TMDB
            </a>
            <span className="small muted">
              {movie.tmdbId ? `currently ${movie.tmdbId}` : 'none matched'}
              {movie.detailsUpdated ? ` · detail from ${movie.detailsUpdated.slice(0, 10)}` : ''}
            </span>
          </div>
          <div className="small muted">
            Apply saves the id and runs the lookup for this film alone — about a
            minute, after which the title, dates, cast and description here are
            whatever TMDB holds. The key lives in the repository, so the page
            cannot do it without the workflow.
            {movie.titleWas ? ` Listed by the schedule as “${movie.titleWas}”.` : ''}
          </div>
        </>
      )}
    </div>
  );
}
