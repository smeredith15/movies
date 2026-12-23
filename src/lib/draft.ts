/**
 * Unsaved edits, kept in this browser.
 *
 * Both the History and Browse tabs stage a lot of small changes before saving
 * them as one commit, and both unmount when you switch tabs — so what is
 * staged has to outlive the component or the work is silently thrown away.
 */

export const HISTORY_DRAFT = 'movies.history.draft';
export const BROWSE_DRAFT = 'movies.browse.draft';
export const DRAFT_EVENT = 'movies:draft';

export type Draft<T> = Record<string, T>;

export function loadDraft<T>(key: string): Draft<T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Draft<T>) : {};
  } catch {
    return {};
  }
}

export function saveDraft<T>(key: string, draft: Draft<T>) {
  try {
    if (Object.keys(draft).length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Private browsing or a full quota. The edits still live in React state
    // for this visit; they just will not survive leaving the page.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DRAFT_EVENT, { detail: totalUnsaved() }));
  }
}

export function clearDraft(key: string) {
  saveDraft(key, {});
}

/**
 * The name a ballot's local copy is filed under.
 *
 * The `v2` is a deliberate break. An earlier build could write one year's
 * entries under another year's name while the year selector was changing, and
 * once written such a draft is indistinguishable from real unsaved work — so it
 * went on hiding a saved ballot behind an empty one on every refresh. Changing
 * the name retires every draft that build left behind instead of trusting them.
 */
export const ballotDraftKey = (year: number, person: string) =>
  `movies.ballot.v2.${year}.${person}`;

/** Forget the ballot drafts written under the old, mis-keyable name. */
export function purgeLegacyBallotDrafts() {
  try {
    // Collected first: removing while walking by index shifts the ones after it.
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('movies.ballot.') && !key.startsWith('movies.ballot.v2.')) {
        stale.push(key);
      }
    }
    for (const key of stale) localStorage.removeItem(key);
  } catch {
    // Storage can be switched off entirely; there is then nothing to purge.
  }
}

/**
 * Write, and throw the local copy away only if the write actually landed.
 *
 * The draft exists so that staged work outlives the page. Clearing it the
 * moment a save *returns* defeats that, because the app's writes report
 * failure by resolving false rather than by throwing: a refused token then
 * left the page claiming "Saved", nothing committed, and the one copy that
 * would have survived a refresh already deleted. A filled-in ballot came back
 * empty that way.
 *
 * Every tab that stages edits goes through here, so the rule lives in one
 * place instead of being remembered at each call site.
 */
export async function commitDraft(
  key: string,
  write: () => Promise<boolean>
): Promise<boolean> {
  const ok = await write();
  if (ok) clearDraft(key);
  return ok;
}

export const draftSize = <T,>(draft: Draft<T>) => Object.keys(draft).length;

/** Everything staged anywhere, for the marker in the tab bar. */
export function totalUnsaved(): number {
  return draftSize(loadDraft(HISTORY_DRAFT)) + draftSize(loadDraft(BROWSE_DRAFT));
}
