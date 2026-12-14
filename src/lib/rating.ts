/**
 * Two-axis film ratings: how well it is made, and what it did for you.
 *
 * The two are scored apart so neither can launder the other — a film can be
 * admired and not enjoyed, and the point of the system is to let it be both
 * on the record. Everything here is pure: the same inputs always give the
 * same numbers, which is what makes the whole thing testable.
 */

export type CraftKey =
  | 'writing'
  | 'direction'
  | 'performances'
  | 'visuals'
  | 'editingSound'
  | 'ambition';

/** Kept as a plain string so the menu can grow without a code change. */
export type AimKey = string;

export const CRAFT: CraftKey[] = [
  'writing',
  'direction',
  'performances',
  'visuals',
  'editingSound',
  'ambition',
];

export const CRAFT_LABELS: Record<CraftKey, string> = {
  writing: 'Writing',
  direction: 'Direction',
  performances: 'Performances',
  visuals: 'Visuals',
  editingSound: 'Editing & sound',
  ambition: 'Ambition',
};

export const CRAFT_HINTS: Record<CraftKey, string> = {
  writing: 'Script, structure, dialogue',
  direction: 'Vision, staging, control of tone',
  performances: 'Acting, physical and comic timing',
  visuals: 'Photography, design, effects',
  editingSound: 'Cutting, rhythm, sound, score',
  ambition: 'Originality and difficulty of the attempt',
};


/**
 * What each stretch of the 1-10 craft scale means.
 *
 * The point of naming them is that "was the editing a 7 or an 8" is a
 * question you cannot answer until your eye is trained, while "which of these
 * five sentences is true" is one you can answer from the first film. The
 * middle rung is the load-bearing one: not noticing a craft is not a failure
 * to rate it. Invisible work is competent work, and it belongs at the middle
 * of the scale rather than nowhere on it.
 */
export interface Anchor {
  /** The lowest score on this rung. */
  at: number;
  label: string;
  hint: string;
}

export const CRAFT_ANCHORS: Anchor[] = [
  { at: 1, label: 'Broke it', hint: 'Pulled me out of the film; actively wrong' },
  { at: 3, label: 'Weak', hint: 'I noticed it, and it was not working' },
  { at: 5, label: 'Invisible', hint: 'Did not notice anything; nothing went wrong' },
  { at: 7, label: 'Noticed, and good', hint: 'Caught my attention doing something right' },
  { at: 9, label: 'The reason to watch', hint: 'Among the best of this I have seen' },
];

/** The rung a score sits on. */
export function anchorFor(score: number): Anchor {
  let found = CRAFT_ANCHORS[0];
  for (const a of CRAFT_ANCHORS) if (score >= a.at) found = a;
  return found;
}

/* -------------------------------------------------------------- sub-items */

/** A thing to look for inside one craft. Unmarked means not in play. */
export interface SubItem {
  key: string;
  label: string;
  hint: string;
}

/** Strength, weakness, or no opinion. */
export type CraftMark = 1 | -1;

export type CraftMarks = Partial<Record<CraftKey, Record<string, CraftMark>>>;

/**
 * What to look for inside each craft.
 *
 * These exist as much to teach the eye as to move the number: a category you
 * cannot yet read gets items concrete enough to watch for next time. They are
 * deliberately unequal in number, because perception of the six is unequal,
 * and the maths below is built so that a six-item craft cannot swing harder
 * than a three-item one.
 */
