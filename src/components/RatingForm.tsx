import { useMemo, useState } from 'react';
import {
  AIMS,
  CRAFT,
  CRAFT_HINTS,
  CRAFT_LABELS,
  MIN_CRAFT_IN_PLAY,
  SUB_ITEMS,
  anchorFor,
  craftStats,
  craftValue,
  markAdjustment,
  SCORE_MAX,
  SCORE_MIN,
  TEMPLATES,
  aimLabel,
  axesFor,
  formatScore,
  fromScale,
  templateById,
  toScale,
  validate,
  type AimKey,
  type CraftKey,
  type CraftMark,
  type FilmRating,
  type ScaleId,
} from '../lib/rating';

/** One 1–10 score, half a point at a time. */
function Slider({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className="slider">
      <span className="slider-head">
        <span className="slider-label">
          {label}
          {hint && <em className="muted"> {hint}</em>}
        </span>
        <output>{value.toFixed(1)}</output>
      </span>
      <input
        type="range"
        min={SCORE_MIN}
        max={SCORE_MAX}
        step={0.5}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

/**
 * One craft: what you thought, what you noticed, and what that adds up to.
 *
 * The slider is the statement and the chips are the evidence for it. Showing
 * the gap between the two is the point — if six marked strengths push a 6 up
 * to 7.3 and that feels wrong, the 6 was wrong, and noticing that is the
 * whole exercise.
 */
function CraftRow({
  craft,
  rating,
  library,
  canEdit,
  onScore,
  onMark,
  onInPlay,
}: {
  craft: CraftKey;
  rating: FilmRating;
  library: FilmRating[];
  canEdit: boolean;
  onScore: (n: number) => void;
  onMark: (item: string, mark: CraftMark | null) => void;
  onInPlay: (on: boolean) => void;
}) {
  const inPlay = !(rating.craftNotInPlay ?? []).includes(craft);
  const base = rating.craftScores[craft] ?? 5;
  const marks = rating.craftMarks?.[craft];
  const adjustment = markAdjustment(marks);
  const value = craftValue(base, marks);
  const anchor = anchorFor(value);
  const weight = Math.round((rating.craftWeights[craft] ?? 0) * 100);

  // Your own history, shown and never applied — a film's score stays its own.
  const stat = useMemo(
    () => craftStats(library.filter((r) => r.id !== rating.id), craft),
    [library, rating.id, craft]
  );

  /** No opinion, then a strength, then a weakness, then back. */
  const cycle = (current?: CraftMark) => (current === 1 ? -1 : current === -1 ? null : 1);

  return (
    <div className={`craft${inPlay ? '' : ' out'}`}>
      <div className="slider-head">
        <span className="slider-label">
          {CRAFT_LABELS[craft]}
          {inPlay && <span className="muted small"> · {weight}%</span>}
        </span>
        <button
          type="button"
          className={`ghost small inplay${inPlay ? '' : ' on'}`}
          disabled={!canEdit}
          aria-pressed={!inPlay}
          onClick={() => onInPlay(!inPlay)}
          title={
            inPlay
              ? 'Drop this craft — the film was not attempting it, and the other weights take up the slack'
              : 'Put this craft back in play'
          }
        >
          {inPlay ? 'Not its game' : 'Back in play'}
        </button>
      </div>
      <p className="small muted craft-hint">{CRAFT_HINTS[craft]}</p>

      {!inPlay ? (
        <p className="small muted" style={{ margin: '4px 0 0' }}>
          Not being judged on this. The remaining weights carry the whole film, so dropping it costs
          nothing — keep at least {MIN_CRAFT_IN_PLAY} in play.
        </p>
      ) : (
        <>
          <input
            type="range"
            min={SCORE_MIN}
            max={SCORE_MAX}
            step={0.5}
            value={base}
            disabled={!canEdit}
            aria-label={`${CRAFT_LABELS[craft]} — ${anchor.label}`}
            onChange={(e) => onScore(Number(e.target.value))}
          />
          <div className="craft-read">
            <span className="anchor">
              <b>{anchor.label}</b> <em className="muted">{anchor.hint}</em>
            </span>
            <output>
              {base.toFixed(1)}
              {adjustment !== 0 && (
                <>
                  <span className="muted"> {adjustment > 0 ? '+' : '−'}{Math.abs(adjustment).toFixed(2)} </span>
                  <b>{value.toFixed(1)}</b>
                </>
              )}
            </output>
          </div>

          <div className="subs">
            {SUB_ITEMS[craft].map((item) => {
              const mark = marks?.[item.key];
              const state = mark === 1 ? 'up' : mark === -1 ? 'down' : '';
              return (
                <button
                  type="button"
                  key={item.key}
                  className={`sub ${state}`}
                  disabled={!canEdit}
                  title={item.hint}
                  aria-label={`${item.label}. ${item.hint}. ${
                    mark === 1 ? 'Marked a strength' : mark === -1 ? 'Marked a weakness' : 'Not marked'
                  }.`}
                  onClick={() => onMark(item.key, cycle(mark))}
                >
                  <span aria-hidden="true" className="mark">
                    {mark === 1 ? '▲' : mark === -1 ? '▼' : '·'}
                  </span>
                  {item.label}
                </button>
              );
            })}
          </div>

          <details className="look-for">
            <summary className="small muted">What to look for</summary>
            <dl className="small">
              {SUB_ITEMS[craft].map((item) => (
                <div key={item.key}>
                  <dt>{item.label}</dt>
                  <dd className="muted">{item.hint}</dd>
                </div>
              ))}
            </dl>
          </details>

          {stat.count > 0 && (
            <p className="small muted calib">
              Your middle here is {stat.median?.toFixed(1)} across {stat.count}{' '}
              {stat.count === 1 ? 'film' : 'films'}
              {stat.best && ` · your best is ${stat.best.title} at ${stat.best.score.toFixed(1)}`}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function RatingForm({
  rating,
  library,
  onChange,
  onSave,
  onDelete,
  onClose,
  scale,
  canEdit,
  busy,
}: {
  rating: FilmRating;
  /** Everything else you have rated, for the calibration line on each craft. */
  library: FilmRating[];
  onChange: (r: FilmRating) => void;
  onSave: () => Promise<void>;
  onDelete: (() => Promise<void>) | null;
  onClose: () => void;
  scale: ScaleId;
  canEdit: boolean;
  busy: boolean;
}) {
  const [showWeights, setShowWeights] = useState(false);
  const [aimsScored, setAimsScored] = useState(false);

  const set = (patch: Partial<FilmRating>) => onChange({ ...rating, ...patch });
  const axes = useMemo(() => axesFor(rating), [rating]);
  const problems = validate(rating);

  const declared = rating.declaredAims ?? [];
  const bonus = rating.bonusAims ?? [];

  const weightSum = CRAFT.reduce((s, c) => s + (rating.craftWeights[c] ?? 0), 0);

  function useTemplate(id: string) {
    const t = templateById(id);
    set({
      templateId: id,
      craftWeights: { ...t.craftWeights },
      // Suggested aims are a starting point, so they only fill an empty slate.
      declaredAims: declared.length ? declared : t.suggestedAims.map((aim) => ({ aim, score: 5 })),
    });
  }

  function setMark(craft: CraftKey, item: string, mark: CraftMark | null) {
    const all = { ...(rating.craftMarks ?? {}) };
    const forCraft = { ...(all[craft] ?? {}) };
    if (mark == null) delete forCraft[item];
    else forCraft[item] = mark;
    if (Object.keys(forCraft).length === 0) delete all[craft];
    else all[craft] = forCraft;
    set({ craftMarks: Object.keys(all).length ? all : undefined });
  }

  /** Dropping a craft clears its marks too, so nothing is scored in secret. */
  function setInPlay(craft: CraftKey, on: boolean) {
    const out = new Set(rating.craftNotInPlay ?? []);
    if (on) out.delete(craft);
    else out.add(craft);
    const next: Partial<FilmRating> = { craftNotInPlay: out.size ? [...out] : undefined };
    if (!on) {
      const all = { ...(rating.craftMarks ?? {}) };
      delete all[craft];
      next.craftMarks = Object.keys(all).length ? all : undefined;
    }
    set(next);
  }

  function toggleDeclared(aim: AimKey) {
    const has = declared.some((a) => a.aim === aim);
    if (
      aimsScored &&
      !window.confirm('Aims should reflect what the film was going for, not how it turned out. Change them anyway?')
    ) {
      return;
    }
    set({
      declaredAims: has ? declared.filter((a) => a.aim !== aim) : [...declared, { aim, score: 5 }],
      bonusAims: bonus.filter((a) => a.aim !== aim),
    });
  }

  const toggleBonus = (aim: AimKey) =>
    set({
      bonusAims: bonus.some((a) => a.aim === aim)
        ? bonus.filter((a) => a.aim !== aim)
        : [...bonus, { aim, score: 5 }],
    });

  const scoreAim = (list: 'declaredAims' | 'bonusAims', aim: AimKey, score: number) => {
    setAimsScored(true);
    const current = list === 'declaredAims' ? declared : bonus;
    set({ [list]: current.map((a) => (a.aim === aim ? { ...a, score } : a)) } as Partial<FilmRating>);
  };

  return (
    <div className="panel rating-form">
      <div className="row spread">
        <h2 style={{ marginBottom: 0 }}>
          {rating.title}
          {rating.filmYear && <span className="sub">{rating.filmYear}</span>}
        </h2>
        <button className="ghost" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="row" style={{ marginTop: 10 }}>
        <label className="field" style={{ flex: 1, minWidth: 180 }}>
          <span>What kind of film is it</span>
          <select value={rating.templateId} onChange={(e) => useTemplate(e.target.value)} disabled={!canEdit}>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={Boolean(rating.fromMemory)}
            disabled={!canEdit}
            onChange={(e) => set({ fromMemory: e.target.checked })}
          />
          Scored from memory
        </label>
      </div>
      {rating.fromMemory && (
        <p className="small muted" style={{ margin: '2px 0 0' }}>
          Held at arm&rsquo;s length: grey on the plot, and listed as worth revisiting.
        </p>
      )}

      {/* ---------------------------------------------------------- craft */}
      <div className="row spread" style={{ marginTop: 14 }}>
        <h3>Artistry — how well it is made</h3>
        <span className="small muted">{axes.artistryCalculated.toFixed(1)}</span>
      </div>
      <p className="small muted" style={{ margin: '0 0 8px' }}>
        Pick the sentence that is true rather than guessing a number. Not noticing a craft is the
        middle of the scale, not the bottom of it — invisible work is competent work.
      </p>
      {CRAFT.map((c) => (
        <CraftRow
          key={c}
          craft={c}
          rating={rating}
          library={library}
          canEdit={canEdit}
          onScore={(n) => set({ craftScores: { ...rating.craftScores, [c]: n } })}
          onMark={(item, mark) => setMark(c, item, mark)}
          onInPlay={(on) => setInPlay(c, on)}
        />
      ))}

      <button className="ghost small" onClick={() => setShowWeights((s) => !s)}>
        {showWeights ? 'Hide' : 'Adjust'} the weights for this film
      </button>
      {showWeights && (
        <div className="weights">
          <p className="small muted">
            These are a snapshot. Changing them here moves this film only — the template is left alone.
          </p>
          {CRAFT.map((c) => (
            <label key={c} className="slider">
              <span className="slider-head">
                <span className="slider-label">{CRAFT_LABELS[c]}</span>
                <output>{Math.round((rating.craftWeights[c] ?? 0) * 100)}%</output>
              </span>
              <input
                type="range"
                min={0}
                max={60}
                step={1}
                value={Math.round((rating.craftWeights[c] ?? 0) * 100)}
                disabled={!canEdit}
                onChange={(e) =>
                  set({ craftWeights: { ...rating.craftWeights, [c]: Number(e.target.value) / 100 } })
                }
              />
            </label>
          ))}
          <div className="row spread">
            <span className={`small ${Math.abs(weightSum - 1) > 1e-6 ? 'warn-text' : 'muted'}`}>
              Adds up to {Math.round(weightSum * 100)}%
            </span>
            <button
              className="ghost"
              disabled={!canEdit || weightSum === 0}
              onClick={() => {
                const scaled = {} as Record<CraftKey, number>;
                for (const c of CRAFT) scaled[c] = (rating.craftWeights[c] ?? 0) / weightSum;
                set({ craftWeights: scaled });
              }}
            >
              Normalise to 100%
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------ enjoyment */}
      <div className="row spread" style={{ marginTop: 18 }}>
        <h3>Enjoyment — what it did for you</h3>
        <span className="small muted">
          {axes.enjoymentCalculated.toFixed(1)}
          {axes.provisional && ' · provisional'}
        </span>
      </div>

      <Slider
        label="Absorption"
        hint="Did the pacing hold you"
        value={rating.absorption}
        disabled={!canEdit}
        onChange={(n) => set({ absorption: n })}
      />

      <div className="slot-label small muted" style={{ marginTop: 10 }}>
        What it was going for
      </div>
      <div className="chips">
        {AIMS.map((aim) => (
          <button
            key={aim}
            className={`chip ${declared.some((a) => a.aim === aim) ? 'on' : ''}`}
            disabled={!canEdit}
            onClick={() => toggleDeclared(aim)}
          >
            {aimLabel(aim)}
          </button>
        ))}
      </div>
      {declared.map((a) => (
        <Slider
          key={a.aim}
          label={aimLabel(a.aim)}
          value={a.score}
          disabled={!canEdit}
          onChange={(n) => scoreAim('declaredAims', a.aim, n)}
        />
      ))}

      <div className="slot-label small muted" style={{ marginTop: 10 }}>
        Earned on top — counts only if it lifts the payoff
      </div>
      <div className="chips">
        {AIMS.filter((aim) => !declared.some((a) => a.aim === aim)).map((aim) => (
          <button
            key={aim}
            className={`chip ${bonus.some((a) => a.aim === aim) ? 'on' : ''}`}
            disabled={!canEdit}
            onClick={() => toggleBonus(aim)}
          >
            {aimLabel(aim)}
          </button>
        ))}
      </div>
      {bonus.map((a) => (
        <Slider
          key={a.aim}
          label={`${aimLabel(a.aim)}${axes.countedBonusAims.includes(a.aim) ? '' : ' — not counted'}`}
          value={a.score}
          disabled={!canEdit}
          onChange={(n) => scoreAim('bonusAims', a.aim, n)}
        />
      ))}

      <div className="slot-label small muted" style={{ marginTop: 10 }}>
        Staying power · score it about a week later
      </div>
      {rating.stayingPower === null || rating.stayingPower === undefined ? (
        <div className="row">
          <span className="small muted" style={{ flex: 1 }}>
            Not scored yet, so enjoyment is provisional.
          </span>
          <button
            className="ghost"
            disabled={!canEdit}
            onClick={() =>
              set({ stayingPower: 5, stayingPowerRatedAt: new Date().toISOString().slice(0, 10) })
            }
          >
            Score it now
          </button>
        </div>
      ) : (
        <>
          <Slider
            label="Still on your mind"
            hint="Would you rewatch"
            value={rating.stayingPower}
            disabled={!canEdit}
            onChange={(n) => set({ stayingPower: n })}
          />
          <button
            className="ghost small"
            disabled={!canEdit}
            onClick={() => set({ stayingPower: null, stayingPowerRatedAt: null })}
          >
            Not yet, after all
          </button>
        </>
      )}

      {/* --------------------------------------------------- the review */}
      <h3 style={{ marginTop: 18 }}>The review</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        Both, every time, for every film. Naming why something worked is harder than naming why it
        did not, which is exactly why it is the half worth practising — and why failing to manage it
        means the review is unfinished rather than the film condemned.
      </p>
      <label className="slider">
        <span className="slider-label">Best thing in it</span>
        <textarea
          rows={2}
          value={rating.best ?? ''}
          disabled={!canEdit}
          placeholder="Even in a bad one. Be specific — a scene, a choice, a performance."
          onChange={(e) => set({ best: e.target.value })}
        />
      </label>
      <label className="slider">
        <span className="slider-label">What held it back</span>
        <textarea
          rows={2}
          value={rating.heldBack ?? ''}
          disabled={!canEdit}
          placeholder="Even in a great one. What stopped it being better?"
          onChange={(e) => set({ heldBack: e.target.value })}
        />
      </label>
      {rating.fromMemory && (
        <p className="small muted" style={{ marginTop: 0 }}>
          Optional on a memory pass — a ballpark is allowed to be a ballpark. Worth filling in at the
          rewatch.
        </p>
      )}

      {/* ------------------------------------------------------ overrides */}
      <h3 style={{ marginTop: 18 }}>If you disagree with the arithmetic</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        An override is a second opinion, not an erasure — the calculation is kept and still shown.
      </p>
      <Override
        label="Artistry"
        calculated={axes.artistryCalculated.toFixed(1)}
        value={rating.artistryOverride ?? null}
        step={0.5}
        min={SCORE_MIN}
        max={SCORE_MAX}
        disabled={!canEdit}
        onChange={(v) => set({ artistryOverride: v })}
      />
      <Override
        label="Enjoyment"
        calculated={axes.enjoymentCalculated.toFixed(1)}
        value={rating.enjoymentOverride ?? null}
        step={0.5}
        min={SCORE_MIN}
        max={SCORE_MAX}
        disabled={!canEdit}
        onChange={(v) => set({ enjoymentOverride: v })}
      />
      <Override
        label={`Overall (${scale === 'hundred' ? '0–100' : scale === 'ten' ? '0–10' : 'stars'})`}
        calculated="from the two axes"
        value={rating.overallOverride == null ? null : toScale(rating.overallOverride, scale)}
        step={scale === 'hundred' ? 1 : scale === 'ten' ? 0.1 : 0.5}
        min={0}
        max={scale === 'hundred' ? 100 : scale === 'ten' ? 10 : 5}
        disabled={!canEdit}
        onChange={(v) => set({ overallOverride: v == null ? null : fromScale(v, scale) })}
      />

      {problems.length > 0 && (
        <div className="banner warn" style={{ marginTop: 12 }}>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="row spread" style={{ marginTop: 14 }}>
        {onDelete ? (
          <button className="ghost danger" disabled={!canEdit || busy} onClick={onDelete}>
            Delete this rating
          </button>
        ) : (
          <span />
        )}
        <button className="primary" disabled={!canEdit || busy || problems.length > 0} onClick={onSave}>
          {busy ? 'Saving…' : 'Save rating'}
        </button>
      </div>
    </div>
  );
}

function Override({
  label,
  calculated,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
}: {
  label: string;
  calculated: string;
  value: number | null;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="row override">
      <span className="small" style={{ flex: 1 }}>
        {label} <span className="muted">— calculated {calculated}</span>
      </span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        placeholder="—"
        disabled={disabled}
        style={{ width: 88 }}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
      <button className="ghost small" disabled={disabled || value == null} onClick={() => onChange(null)}>
        Clear
      </button>
    </div>
  );
}

export { formatScore };
