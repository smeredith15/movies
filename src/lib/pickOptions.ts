import { matchRank, normalizeTitle } from './titleSearch';

/** One row in a suggestion list. */
export interface PickOption {
  /** Stable identity: a catalog id, or a position in the cast list. */
  key: string;
  /** What lands in the field when this row is chosen. */
  label: string;
  /** The quiet half of the row — a film's year, or the film an actor is in. */
  meta?: string;
  /** Also searched, so a film found under its old title still comes up. */
  alias?: string;
}

/** A former title matches, but only after every current one has. */
const RANK_ALIAS = 4;
/** And the film an actor appears in, after that. */
const RANK_META = 8;

/** How well one row matches, lower being better; null means not at all. */
export function scoreOption(option: PickOption, normalizedQuery: string): number | null {
  const scores: number[] = [];

  const label = matchRank(option.label, normalizedQuery);
  if (label !== null) scores.push(label);

  const alias = option.alias ? matchRank(option.alias, normalizedQuery) : null;
  if (alias !== null) scores.push(RANK_ALIAS + alias);

  const meta = option.meta ? matchRank(option.meta, normalizedQuery) : null;
  if (meta !== null) scores.push(RANK_META + meta);

  return scores.length ? Math.min(...scores) : null;
}

/**
 * The rows worth showing for what has been typed.
 *
 * An empty query is not "no matches" but "nothing ruled out yet", so it
 * returns the head of the list: tapping an empty field should show you what
 * there is to pick from. Ties keep the order the caller gave, which is how an
 * alphabetical pool stays alphabetical.
 */
export function filterOptions(options: PickOption[], query: string, limit = 40): PickOption[] {
  const q = normalizeTitle(query);
  if (!q) return options.slice(0, limit);

  const hits: { option: PickOption; score: number; at: number }[] = [];
  options.forEach((option, at) => {
    const score = scoreOption(option, q);
    if (score !== null) hits.push({ option, score, at });
  });

  hits.sort((a, b) => (a.score !== b.score ? a.score - b.score : a.at - b.at));
  return hits.slice(0, limit).map((h) => h.option);
}

/**
 * The row whose label is what was typed, ignoring case and punctuation.
 *
 * Typing a title in full, or letting the browser autofill one, should link the
 * entry just as picking it from the list would.
 */
export function exactMatch(options: PickOption[], text: string): PickOption | null {
  const t = normalizeTitle(text);
  if (!t) return null;
  return options.find((o) => normalizeTitle(o.label) === t) ?? null;
}