export const SUB_ITEMS: Record<CraftKey, SubItem[]> = {
  writing: [
    { key: 'premise', label: 'Premise', hint: 'The idea itself, before anything is done with it' },
    { key: 'dialogue', label: 'Dialogue', hint: 'Do people talk like people, or like a screenplay' },
    { key: 'structure', label: 'Structure', hint: 'Where it starts, what it withholds, when it turns' },
    { key: 'characters', label: 'Character work', hint: 'Do they want something, and are they changed by it' },
    { key: 'ending', label: 'Ending', hint: 'Earned, or merely arrived at' },
    { key: 'line', label: 'A line that stuck', hint: 'Something you could still quote' },
  ],
  direction: [
    { key: 'staging', label: 'Staging', hint: 'Where people are put in the room, and what that says' },
    { key: 'camera', label: 'Camera', hint: 'Where it sits, when it moves, and whether there was a reason' },
    { key: 'tone', label: 'Tone', hint: 'Does the mood hold, or wobble between scenes' },
    { key: 'pacing', label: 'Pacing', hint: 'Scenes that land and leave, or run on past their point' },
    { key: 'shot', label: 'A shot that stuck', hint: 'An image still in your head' },
  ],
  performances: [
    { key: 'lead', label: 'Lead', hint: 'Carrying it, or being carried by it' },
    { key: 'supporting', label: 'Supporting', hint: 'Small parts that still landed' },
    { key: 'chemistry', label: 'Chemistry', hint: 'Do they seem to be in the same scene' },
    { key: 'casting', label: 'Casting', hint: 'Right faces in the right parts' },
  ],
  visuals: [
    { key: 'photography', label: 'Photography', hint: 'Composition and the quality of the light' },
    { key: 'design', label: 'Production design', hint: 'The world, and whether it felt lived in' },
    { key: 'costume', label: 'Costume & make-up', hint: 'Telling you who someone is without a line' },
    { key: 'effects', label: 'Effects', hint: 'Practical or digital, and whether they held' },
    { key: 'palette', label: 'Colour', hint: 'A deliberate palette, or whatever the camera saw' },
  ],
  editingSound: [
    { key: 'rhythm', label: 'Cutting rhythm', hint: 'Does the cutting have a pulse, or just change shot' },
    { key: 'clarity', label: 'Clarity', hint: 'Could you always tell where you were and what was happening' },
    { key: 'sound', label: 'Sound design', hint: 'The world you hear, under the dialogue' },
    { key: 'score', label: 'Score', hint: 'Carrying the scene, or telling you how to feel' },
  ],
  ambition: [
    { key: 'originality', label: 'Originality', hint: 'Have you seen this before' },
    { key: 'risk', label: 'Risk', hint: 'Something here could have failed badly' },
    { key: 'earned', label: 'Earned it', hint: 'The reach paid off, rather than just showing' },
  ],
};

/**
 * How far the marks move a craft score, at most.
 *
 * Two points is one rung of the anchors above, so a craft you marked all the
 * way up can climb from invisible to noticed-and-good, and no further. The
 * base score stays the statement; the marks are the evidence for it.
 */
export const MARK_SPAN = 2;

/**
 * The adjustment the marks make: the mean of them, shrunk toward no opinion.
 *
 * Dividing by one more than the number of marks is what makes more evidence
 * count for more — a single strength moves half as far as four of them — while
 * keeping the swing bounded whether a craft has three sub-items or six. Mixed
 * marks cancel, so a film with a brilliant premise and a bad ending ends up
 * back at whatever you said it was.
 */
export function markAdjustment(marks?: Record<string, CraftMark>): number {
  if (!marks) return 0;
  let up = 0;
  let down = 0;
  for (const v of Object.values(marks)) {
    if (v === 1) up += 1;
    else if (v === -1) down += 1;
  }
  const marked = up + down;
  if (marked === 0) return 0;
  return Number(((MARK_SPAN * (up - down)) / (marked + 1)).toFixed(4));
}

/** One craft's score: what you said, moved by what you noticed. */
export function craftValue(base: number, marks?: Record<string, CraftMark>): number {
  const moved = (base ?? 5) + markAdjustment(marks);
  return Number(Math.max(SCORE_MIN, Math.min(SCORE_MAX, moved)).toFixed(4));
}

/** Below this, artistry is being read off too little to mean anything. */
export const MIN_CRAFT_IN_PLAY = 3;

