import type { Config, Picker, Watch } from '../lib/types';
import { pickerLabel } from '../lib/people';
import type { TurnState } from '../lib/turns';
import { dayPosition, moveWithinDay, newestFirst, ordinal } from '../lib/watchOrder';

/**
 * The last few picks, with the corrections we actually need in practice:
 * whose pick it was, and whether it used a turn. Getting one of those wrong is
 * the usual reason the rotation drifts, and fixing it here re-derives the turn
 * immediately rather than needing an adjustment to paper over it.
 */
export function RecentPicks({
  watches,
  config,
  turnState,
  onUpdate,
  onDelete,
  onReorder,
  canEdit,
  busy,
  limit = 8,
}: {
  watches: Watch[];
  config: Config;
  turnState: TurnState;
  onUpdate: (w: Watch) => void;
  onDelete: (w: Watch) => void;
  /** Renumbers a whole day, so it saves several records rather than one. */
  onReorder: (ws: Watch[]) => Promise<boolean>;
  canEdit: boolean;
  busy: boolean;
  limit?: number;
}) {
  // Newest first throughout, so the top of the list is always the most recent
  // thing — within an evening as much as across them.
  const recent = newestFirst(watches).slice(0, limit);

  const tradedIds = new Set(
    turnState.events
      .filter((e) => e.traded && e.kind === 'watch')
      .map((e) => `${e.date}|${e.description}`)
  );

  if (recent.length === 0) {
    return (
      <div className="panel">
        <h2>Recent picks</h2>
        <div className="empty">Nothing logged yet.</div>
      </div>
    );
  }

  return (
    <div className="panel">
      <h2>
        Recent picks
        <span className="sub">fix one here and the turn updates</span>
      </h2>

      <ul className="watches">
        {recent.map((w) => {
          const traded =
            w.picker !== 'joint' &&
            tradedIds.has(`${w.date}|${w.title} — picked by ${pickerLabel(w.picker, config)}`);

          return (
            <li key={w.id}>
              <div className="w-date">{w.date || '—'}</div>
              <div className="w-main">
                <div className="w-title">{w.title}</div>
                <div className="w-meta row">
                  {(() => {
                    const pos = dayPosition(watches, w);
                    return pos ? (
                      <span className="badge free">
                        {ordinal(pos.nth)} of {pos.of} that day
                      </span>
                    ) : null;
                  })()}
                  {w.venue === 'theater' && <span className="badge theater">Theater</span>}
                  {traded && <span className="badge traded">Out of turn</span>}
                  {!w.date && <span className="badge traded">No date — not counted</span>}
                  {w.note && <span className="note">{w.note}</span>}
                </div>
              </div>

              {canEdit && (
                <div className="overrides">
                  <div className="seg" role="group" aria-label={`Who picked ${w.title}`}>
                    {(['me', 'her', 'joint', 'unknown'] as Picker[]).map((p) => (
                      <button
                        key={p}
                        className={w.picker === p ? 'on' : ''}
                        disabled={busy}
                        onClick={() =>
                          onUpdate({
                            ...w,
                            picker: p,
                            // A joint pick never uses a turn; switching away
                            // from joint restores one.
                            consumesTurn: p === 'me' || p === 'her',
                          })
                        }
                      >
                        {p === 'joint' ? 'Both' : p === 'unknown' ? '?' : config.people[p]}
                      </button>
                    ))}
                  </div>

                  <button
                    className={`chip-toggle ${w.consumesTurn ? 'on' : ''}`}
                    disabled={busy || w.picker === 'joint' || w.picker === 'unknown'}
                    title={
                      w.picker === 'joint' || w.picker === 'unknown'
                        ? 'Only an attributed pick can use a turn'
                        : w.consumesTurn
                          ? 'Counts toward the rotation'
                          : 'Does not count toward the rotation'
                    }
                    onClick={() => onUpdate({ ...w, consumesTurn: !w.consumesTurn })}
                  >
                    {w.consumesTurn ? 'Uses a turn' : 'Free'}
                  </button>

                  {dayPosition(watches, w) && (
                    <div className="seg" role="group" aria-label={`When ${w.title} was watched that day`}>
                      <button
                        disabled={busy || !moveWithinDay(watches, w.id, -1).length}
                        title={`Watched earlier on ${w.date} — moves it down`}
                        onClick={() => void onReorder(moveWithinDay(watches, w.id, -1))}
                      >
                        Earlier
                      </button>
                      <button
                        disabled={busy || !moveWithinDay(watches, w.id, 1).length}
                        title={`Watched later on ${w.date} — moves it up`}
                        onClick={() => void onReorder(moveWithinDay(watches, w.id, 1))}
                      >
                        Later
                      </button>
                    </div>
                  )}

                  <button className="danger" disabled={busy} onClick={() => onDelete(w)}>
                    ×
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
