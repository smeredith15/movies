import { check, suite } from './harness.mjs';

/** A throwaway localStorage, plus one that refuses to cooperate. */
function fakeStorage({ throws = false } = {}) {
  const map = new Map();
  return {
    getItem: (k) => {
      if (throws) throw new Error('denied');
      return map.has(k) ? map.get(k) : null;
    },
    setItem: (k, v) => {
      if (throws) throw new Error('quota');
      map.set(k, v);
    },
    removeItem: (k) => {
      if (throws) throw new Error('denied');
      map.delete(k);
    },
    // The indexed half of the Storage interface, which is how code that has to
    // find keys by shape rather than by name walks it.
    get length() {
      if (throws) throw new Error('denied');
      return map.size;
    },
    key: (i) => {
      if (throws) throw new Error('denied');
      return [...map.keys()][i] ?? null;
    },
  };
}

export default async function run({
  loadDraft,
  saveDraft,
  clearDraft,
  commitDraft,
  ballotDraftKey,
  purgeLegacyBallotDrafts,
  draftSize,
  totalUnsaved,
  HISTORY_DRAFT,
  BROWSE_DRAFT,
}) {
  const entry = (date) => ({ date, picker: 'me', venue: 'home' });

  suite('draft: unsaved edits survive leaving the page', () => {
    globalThis.localStorage = fakeStorage();

    check('nothing saved yet reads as empty', draftSize(loadDraft(HISTORY_DRAFT)), 0);

    saveDraft(HISTORY_DRAFT, { 'dune-2021': entry('2021-10-22'), 'nope-2022': entry('') });
    const back = loadDraft(HISTORY_DRAFT);
    check('a staged date comes back', back['dune-2021'].date, '2021-10-22');
    check('so does its picker', back['dune-2021'].picker, 'me');
    check('a row touched but left blank is kept too', 'nope-2022' in back, true);
    check('both count as staged', draftSize(back), 2);

    clearDraft(HISTORY_DRAFT);
    check('clearing empties it', draftSize(loadDraft(HISTORY_DRAFT)), 0);
  });

  suite('draft: the two tabs do not collide', () => {
    globalThis.localStorage = fakeStorage();
    saveDraft(HISTORY_DRAFT, { a: entry('2024-01-01') });
    saveDraft(BROWSE_DRAFT, { b: { seen: true }, c: { wantToSee: 8 } });

    check('history keeps its own', draftSize(loadDraft(HISTORY_DRAFT)), 1);
    check('browse keeps its own', draftSize(loadDraft(BROWSE_DRAFT)), 2);
    check('the tab bar counts both', totalUnsaved(), 3);

    clearDraft(BROWSE_DRAFT);
    check('clearing one leaves the other', draftSize(loadDraft(HISTORY_DRAFT)), 1);
    check('and the total follows', totalUnsaved(), 1);
  });

  suite('draft: it never breaks the page', () => {
    globalThis.localStorage = fakeStorage({ throws: true });
    check('a storage that refuses to read yields empty', draftSize(loadDraft(HISTORY_DRAFT)), 0);
    let threw = false;
    try {
      saveDraft(HISTORY_DRAFT, { 'dune-2021': entry('2021-10-22') });
    } catch {
      threw = true;
    }
    check('and one that refuses to write does not throw', threw, false);

    globalThis.localStorage = fakeStorage();
    globalThis.localStorage.setItem(HISTORY_DRAFT, 'not json at all');
    check('corrupt stored data is ignored', draftSize(loadDraft(HISTORY_DRAFT)), 0);
    globalThis.localStorage.setItem(HISTORY_DRAFT, 'null');
    check('so is a stored null', draftSize(loadDraft(HISTORY_DRAFT)), 0);
    globalThis.localStorage.setItem(HISTORY_DRAFT, '[1,2,3]');
    check('and an array, which is not a draft', draftSize(loadDraft(HISTORY_DRAFT)), 0);
  });

  await suite('draft: a refused write keeps the work', async () => {
    globalThis.localStorage = fakeStorage();
    saveDraft(HISTORY_DRAFT, { a: entry('2024-01-01') });

    check('a refused write leaves the draft alone', await commitDraft(HISTORY_DRAFT, async () => false), false);
    check('and the staged row is still there', draftSize(loadDraft(HISTORY_DRAFT)), 1);

    check('a write that landed reports so', await commitDraft(HISTORY_DRAFT, async () => true), true);
    check('and only then is the draft cleared', draftSize(loadDraft(HISTORY_DRAFT)), 0);

    saveDraft(BROWSE_DRAFT, { b: { seen: true } });
    let threw = false;
    try {
      await commitDraft(BROWSE_DRAFT, async () => {
        throw new Error('network');
      });
    } catch {
      threw = true;
    }
    check('a write that throws is not swallowed here', threw, true);
    check('and it keeps the work too', draftSize(loadDraft(BROWSE_DRAFT)), 1);
  });

  suite('draft: a ballot draft cannot be filed under another year', () => {
    globalThis.localStorage = fakeStorage();

    const k2025 = ballotDraftKey(2025, 'me');
    const k2026 = ballotDraftKey(2026, 'me');
    check('each year gets its own name', k2025 === k2026, false);
    check('so does each person', ballotDraftKey(2025, 'her') === k2025, false);

    // The old build could write 2026's entries under 2025's name, and the next
    // load then showed that draft instead of the saved 2025 ballot. Those
    // drafts are indistinguishable from real work, so the name was changed to
    // retire them rather than trust them.
    check('the name is not the one that build used', k2025.startsWith('movies.ballot.v2.'), true);

    saveDraft(k2025, { 'best-picture': { winner: { title: 'kept' } } });
    localStorage.setItem('movies.ballot.2025.me', JSON.stringify({ a: { winner: {} } }));
    localStorage.setItem('movies.ballot.2026.her', JSON.stringify({ b: { winner: {} } }));

    purgeLegacyBallotDrafts();

    check('a draft under the old name is gone', localStorage.getItem('movies.ballot.2025.me'), null);
    check('every old-name draft is gone', localStorage.getItem('movies.ballot.2026.her'), null);
    check('the current draft survives', draftSize(loadDraft(k2025)), 1);
    check('with its contents intact', loadDraft(k2025)['best-picture'].winner.title, 'kept');

    // The staging tabs keep their own drafts; the purge is not theirs to touch.
    saveDraft(HISTORY_DRAFT, { x: { date: '2024-01-01' } });
    purgeLegacyBallotDrafts();
    check('history is left alone', draftSize(loadDraft(HISTORY_DRAFT)), 1);
  });
}