/** The crafts a film is actually being judged on. */
export const craftsInPlay = (notInPlay?: CraftKey[]) =>
  CRAFT.filter((c) => !(notInPlay ?? []).includes(c));

export const AIMS: AimKey[] = [
  'laughs',
  'tension',
  'scares',
  'emotionalImpact',
  'spectacle',
  'ideas',
  'romance',
  'atmosphere',
  'charm',
];

export const AIM_LABELS: Record<string, string> = {
  laughs: 'Laughs',
  tension: 'Tension',
  scares: 'Scares',
  emotionalImpact: 'Emotional impact',
  spectacle: 'Spectacle',
  ideas: 'Ideas',
  romance: 'Romance',
  atmosphere: 'Atmosphere',
  charm: 'Charm',
};

export const aimLabel = (aim: AimKey) => AIM_LABELS[aim] ?? aim;

export interface RatingTemplate {
  id: string;
  name: string;
  /** Fractions summing to 1. */
  craftWeights: Record<CraftKey, number>;
  suggestedAims: AimKey[];
}

const pct = (w: Record<CraftKey, number>): Record<CraftKey, number> => {
  const out = {} as Record<CraftKey, number>;
  for (const k of CRAFT) out[k] = w[k] / 100;
  return out;
};

export const TEMPLATES: RatingTemplate[] = [
  {
    id: 'balanced',
    name: 'Balanced',
    craftWeights: pct({ writing: 18, direction: 18, performances: 18, visuals: 18, editingSound: 18, ambition: 10 }),
    suggestedAims: [],
  },
  {
    id: 'drama',
    name: 'Drama / character study',
    craftWeights: pct({ writing: 30, direction: 15, performances: 30, visuals: 10, editingSound: 5, ambition: 10 }),
    suggestedAims: ['emotionalImpact', 'ideas'],
  },
  {
    id: 'comedy',
    name: 'Comedy',
    craftWeights: pct({ writing: 25, direction: 15, performances: 25, visuals: 5, editingSound: 20, ambition: 10 }),
    suggestedAims: ['laughs', 'charm'],
  },
  {
    id: 'thriller',
    name: 'Thriller / horror',
    craftWeights: pct({ writing: 20, direction: 25, performances: 10, visuals: 15, editingSound: 20, ambition: 10 }),
    suggestedAims: ['tension', 'scares', 'atmosphere'],
  },
  {
    id: 'action',
    name: 'Action / spectacle',
    craftWeights: pct({ writing: 10, direction: 20, performances: 10, visuals: 25, editingSound: 25, ambition: 10 }),
    suggestedAims: ['spectacle', 'tension'],
  },
  {
    id: 'romance',
    name: 'Romance',
    craftWeights: pct({ writing: 25, direction: 15, performances: 30, visuals: 10, editingSound: 10, ambition: 10 }),
    suggestedAims: ['romance', 'emotionalImpact', 'charm'],
  },
];

export const templateById = (id: string) =>
  TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

export interface AimScore {
  aim: AimKey;
  score: number;
}

export interface FilmRating {
  id: string;
  /** The catalog id where the film is matched, else the watch's own id. */
  filmId: string;
  /** Kept on the rating so the list and the plot need nothing else loaded. */
  title: string;
  filmYear?: number | null;
  /** Snapshotted at rating time, which is what colours the plot. */
  genre?: string | null;

  templateId: string;
  /** Copied from the template, so editing a template never moves old scores. */
  craftWeights: Record<CraftKey, number>;
  craftScores: Record<CraftKey, number>;
  /** What you noticed inside each craft. Absent means no opinion. */
  craftMarks?: CraftMarks;
  /** Crafts the film was not attempting, dropped from the weighting. */
  craftNotInPlay?: CraftKey[];

  absorption: number;
  declaredAims: AimScore[];
  bonusAims: AimScore[];
  stayingPower: number | null;

  /**
   * Scored from memory rather than from a fresh viewing. These are the old
   * log, and they are held at arm's length: shown grey, and listed as worth
   * revisiting.
   */
  fromMemory?: boolean;

  /**
   * A number you disagreed with. The calculation is always kept and always
   * shown beside it — an override is a second opinion, not an erasure.
   */
  artistryOverride?: number | null;
  enjoymentOverride?: number | null;
  /** On the 0–100 scale, whatever scale is on screen. */
  overallOverride?: number | null;

  /**
   * The two halves of a review, asked in the same breath on purpose.
   *
   * Specificity is easier in the negative register — "the dialogue clunks"
   * lands, "the dialogue was good" sounds like nothing — so a reviewer
   * hunting for something precise to say drifts sour by default. Asking for
   * both every time, of every film, is the whole defence: naming why a cut
   * landed is harder than naming why one did not, and not managing it means
   * the review is unfinished rather than the film condemned.
   */
  best?: string;
  heldBack?: string;

  ratedAt: string;
  stayingPowerRatedAt?: string | null;
  note?: string;
}

export const SCORE_MIN = 1;
export const SCORE_MAX = 10;
/** Below this, a creeping average is just a small sample, not a habit. */
export const MIN_FILMS_FOR_DRIFT = 10;
export const DRIFT_THRESHOLD = 7;
export const K = 1;
export const ENJOY_W = { absorption: 0.25, payoff: 0.5, stayingPower: 0.25 };

/* -------------------------------------------------------------- artistry */

/** Weighted sum of the craft scores, using the rating's own snapshot. */
export function artistry(
  scores: Record<CraftKey, number>,
  weights: Record<CraftKey, number>,
  marks?: CraftMarks,
  notInPlay?: CraftKey[]
): number {
  const live = craftsInPlay(notInPlay);
  // Dropping a craft renormalises the rest, so "it was not attempting this"
  // costs a film nothing — the same courtesy the aims already extend on the
  // enjoyment side. With nothing left to weigh, fall back to an even split.
  const total = live.reduce((sum, c) => sum + (weights[c] ?? 0), 0);
  if (live.length === 0) return 0;
  const sum = live.reduce(
    (acc, c) => acc + (total > 0 ? (weights[c] ?? 0) : 1 / live.length) * craftValue(scores[c], marks?.[c]),
    0
  );
  return total > 0 ? sum / total : sum;
}

/* ---------------------------------------------------------------- payoff */

/**
 * Lehmer mean: each score weighted by itself raised to `k`.
 *
 * At k = 1 a film's peaks count for more than its flops without erasing
 * them, which is the whole reason it is not a plain average.
 */
export function lehmer(xs: number[], k = K): number {
  if (xs.length === 0) return 0;
  const top = xs.reduce((a, x) => a + Math.pow(x, k + 1), 0);
  const bottom = xs.reduce((a, x) => a + Math.pow(x, k), 0);
  return bottom === 0 ? 0 : top / bottom;
}

/**
 * How well it delivered on what it was going for.
 *
 * Declared aims always count, successes and failures alike — that is what
 * declaring them beforehand is for. A bonus aim only counts if it raises the
 * result, so a film is never punished for a strength nobody promised.
 *
 * Taking the bonuses in descending order lets the loop stop at the first one
 * that fails: adding `x` raises a Lehmer mean `L` exactly when `x > L`, and
 * `L` only climbs as bonuses are added, so nothing smaller can qualify later.
 * The answer does not depend on the order they were entered in.
 */
export function payoff(
  declared: AimScore[],
  bonus: AimScore[],
  k = K
): { value: number; counted: AimKey[] } {
  const included = declared.map((a) => a.score);
  let current = lehmer(included, k);
  const counted: AimKey[] = [];

  for (const b of [...bonus].sort((x, y) => y.score - x.score)) {
    if (!(b.score > current)) break;
    included.push(b.score);
    counted.push(b.aim);
    current = lehmer(included, k);
  }

  return { value: current, counted };
}

/* ------------------------------------------------------------- enjoyment */

/**
 * Absorption, payoff and staying power.
 *
 * Staying power cannot be scored on the night, so until it is the other two
 * are renormalised and the result is flagged provisional rather than quietly
 * scored as if a week had passed.
 */
export function enjoyment(
  absorption: number,
  payoffValue: number,
  stayingPower: number | null
): { value: number; provisional: boolean } {
  if (stayingPower === null || stayingPower === undefined) {
    const w = ENJOY_W.absorption + ENJOY_W.payoff;
    return {
      value: (ENJOY_W.absorption * absorption + ENJOY_W.payoff * payoffValue) / w,
      provisional: true,
    };
  }
  return {
    value:
      ENJOY_W.absorption * absorption +
      ENJOY_W.payoff * payoffValue +
      ENJOY_W.stayingPower * stayingPower,
    provisional: false,
  };
}

/* ----------------------------------------------------------- percentiles */

/** Mid-rank percentile, so ties share a place. */
export function percentile(value: number, all: number[], ndigits = 4): number {
  if (all.length === 0) return 50;
  const round = (x: number) => Number(x.toFixed(ndigits));
  const v = round(value);
  const vals = all.map(round);
  const lower = vals.filter((x) => x < v).length;
  const equal = vals.filter((x) => x === v).length;
  return (100 * (lower + 0.5 * equal)) / vals.length;
}

export const median = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/* --------------------------------------------------------------- overall */

export interface OverallShape {
  /**
   * How much a peak counts for.
   *
   * 1 is a straight average of the two axes. Above it, the stronger axis
   * carries further — at 2.75 a film that tops your library on one axis
   * cannot fall below 78 however badly it does on the other. At exactly 2
   * the contours are circles; past that they bow further, towards a square
   * cornered on the worst film.
   */
  peak: number;
}

export const DEFAULT_SHAPE: OverallShape = { peak: 2.75 };

/**
 * One number out of two axes.
 *
 * `u` and `v` are each axis as a position either side of the middle of your
 * library, running −1 (worst you have rated) to +1 (best). The middle of the
 * plot is therefore 50 on every setting of `peak`, which is the one anchor
 * worth never moving.
 *
 * The two are combined with a **power mean** rather than an average, so the
 * stronger axis counts for more — the same principle the aims already use,
 * applied one level up. At `peak` 1 it is the plain average; above it the
 * contours bow away from the corners, which is what stops a film that is the
 * best of its kind on one axis from being dragged to the middle by the other.
 *
 * Three consequences worth knowing, all of them deliberate:
 *
 *  - Nothing reaches 100 without being near the top on *both* axes, because
 *    the mean of anything with a weak side is still short of 1.
 *  - It is generous in the middle: a lopsided pair beats an even one of the
 *    same average. That is what rewarding peaks means, and `peak` 1 turns it
 *    off entirely.
 *  - It is monotone for every `peak` at or above 1, with no cap and no
 *    special case, so raising one of your own scores can never lower the
 *    total.
 *
 * Returns 0–100.
 */
export function overallFromAxes(u: number, v: number, shape: OverallShape = DEFAULT_SHAPE): number {
  const unit = (x: number) => Math.max(0, Math.min(1, (x + 1) / 2));
  const x = unit(u);
  const y = unit(v);
  const p = Math.max(1, shape.peak);
  const mean = p === 1 ? (x + y) / 2 : Math.pow((Math.pow(x, p) + Math.pow(y, p)) / 2, 1 / p);
  return 100 * mean;
}

/** The lowest a film can score while topping your library on one axis. */
export const floorForATopAxis = (shape: OverallShape = DEFAULT_SHAPE) =>
  overallFromAxes(1, -1, shape);

export const PEAK_MIN = 1;
export const PEAK_MAX = 4;

/** A percentile (0–100) as a position either side of the middle. */
export const axisFromPercentile = (p: number) => (p - 50) / 50;

/**
 * A 1–10 score as a position either side of the middle. This is what the
 * overall is built from: 5.5 is the middle of the scale, so a film's place on
 * the plot depends on its own scores and nothing else's.
 */
export const axisFromRaw = (score: number) => (score - 5.5) / 4.5;

/* ----------------------------------------------------------------- scales */

export type ScaleId = 'hundred' | 'ten' | 'stars';

export const SCALES: { id: ScaleId; label: string }[] = [
  { id: 'hundred', label: '0–100' },
  { id: 'ten', label: '0–10' },
  { id: 'stars', label: '★ 0–5' },
];

/** The 0–100 score on whichever scale is on screen. */
export function toScale(score100: number, scale: ScaleId): number {
  if (scale === 'ten') return Math.round(score100) / 10;
  if (scale === 'stars') return Math.round(score100 / 10) / 2;
  return Math.round(score100);
}

/** And back, so an override typed on one scale is stored on one scale. */
export function fromScale(value: number, scale: ScaleId): number {
  if (scale === 'ten') return value * 10;
  if (scale === 'stars') return value * 20;
  return value;
}

export function formatScore(score100: number, scale: ScaleId): string {
  const v = toScale(score100, scale);
  if (scale === 'hundred') return String(v);
  if (scale === 'ten') return v.toFixed(1);
  return v.toFixed(1).replace(/\.0$/, '');
}

/**
 * How full each of the five stars is: 0, a half, or 1.
 *
 * Returned as numbers rather than characters because there is no half-star
 * glyph a font can be relied on to have — the obvious codepoints are in
 * blocks most systems do not ship, and a missing one renders as a blank box.
 * The UI draws the shapes instead.
 */
export function starFills(score100: number): number[] {
  const halves = Math.max(0, Math.min(10, Math.round(score100 / 10)));
  return Array.from({ length: 5 }, (_, i) => Math.max(0, Math.min(2, halves - i * 2)) / 2);
}

/* ---------------------------------------------------------------- derived */

export interface Derived {
  payoff: number;
  countedBonusAims: AimKey[];
  /** What the sub-scores say. */
  artistryCalculated: number;
  enjoymentCalculated: number;
  /** What counts: the override where there is one. */
  artistry: number;
  enjoyment: number;
  artistryOverridden: boolean;
  enjoymentOverridden: boolean;
  provisional: boolean;
  /** Where this film sits in your library. Shown on the plot; never scored. */
  artistryPercentile: number;
  enjoymentPercentile: number;
  overallCalculated: number;
  overall: number;
  overallOverridden: boolean;
}

const clampScore = (x: number) => Math.max(SCORE_MIN, Math.min(SCORE_MAX, x));

/** The two axes for one rating, before the library has any say. */
export function axesFor(r: FilmRating): {
  payoff: number;
  countedBonusAims: AimKey[];
  artistryCalculated: number;
  enjoymentCalculated: number;
  artistry: number;
  enjoyment: number;
  provisional: boolean;
} {
  const p = payoff(r.declaredAims ?? [], r.bonusAims ?? []);
  const artistryCalculated = artistry(r.craftScores, r.craftWeights, r.craftMarks, r.craftNotInPlay);
  const e = enjoyment(r.absorption, p.value, r.stayingPower);
  return {
    payoff: p.value,
    countedBonusAims: p.counted,
    artistryCalculated,
    enjoymentCalculated: e.value,
    artistry: r.artistryOverride ?? artistryCalculated,
    enjoyment: r.enjoymentOverride ?? e.value,
    provisional: e.provisional,
  };
}

/**
 * Every rating's derived numbers, keyed by rating id.
 *
 * A film's score is its own: the axes come off the 1–10 scale, so what you
 * give one film never moves another. Percentiles are still worked out, and
 * those do depend on the library, but they are only for showing where a film
 * sits among the rest — they do not touch the score.
 */
export function deriveAll(
  ratings: FilmRating[],
  shape: OverallShape = DEFAULT_SHAPE
): Map<string, Derived> {
  const axes = ratings.map((r) => ({ r, ...axesFor(r) }));
  const allArtistry = axes.map((a) => a.artistry);
  const allEnjoyment = axes.map((a) => a.enjoyment);

  const out = new Map<string, Derived>();
  for (const a of axes) {
    const u = axisFromRaw(a.artistry);
    const v = axisFromRaw(a.enjoyment);
    const overallCalculated = overallFromAxes(u, v, shape);

    out.set(a.r.id, {
      payoff: a.payoff,
      countedBonusAims: a.countedBonusAims,
      artistryCalculated: a.artistryCalculated,
      enjoymentCalculated: a.enjoymentCalculated,
      artistry: a.artistry,
      enjoyment: a.enjoyment,
      artistryOverridden: a.r.artistryOverride != null,
      enjoymentOverridden: a.r.enjoymentOverride != null,
      provisional: a.provisional,
      artistryPercentile: percentile(a.artistry, allArtistry),
      enjoymentPercentile: percentile(a.enjoyment, allEnjoyment),
      overallCalculated,
      overall: a.r.overallOverride ?? overallCalculated,
      overallOverridden: a.r.overallOverride != null,
    });
  }
  return out;
}

/**
 * Your own history on one craft, which is the only yardstick there is.
 *
 * The scale means what you have made it mean, so the form shows you where
 * your middle has landed and what your own high-water mark was. It is shown,
 * never applied: a film's score stays its own.
 */
export interface CraftStat {
  median: number | null;
  best: { title: string; score: number } | null;
  count: number;
}

export function craftStats(ratings: FilmRating[], craft: CraftKey): CraftStat {
  const scored = ratings
    .filter((r) => !(r.craftNotInPlay ?? []).includes(craft))
    .map((r) => ({ title: r.title, score: craftValue(r.craftScores[craft], r.craftMarks?.[craft]) }))
    .filter((x) => Number.isFinite(x.score));
  if (scored.length === 0) return { median: null, best: null, count: 0 };
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
  return {
    median: median(scored.map((x) => x.score)),
    best: { title: best.title, score: best.score },
    count: scored.length,
  };
}

/** Ratings put down from memory, which are a ballpark until a rewatch. */
export const awaitingRewatch = (ratings: FilmRating[]) => ratings.filter((r) => r.fromMemory);

/** Whether the library's raw scores have drifted up and want recalibrating. */
export function driftCheck(ratings: FilmRating[]): { drifting: boolean; artistry: number; enjoyment: number } {
  if (ratings.length < MIN_FILMS_FOR_DRIFT) {
    return { drifting: false, artistry: 0, enjoyment: 0 };
  }
  const axes = ratings.map(axesFor);
  const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
  const a = mean(axes.map((x) => x.artistry));
  const e = mean(axes.map((x) => x.enjoyment));
  return { drifting: a > DRIFT_THRESHOLD || e > DRIFT_THRESHOLD, artistry: a, enjoyment: e };
}

/* ------------------------------------------------------------- validation */

export function validate(r: FilmRating): string[] {
  const problems: string[] = [];
  const inRange = (x: number | null | undefined) =>
    x == null || (x >= SCORE_MIN && x <= SCORE_MAX);

  for (const c of CRAFT) {
    if (!inRange(r.craftScores[c])) problems.push(`${CRAFT_LABELS[c]} must be ${SCORE_MIN}–${SCORE_MAX}.`);
  }

  const live = craftsInPlay(r.craftNotInPlay);
  if (live.length < MIN_CRAFT_IN_PLAY) {
    problems.push(
      `Keep at least ${MIN_CRAFT_IN_PLAY} crafts in play — below that, artistry is read off too little to mean anything.`
    );
  }
  for (const c of r.craftNotInPlay ?? []) {
    if (r.craftMarks?.[c] && Object.keys(r.craftMarks[c] as object).length > 0) {
      problems.push(`${CRAFT_LABELS[c]} is marked out of play, but still has notes on it.`);
    }
  }
  if (!inRange(r.absorption)) problems.push(`Absorption must be ${SCORE_MIN}–${SCORE_MAX}.`);
  if (!inRange(r.stayingPower)) problems.push(`Staying power must be ${SCORE_MIN}–${SCORE_MAX}.`);

  const weightSum = CRAFT.reduce((s, c) => s + (r.craftWeights[c] ?? 0), 0);
  if (Math.abs(weightSum - 1) > 1e-6) {
    problems.push(`Craft weights add up to ${Math.round(weightSum * 100)}%, not 100%.`);
  }

  if ((r.declaredAims ?? []).length === 0) problems.push('Declare at least one aim.');

  // Held to the full discipline only once you have actually watched it: a
  // ballpark pass over an old log is allowed to be a ballpark, and says so.
  if (!r.fromMemory) {
    if (!(r.best ?? '').trim()) problems.push('Name the best thing in it — every film has one.');
    if (!(r.heldBack ?? '').trim()) problems.push('Name what held it back — every film has one of those too.');
  }

  const seen = new Set<AimKey>();
  for (const a of [...(r.declaredAims ?? []), ...(r.bonusAims ?? [])]) {
    if (seen.has(a.aim)) problems.push(`${aimLabel(a.aim)} is listed twice.`);
    seen.add(a.aim);
    if (!inRange(a.score)) problems.push(`${aimLabel(a.aim)} must be ${SCORE_MIN}–${SCORE_MAX}.`);
  }

  return problems;
}

/** A blank rating for a film, pre-loaded from a template. */
export function blankRating(
  id: string,
  film: { filmId: string; title: string; filmYear?: number | null; genre?: string | null },
  templateId = 'balanced'
): FilmRating {
  const template = templateById(templateId);
  const craftScores = {} as Record<CraftKey, number>;
  for (const c of CRAFT) craftScores[c] = 5;
  return {
    id,
    ...film,
    templateId: template.id,
    craftWeights: { ...template.craftWeights },
    craftScores,
    absorption: 5,
    declaredAims: template.suggestedAims.map((aim) => ({ aim, score: 5 })),
    bonusAims: [],
    stayingPower: null,
    ratedAt: new Date().toISOString().slice(0, 10),
    stayingPowerRatedAt: null,
  };
}

export { clampScore };

/* --------------------------------------------------------------- contours */

/**
 * The artistry position that lands a film exactly on a given overall score,
 * for a fixed enjoyment position — or null when no such film exists.
 *
 * The score only ever rises with `u`, so a bisection finds the crossing
 * without any algebra, and the band lines on the plot are drawn from it
 * rather than approximated.
 */
export function solveU(level: number, v: number, shape: OverallShape = DEFAULT_SHAPE): number | null {
  let lo = -1;
  let hi = 1;
  if (overallFromAxes(lo, v, shape) > level) return null;
  if (overallFromAxes(hi, v, shape) < level) return null;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (overallFromAxes(mid, v, shape) < level) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** One band line as (u, v) points, left to right. */
export function contour(
  level: number,
  shape: OverallShape = DEFAULT_SHAPE,
  steps = 48
): { u: number; v: number }[] {
  const points: { u: number; v: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const v = -1 + (2 * i) / steps;
    const u = solveU(level, v, shape);
    if (u !== null) points.push({ u, v });
  }
  return points;
}

/* ----------------------------------------------------------------- genres */

/**
 * The genres worth a colour of their own.
 *
 * A scatter puts every colour next to every other, so the number that stay
 * reliably apart — including for a colourblind reader — is small. The rest
 * share one neutral rather than being handed a hue nobody can name.
 */
export function topGenres(ratings: FilmRating[], max = 3): string[] {
  const counts = new Map<string, number>();
  for (const r of ratings) {
    if (r.fromMemory) continue;
    const g = r.genre?.trim();
    if (!g) continue;
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .slice(0, max)
    .map(([g]) => g);
}
