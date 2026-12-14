# Movie Nights

A two-person movie tracker and year-end ballot, deployed as a static site on
GitHub Pages with this repository itself as the database.

## How it is put together

There is no server. The page is a static build; every change it saves is a
commit to `data/` made through the GitHub Contents API with a token that lives
only in your browser. That means the full history of every edit is in `git log`,
and a bad change can be reverted like any other commit.

Because two people can be editing at once, writes use optimistic concurrency:
if the other person committed since you loaded the page, GitHub rejects the
stale write, the app re-reads their version, replays your change on top, and
retries. Records merge by id, so neither of you can clobber the other.

```
data/config.json        names, rotation size, Oscar dates, frozen years
data/watches.json       every movie watched, with who picked it and where
                        (`seq` orders a day that was put in order by hand)
data/adjustments.json   bonus picks and skips, with an optional reason
data/overrides.json     manual eligibility-year decisions — these always win
data/catalog/<year>.json  the eligible-movie pool, rebuilt by the scraper
data/additions.json     films no source listed, added by TMDB id
data/index.json         title autocomplete, rebuilt with the catalog
data/tmdb-index.json    the add-a-movie corpus, built by its own Action
data/ballots/<year>.<person>.json   one file per person per year
```

## Whose turn is it

The turn indicator is never stored — it is derived by replaying the whole
history, so it cannot drift out of sync with what you logged.

The rotation is two picks each by default. What makes it survive real life is
that a pick is matched against the picker's *own* next entitlement rather than
against the front of the queue:

- **Theater trips** are decided together, so they default to joint and consume
  nobody's turn. Either default can be overridden per entry.
- **The rotation starts where you say.** Set "Rotation starts" in Settings and
  the two-and-two cycle begins there. Earlier picks stay in the history and in
  the year's record, but they do not decide whose turn it is now — otherwise
  years of backfilled picks, and any adjustment from before, drag the current
  turn around. The Tracker says how many are being held back as history.
- **Trading** needs no special handling. Pick out of turn to catch something
  before it leaves theaters and the slot comes out of your next block — the
  other person keeps their place in the queue, and neither of you ends up ahead.
  The history marks the pick "out of turn".
- **Bets and deals** are an adjustment: an extra pick jumps the queue, a skip
  removes that person's next slot. Both take a free-text reason.

Titles autocomplete against an index of every catalogued movie, so logging a
watch links it to that year's list. The **Backfill** tab takes many rows at
once and saves them as a single commit.

## Browse

The **Browse** tab is a year's releases as a worklist: pick a year, tick what
you have seen, and rate 1-10 how much you want to see the rest.

It defaults to **Out now** — only films whose earliest US date has passed —
because the sources publish a full year ahead and a list of films nobody could
have watched yet is noise. *Coming* and *All* are a click away. Rows are newest
first; tapping one reveals dates, scores, services and the reasoning behind its
ballot year.

Ratings and ticks stage locally and save together, the same as History, and
survive leaving the page.

### What the page actually downloads

`data/catalog/<year>.json` is the full record and runs past a megabyte, most of
it cast. Anything needing cast — the ballot's actor and character categories —
must call `loadCatalogWithCast`, **not** `loadCatalog`, which prefers the
browse index and so returns films with no cast however well the enrichment ran. The GitHub contents API refuses anything over 1 MB — it returns empty
content rather than an error — so the app reads `data/browse/<year>.json`
instead, a projection holding only the fields browsing uses, at about a third
the size. It comes over raw.githubusercontent, which has no such limit, and
falls back to the full catalog for years that predate the index.

Both the importer and the refresh write it, so it never drifts from its
catalog.

### Ticking a film as seen

The tick on a Browse row records a **viewing**, not just a flag. The ballot
pool is built from viewings, so a tick that only set a flag would leave the
two disagreeing about what we had watched.

It cannot know who picked the film or on what day, so it says so: the viewing
is `picker: 'unknown'` with no date, and uses nobody's turn. It appears on
History as a row waiting to be filled in.

One thing it *can* know. Ticking a film means we watched it at or before now,
so while the film year's window is still open the viewing was certainly inside
it, and the ballot answer is set to yes. Once that ceremony has passed there is
no telling which side of it we watched on, and the answer is left for History
to settle.

### Where a rating lives

Not in the catalog. `data/catalog/<year>.json` is regenerated by the workbook
import and by the scraper, so anything written there would eventually be
overwritten. Ratings and seen ticks go to `data/marks.json`, keyed by movie
id, and the app layers them over whatever the sources said — the same
arrangement as `data/overrides.json`.

That layering has to distinguish *unset* from *set to nothing*: a rating
cleared by hand must not fall back to the workbook's value, so marks record
whether a field was set rather than whether it holds something.

### Overriding the ballot year

Expanding a row gives a ballot-year field. The override goes to
`data/overrides.json` and always beats the rules engine, surviving every
re-scrape.

The **Needs a year check** filter collects what the rules could not settle.
The honest case is a film that opened limited late in one year and has not
expanded yet: whether it counts for that year or the next depends on reaching
wide release or home before the ceremony, which has not happened. Rather than
guess a year and call it medium confidence, the engine marks it `needsReview`
and says what the answer turns on.

## History

The **History** tab is the imported watch list, grouped by release year. Two
sources feed it:

- `data/seen.json` — every movie the workbook marked as watched (729 of them,
  about 40 KB, so the page never pulls the 4.8 MB of full catalogs). The
  workbook had no date or picker columns, so these arrive as rows *waiting to
  be dated*.
- `data/watches.json` — anything logged through the app, with the full record.

Setting anything on an imported row — a date, who picked it, where we watched
it — turns it into a real watch linked to that catalog entry. A row saves as
soon as any field is touched; a date is not required. A pick recorded without
one still counts as watched and shows in the history, it just sits out of the
rotation until a date arrives, and the Tracker says how many are waiting. Edits stage up
locally and save together in one commit, so dating a year's worth of movies is
one commit rather than sixty.

Because that is a long session, staged edits are written to `localStorage` on
every keystroke and restored on the way back in. Switching tabs, reloading, or
hitting back no longer costs you the work, and the tab label carries the
unsaved count so it is visible from anywhere in the app. The save bar is
anchored to the bottom of the window rather than the top, since the rows being
filled in are usually at the foot of a long page. Watches typed by hand that matched no catalog
entry get their own section rather than being silently filed under a year.

**Add a movie** covers anything the workbook never listed. It searches TMDB by
title and adds what you pick, recording the TMDB id; a title the index does not
cover can still be typed by hand.

The search runs against `data/tmdb-index.json`, built by the Action and
committed to the repo. The page cannot query TMDB itself — the API key is a
repository secret, and anything a static page can read is public — so the
corpus is built where the key is safe and searched offline in the browser. It
is fetched on first use rather than at startup, since it is only needed when
adding a movie.

Rebuild it from the **Build movie search index** action. The index takes films
year by year, most-voted first, which keeps anything a person plausibly watched
and drops the long tail.

Three inputs control it:

| input | default | effect |
| --- | --- | --- |
| `from_year` | 1920 | earliest release year included |
| `min_votes` | 50 | the real size lever — raise it to shrink the index |
| `max_pages` | 100 | safety cap per year, 20 films a page |

`max_pages` should not normally bind; `min_votes` is what should do the
limiting. When a year does hit the cap the run says so and names the years, so
a silently truncated index is not something you have to notice yourself — an
earlier default of 8 pages quietly made the whole index a top-160-per-year
list.

Either way the entry lands in `data/added.json` — a small file, rather than
appending to a 300 KB year catalog — and the app merges it into the watched
list. The importer folds those entries into the catalogs on its next run,
marked `manual`, so they survive later re-imports.

## Two films in one evening

Every chronological list sorted with `a.date < b.date ? 1 : -1`, which claims
"a comes first" for two entries on the *same* date. A comparator that never
returns 0 for equals leaves the engine free to order them however it likes, and
in practice it reversed them — so an evening's two films read newest-first
inside a list that was already newest-first.

The lists now run newest first the whole way down — within a day as much as
across days — so the top row is always the most recent thing. Getting that
wrong is not a cosmetic matter: a list that runs backwards across days and
forwards inside one reverses the direction of time halfway down itself, and an
evening went in backwards because its top row was read as the later film.

Which film of an evening came first is decided by id, which is the order it was
logged in: `newId` starts an id with a base36 millisecond stamp. Where that is
wrong — an evening is not always logged in the order it was watched — the
**Earlier** and **Later** buttons move a pick within its own day. They name
real time, not direction, so Earlier moves a row *down*; a film sharing its
date also says which it was, *1st of 2 that day*, so neither has to be worked
out from which way the list runs.

The rotation replays forwards, through `oldestFirst`, which is the same
comparator read the other way. Display direction and replay direction are
opposite on purpose and derived from one definition, so they cannot drift.

A move renumbers the whole day rather than the pair that swapped. A day with
`seq` on only some of its entries is a day ordered half by hand and half by
when it happened to be logged, which is the ambiguity the buttons exist to
remove. An entry added later carries no `seq` and sorts last, which is right:
it was logged after the day was put in order.

The rotation replays through the same comparator. That matters — with two
picks on one evening, which one the replay sees first decides who picked out of
turn, so reordering a day moves the turn indicator with it rather than leaving
the two disagreeing.

## Correcting a pick

The Tracker lists the most recent picks with the two corrections that actually
come up: **who picked it**, and **whether it used a turn**. Getting one of
those wrong is the usual reason the rotation drifts, and fixing it there
re-derives the turn immediately — no adjustment needed to paper over it.
Switching a pick to "Both" frees the turn automatically, since joint picks
never consume one.

Use an adjustment for something that genuinely happened off-rotation — a bet, a
deal, a forfeited pick. Use an override here when the record is simply wrong.

## Which year a movie counts for

The rules live in `shared/eligibility.js`, which both the app and the scraper
import, so there is exactly one implementation:

1. **A festival premiere never sets the year.** Only a US release does.
2. **The year is when it was reasonably available to us at home** — the earlier
   of its expanded theatrical run or its home/streaming release.
3. **A late-December limited run still counts for that year** if it expanded or
   hit home before the Oscars that close the year. If it expanded after, it
   rolls forward.
4. **A season is ~15 months**, running 1 January through the following
   ceremony, but a movie is only ever on the ballot for the year it was
   released.
5. **Foreign-language films and documentaries must earn their place** — a US
   theatrical release, an Oscar nomination, or the fact that we watched it.

Every verdict carries a confidence level and the reasoning that produced it.
Anything below high confidence lands in a review queue. A manual override in
`data/overrides.json` always wins and survives every re-scrape, because the
scraper writes only to `data/catalog/` and never touches overrides.

## The award categories

`data/categories.json` holds all 25 categories, imported from the workbook's
`Awards` sheet. Each one records what it asks for and what it is worth:

| type | what you pick | needs a movie |
| --- | --- | --- |
| `movie` | a movie from the eligible pool | yes |
| `person` | an actor — the movie rows expand to show cast | yes, unless custom |
| `character` | a character — the movie rows expand to show roles | yes, unless custom |
| `movieText` | a movie, then type the answer, prompted by `textLabel` | yes |
| `free` | nothing from any list — just type it | no |

The rules for each type live in `shared/entryTypes.js`, including
`validateEntry`, which is what decides whether a filled-in slot is usable.

Best Animal is `movieText` rather than `character` because cast lists rarely
name the animals, so free text is the only thing that reliably works. Best
Scene, Biggest Twist and Best Original Song work the same way. Every category
also accepts a write-in.

One category, Most Thought We'd See—But Didn't, draws from the movies we did
*not* see (`pool: unwatched`).

### Ballot shape

Every category has the same structure: **one winner and up to four honorable
mentions**, unranked and optional. That never varies — what varies is whether
those slots are worth anything.

### Scoring

Point values differ by category on purpose. Favorite pays 5 for the winner and
3 per honorable mention; Saddest and Scariest pay 2 for the winner and nothing
for mentions; Strangest Role pays 1. Six categories — Least Favorite, Least
Favorite Character, Most Thought I'd Like More, Most Overrated, Probably Didn't
Get It, and Most Thought We'd See—But Didn't — score nothing at all. All of
them still offer the full five slots and still appear in the reveal.

That asymmetry is deliberate, not a gap in the data. The points feed a rewatch
day, so a category worth more would pull the day toward its genre — the reason
Saddest pays nothing for mentions is that we didn't want to flood the pool with
sad movies.

### The five custom categories

The unnamed rows at the bottom of the `Awards` sheet are the categories we each
invent on the day. They are stored as five slots (`custom-1` … `custom-5`) with
empty names, marked `nameEditable`, `typeEditable` and `perPerson`: the name,
the type and the picks are all chosen at voting time and saved on that person's
ballot rather than in the shared list, so you each make up your own without
seeing the other's. Each pays 1 for the winner.

All five types are available to them, and two rules are relaxed because a
made-up category does not behave like a fixed one:

- An actor or character in a custom category only *optionally* names a movie,
  since these are often about someone's whole year rather than one performance.
- The `free` type bypasses the movie list altogether — no eligible-movie pool,
  no cast expansion, just a typed answer. That is the escape hatch for a
  category that is not about any particular movie.

## Reading the release schedule

firstshowing.net carries the wide/limited distinction in its **markup**, not
its text. Its own legend says:

> Bold = Nationwide Release — (Non-Bold = Limited or Streaming)

Each film is an `<a class="showTip">`, wrapped in `<strong>` when it is a
nationwide opening, followed by a qualifier in `<em>` brackets:

```html
<h4>January 9</h4>
<p class="sched">
  <a ...><strong>All That's Left of You</strong></a> (<em>Expands</em>)<br />
  <a ...>Dead Man's Wire</a> (<em>Theaters</em>)<br />
```

Reading that page as flattened text loses both signals, which is exactly what
the eligibility rules depend on — so `scripts/firstshowing.mjs` parses the DOM.
The qualifiers, taken from a census of a full year:

| qualifier | meaning |
| --- | --- |
| *(none)*, bold | nationwide opening |
| *(Expands)* | widening from an earlier limited run — this is rule 4 |
| *(Theaters)* | limited theatrical |
| *(VOD)*, *(Theaters + VOD)* | home release, possibly alongside theaters |
| *(Netflix)*, *(Prime Video)*, *(Hulu)*, … | streaming debut on that service |
| *(Re-Release)*, *(IMAX Re-Release)*, *(Fathom)* | a revival, excluded |
| *(IMAX Only)*, *(Dolby Cinema Only)*, *(+ IMAX)* | format only — still theatrical |
| *(until February 1)* | limited engagement, still theatrical |
| *(Friday)*, *(Wednesday)* | weekday marker, not a film |

Poster art comes along for free in each link's `data-url`.

Run **Probe release sources** after either site changes layout. It reports
structure, the qualifier census and duplicates, and writes nothing to `data/`.

## The ballot

Pick a year and vote: one winner and up to four honorable mentions per
category, saved to `data/ballots/<year>.<person>.json`. The two ballots are
separate files and are never shown side by side.

### What is eligible

A **frozen** year is settled — its pool is whatever was on the ballot at the
ceremony, taken from that year's Awards sheet. 2024 and 2025 are frozen, with
68 and 76 films.

An **open** year fills as you watch. A film joins once a viewing puts it inside
the window, and a viewing decides that in one of two ways:

- **By its date** — watched on or before the ceremony that closes the film
  year, and it counts. `KNOWN_OSCAR_DATES` has every ceremony back to 2012.
- **By saying so.** Much of the old history records only that we saw
  something, not which day. The Ballot toggle on each History row overrides
  the date: Auto follows it, Yes and No state it outright.

With neither a date nor an answer there is nothing to go on. That reads as
`unset` and shows a **ballot?** badge rather than quietly resolving to "no".

### Filling gaps

The Awards sheets have holes — a film watched in the window that nobody wrote
down. **Add a movie to this ballot** puts one back, recorded in
`data/ballot-extras.json`, which also holds removals. That is a gap in the
record being fixed, not a rule being broken, so it wins over everything else.

A ballot-year override on the Browse tab moves a film between years, and the
pool follows it.

## Rating what you watched

Two axes, scored apart. **Artistry** is how well the film is made; **enjoyment**
is what it did for you. Keeping them apart is the point — a film can be admired
and not enjoyed, and the system is built so it can be both on the record rather
than averaging the disagreement away.

Everything is scored 1–10 on a slider, half a point at a time, and **a film's
score is its own**: it comes off the 1–10 scale and nothing else, so rating a
new film never moves a number you have already set. Ratings live in
`data/ratings/me.json` and `data/ratings/her.json`, one file each, because the
plot's ranked view places a film among *your own* library and mixing the two
shelves would measure each of you against the other's taste.

### Artistry

Six craft components — writing, direction, performances, visuals, editing and
sound, ambition — weighted by what kind of film it is. A quiet character study
is not marked down for having no spectacle, and a slapstick comedy is not asked
for emotional depth. Picking a template loads its weights; **Adjust the weights
for this film** moves them for that film alone, because the weights are
snapshotted onto the rating. Editing a template never reaches back and changes
a score you already gave.

**The scale is named, not numbered.** "Was the editing a 7 or an 8" is a
question you cannot answer until your eye is trained; "which of these five
sentences is true" is one you can answer from the first film:

| | |
|---|---|
| **1–2 Broke it** | Pulled me out of the film; actively wrong |
| **3–4 Weak** | I noticed it, and it was not working |
| **5–6 Invisible** | Did not notice anything; nothing went wrong |
| **7–8 Noticed, and good** | Caught my attention doing something right |
| **9–10 The reason to watch** | Among the best of this I have seen |

The middle rung is the load-bearing one. Not noticing a craft is not a failure
to rate it — invisible editing is the classical ideal, and it belongs in the
middle of the scale rather than nowhere on it. The cost is honest and worth
naming: brilliant invisible work and merely adequate work both land at 5–6.
That is the true resolution of an untrained eye, and as yours sharpens the
scores will spread upward on their own.

**Sub-items.** Each craft carries three to six things to look for — premise,
dialogue, structure, character work, ending and a line that stuck, under
writing; staging, camera, tone, pacing and a shot that stuck, under direction;
and so on. Each is unmarked by default and can be set a strength (▲) or a
weakness (▼). They exist as much to teach the eye as to move the number, so
every one comes with a line explaining what it means, collapsed under **What to
look for** — a craft you cannot yet read gets items concrete enough to watch
for next time.

The keys are stored in the ratings files, so a test pins the list. Adding to it
is fine; renaming a key would quietly drop a mark and move a score that was
already settled, and the test makes that a deliberate act rather than an
accident.

Unmarked means *not in play or unremarkable*, which solves the twist problem
for free — a film without a twist is simply never marked on one, exactly as a
film that was not going for laughs never declares that aim.

The marks move the craft score by the **mean of them, shrunk toward no
opinion**: `2 × (▲ − ▼) ÷ (marks + 1)`. Dividing by one more than the number of
marks is what makes more evidence count for more — a single strength moves half
as far as four of them — while keeping the swing bounded whether a craft has
three sub-items or six, so a six-item craft can never outswing a three-item
one. Mixed marks cancel, so a brilliant premise and a bad ending leave the film
back at whatever you said it was. The ceiling is one full rung: a craft you
marked all the way up climbs from *invisible* to *noticed, and good*, and no
further. The base score stays the statement; the marks are the evidence for it.

Seeing the gap between the two is the point. If six marked strengths push a 6
up to 7.3 and that feels wrong, the 6 was wrong — and noticing that is the
whole exercise.

**Not its game.** Any craft can be dropped, and the remaining weights
renormalise to carry the whole film, so a chamber drama attempting nothing
visual is not marked down for it. This is the same courtesy the aims already
extend on the enjoyment side, which the artistry axis went without. Dropping a
craft clears its marks, so nothing is scored in secret, and at least three must
stay in play — below that, artistry is being read off too little to mean
anything.

**Calibration.** Each craft shows your own middle across the films you have
rated and your own high-water mark, by name. The scale means what you have made
it mean, and that is the only yardstick there is. It is shown and never
applied: a film's score stays its own.

### The review

Two fields, asked in the same breath, of every film:

> **Best thing in it** — even in a bad one
> **What held it back** — even in a great one

This is the anti-cynicism mechanism, and the cause it addresses is structural
rather than moral. Specificity is easier in the negative register — "the
dialogue clunks" lands, "the dialogue was good" sounds like nothing — so a
reviewer hunting for something precise to say drifts sour by default. It is a
status move: noticing flaws reads as expertise. The corrective is not restraint
but symmetry. Someone who can say precisely why a cut landed is more expert
than someone who can only say it was clumsy, and treating "I could not name
anything good" as an **unfinished review** rather than a damning one is the
whole defence.

Neither is required to save. A prompt you cannot get past stops being a
discipline and starts being a toll, paid in whatever words clear it — the
asking is the mechanism, and the asking happens either way. Ratings put down
**from memory** are listed for a rewatch, which is the natural time to fill
them in.

### Enjoyment

Absorption (25%), payoff (50%) and staying power (25%).

Payoff is the interesting one. You declare what the film was *going for* before
you score it, so the weights cannot be bent to justify a number you already have
in mind. Declared aims always count, successes and failures alike. An aim the
film earned without promising is a **bonus**, and a bonus only counts if it
raises the payoff — a film is never punished for a strength nobody asked of it.

The aims are combined with a Lehmer mean rather than an average, so a film's
peaks carry further than its flops without erasing them.

Staying power cannot be scored on the night. Until it is, enjoyment is
renormalised over the other two and flagged **provisional**; the tab lists the
films a week has passed on.

### The overall score

One number out of two axes, as 0–100, 0–10 or half-stars.

Each axis is read as a position either side of the middle of your library,
running −1 (worst you have rated) to +1 (best). **The middle of the plot is 50**
— that anchor holds on every setting and is the one thing never allowed to
move.

The two are combined with a **power mean** rather than an average, so the
stronger axis counts for more. That is the same principle the aims already use
one level down, and it is what stops a film that is the best of its kind on one
axis from being dragged back to the middle by the other:

| Artistry | Enjoyment | Overall |
|---|---|---|
| 100 | 100 | **100** |
| 100 | 90 | 95 |
| 100 | 50 | 82 |
| 30 | 100 | 79 |
| 25 | 100 | 78 |
| 100 | 0 | **78** |
| 75 | 75 | 75 |
| 50 | 50 | **50** |
| 25 | 25 | 25 |
| 0 | 0 | **0** |

**Peak** is the single knob, default 2.75, adjustable under *how the overall score
is shaped*. At 1 it is the plain average, where the two axes cancel out exactly
and a film can top one axis and still land at 50. Above 1 the contours bow away
from the corners, and topping your library on one axis puts a hard floor under
the film — **78 at the default setting**, whatever it does on the other. At
exactly 2 the contours are circles centred on the worst corner; the default
sits past that, so they bow a little further towards a square.

Three consequences, all deliberate:

- **Nothing reaches the top without being near the top on both axes**, on any
  setting, because a mean with a weak side is still short of the maximum.
- **It is generous in the middle**: a lopsided pair beats an even one of the
  same average. That is what rewarding peaks means. Peak 1 turns it off.
- **It is monotone at every setting**, with no cap and no special case, so
  raising one of your own scores can never lower the total. A test sweeps the
  whole square at three settings to prove it.

There is no cliff anywhere: the steepest the score moves is **under one point**
per point of axis, at the edge of the plot, and half that at the centre. A film
at artistry 25 / enjoyment 100 scores 78.3, and at artistry 30 it scores 78.7.

Nothing is ranked or renormalised. Two films with the same six craft scores and
the same enjoyment get the same overall, today and after another hundred films.
The cost of that is that the 1–10 scale only means what you make it mean, which
is what the calibration-drift warning is for: once there are ten ratings, the
tab watches your averages and says so if they creep up.

### Overriding a number

Any of the three — artistry, enjoyment, overall — can be overwritten. The
calculation is kept and shown beside it, because an override is a second opinion
and not an erasure. An overridden **axis** is what ranks, since that is your
considered answer for that axis; an overridden **overall** changes nothing for
anybody else.

### The plot

Artistry across, enjoyment up, one mark per rating, with the four quadrants
labelled. **Scores** plots the 1–10 scores against the library median and is the
default, with the crosshair fixed at 5.5 — the middle of the scale, and where
the overall score comes out at 50 — so the quadrants mean the same thing on the
first film as on the hundredth. **Ranked** plots percentiles, which place each
film among the rest without affecting what it scored. The dashed lines are the real overall-score
contours, solved rather than sketched, so they appear only on Scores — the view
the score is actually computed in — rather than being drawn as decoration. They bow away from the corners rather than
running straight, which is the peak weighting made visible — and the 50 line
simply stops once one axis alone is enough to carry a film past it.

Three genres carry a colour and no more. A scatter puts every colour beside
every other, and past three the hues stop being reliably distinguishable — for a
colourblind reader first and then for everyone. The rest share a neutral, told
apart by shape: a square for a genre outside the top three, a faded circle for a
rating made from memory. A hollow mark is provisional.

### Scoring from memory

A rating can be marked **scored from memory** — the old log, written down long
after the fact. Those are held at arm's length: faded on the plot, their genre
not colour-coded, and listed as worth revisiting.

## Watching something alone

A viewing records who was in the room. Absent means both of you, which is what a
movie night is. **Scotty alone** or **Shelby alone** makes it solo, and a solo
viewing is not a pick: it takes nobody's turn and never reaches the ballot,
whatever else is set on it. It is still part of the history, and it can still be
rated — the ratings are yours, not the household's.

## Rebuilding the catalog

On demand, never on a schedule:

```bash
npm run refresh-catalog -- --year 2026            # writes data/catalog/2026.json
npm run refresh-catalog -- --year 2026 --dry-run  # report only
```

The same script runs as a GitHub Action, which is how the app triggers it —
the TMDB key is a repository secret and a static page cannot hold one. Sources are firstshowing.net for theatrical dates and the Wikipedia
streaming lists for everything else; both are defined in `scripts/sources.mjs`.

### TMDB as a check, not just a source

Every entry is looked up on TMDB and must come back as a **film of the right
title within a year of the one we think it is**. Anything else is recorded as
`tmdbVerified: false` with the reason, and shows in Browse under **Not
confirmed**.

This matters because the scrapers read pages written for people. A Wikipedia
article covering a service's whole slate mixes series with films; a mis-parsed
row becomes a title that was never a film. The earlier matcher took the most
popular result for any query, so those entries were handed confident matches to
unrelated films — worse than no match, because nothing downstream could tell.

### Fixing a match by hand

When TMDB cannot find a film — or finds the wrong one — paste its id into the
**TMDB id** field on the expanded Browse row and press **Apply**. There is a
link beside it to look the film up. The id is stored in `data/overrides.json`
alongside any ballot-year correction, so it survives every rebuild, and the
refresh **uses it directly without searching**.

The run is followed by id, not by time. A dispatch does not say which run it
created, so the page used to look for one created after the moment it asked —
but that moment came from the browser's clock and `created_at` comes from
GitHub's, truncated to the second. A browser a second and a half fast made
every real run look older than the request that started it, and the page waited
on a run that had already finished and committed. Noting which run was newest
before dispatching needs no clocks at all. And following the run is only ever a
progress report: when it cannot be recognised the page asks the data directly,
so a missed run costs a slower answer rather than a wrong one.

Apply waits for the data, not for the run. A run pushes its commit and reports
success seconds later, while `raw.githubusercontent.com` can still be serving
the previous file — so reloading the moment the run goes green reliably reloads
the old data, and a button that worked perfectly looks like one that does
nothing. It reads until the pinned id comes back, then shows the new title.

Apply does the whole round trip rather than only storing the number. The TMDB
key is a repository secret, so nothing in the browser can fetch a film: the
page saves the id, dispatches the refresh workflow for that one entry, follows
the run, and reloads the row when it lands — about a minute. Storing the id and
leaving it to a refresh someone has to remember to run looks, from the row,
exactly like a field that does nothing.

The id is what makes a one-entry run possible:

```bash
npm run refresh-catalog -- --year 2026 --only inarritu-s-digger-2026
```

`--only` names catalog ids, skips the scrape entirely, and ignores
`detailsUpdated` for the entries named — asking about an entry is itself the
reason to go and look again. Two API calls rather than seven hundred.

A pinned id also **corrects the title**. The schedule pages bill films the way
a trailer does — "Iñárritu's Digger", "Pixar's Hoppers" — which is both why the
search failed and why the row would otherwise keep the wrong name after being
resolved. The previous title is kept as `titleWas` so a row that renames itself
is still recognisable. A searched match is never renamed: the search already
required the titles to agree, so every near-miss would start rewriting the
catalog.

The `id` never changes, whatever happens to the title. Everything that points
at an entry — the override itself, a seen tick, a watch, a ballot vote — is
keyed on it, so the slug has to outlive the name it was derived from.

This is the same arrangement as the tv_votes repo, which leaves an unmatched
show alone for a human to paste the right id into.

### A film no source listed

Pinning an id onto a row only works when there is a row. When firstshowing and
every streaming list missed a film there is nothing to pin to, and the only way
in was to wait for a source to catch up.

**Missing a film?** on Browse takes a TMDB id — or the link it was copied from,
which is what people actually have — and the rest is the path a pasted id
already took: the id goes into `data/additions.json`, the same one-entry run
fetches the detail, and the row appears with its real title.

The entry's id is `tmdb-<id>-<year>` rather than a title slug. Every other id
is a slug, but a slug needs a title and the point here is that there is not one
yet; an id that changed once the title arrived would orphan the override, the
seen tick, the watch and the ballot vote that point at it. The entry is
`manual`, so a full rebuild keeps it while the sources still do not list it,
and the addition is kept rather than consumed — it is the record of why a film
nothing lists is in the catalog at all.

Two things worth knowing. A film already in the catalog under a title we failed
to recognise is matched on its TMDB id, so adding it does not make a second
copy. And `recompute` may give it a different `computedYear` than the year it
was added to, if TMDB's dates disagree — it stays in the year you put it in,
and the ballot-year control settles which year it counts for.

### The two search indexes

The Tracker's title box searches `data/index.json`, which is nothing but a
reshape of the catalogs — id, title, year, seen — so the refresh rebuilds it
every run. It has to: it was originally written once by the workbook import and
nothing rebuilt it afterwards, so a year gained four hundred films while the box
that searches them went on offering a snapshot from the day of the import. A
film resolved by hand minutes earlier could not be found under any name, and
nothing about that looked broken.

**Add a movie** searches `data/tmdb-index.json` instead, which is a different
thing for a different job: films TMDB knows about that our catalogs do not. It
costs API calls, so it keeps its own Action — run **Build movie search index**
when it needs refreshing.

### When a detail is pulled again

Staleness is a timestamp — `detailsUpdated` — not a question about which fields
are present. `--stale-days` sets the window, 30 by default, and `--force`
ignores it.

The earlier version asked "does it already have cast or an overview?", which
meant a newly collected field could never backfill: every entry already had
cast, so the fetch was skipped and `overview` stayed empty for 691 of 718
films. A timestamp does not care what we decided to collect this week.

Verification is not cached by the presence of an id. An entry that holds a
TMDB id but has never been confirmed — everything matched by the earlier,
looser matcher — is checked again, because an id is not evidence of having
been checked. A failed check keeps whatever metadata the entry already had but
says where it came from, since dates and cast derived from a wrong match are
wrong in a way nothing else reveals.

Entries that fail are kept rather than dropped. TMDB misses things too, and a
wrong exclusion is harder to notice than a wrong inclusion sitting in a filter.

`section` on a source in `scripts/sources.mjs` restricts reading to tables
under a matching heading, which is how Peacock's page is kept to its films.

### TMDB

`TMDB_API` is a repository secret, read by the Action and **never shipped to
the browser** — anything the static page can read is public, so a secret cannot
reach it.

Add it under **Settings → Secrets and variables → Actions**, in the
*Repository secrets* tab. Not Codespaces, not Dependabot, and not the
*Variables* tab beside it — none of those reach `secrets.TMDB_API`. Either
credential works: a v3 API key (32 hex characters, sent as a query parameter)
or a v4 read access token (a JWT, sent as a bearer header). The workflows
detect which one they were handed.

Both TMDB workflows run `scripts/check-tmdb-secret.mjs` first, which fails with
the list of things to check rather than leaving an empty variable behind.

TMDB supplies what the scrapers cannot: US release dates *by type*, plus cast
and characters. That typing is the whole game — a schedule page says a title
appeared on some date, while TMDB says whether that was a festival premiere, a
limited run, a wide run or a home release, which is exactly the distinction the
eligibility rules turn on. TMDB dates therefore take precedence over scraped
ones, and the rules are re-run afterwards; anything that changes year is
reported rather than silently moved.

The cast it returns is also what the ballot's actor and character categories
need.

Two modes:

```bash
npm run refresh-catalog -- --year 2026                 # scrape sources, then enrich
npm run refresh-catalog -- --year 2026 --enrich-only   # only fill in what is there
```

The **Refresh catalog** action defaults to the full run. `enrich` is the
narrower option: it fills in dates and cast for entries that already exist and
adds nothing, so a catalog built only from the workbook stays only as complete
as the workbook.

A full rebuild regenerates every entry from its sources, which means anything
that did *not* come from a source — a tick, a rating, an Oscar nomination, a
frozen ballot place — has to be carried across explicitly. `carryOver()` is
that guarantee, and it is tested, because losing it would be invisible until
someone noticed a year of ratings had reset.

`--enrich-only` matters most right now: entries imported from the workbook have
no release dates at all, so the rules engine cannot judge their year until TMDB
fills them in.

## Setup

1. **Settings → Pages → Source: GitHub Actions.**
2. Create a fine-grained token at
   [github.com/settings/personal-access-tokens](https://github.com/settings/personal-access-tokens/new),
   scoped to this repository, with **Contents: read & write** and
   **Actions: read & write**. Paste it into the app's Settings tab. Each of you
   does this once per device; it is stored in browser localStorage only.

   Repository *access* and repository *permissions* are separate sections, and
   every permission starts at No access — picking the repository grants nothing
   by itself. A token with only Contents saves watches, ballots and overrides
   perfectly well and is refused the moment you press **Apply** on a TMDB id,
   which looks like a broken token rather than a missing checkbox. Settings
   checks for it when the token is pasted and says so.
3. Optionally add `OMDB_API_KEY` under Settings → Secrets → Actions.

```bash
npm install
npm run dev     # local development
npm test        # 717 assertions over the rules, the rotation and the parsers
npm run build
```

## Installing it

The site is a progressive web app, so it installs from itself — there is no
store listing and nothing to sign. On an iPhone, open it in Safari and tap
**Share → Add to Home Screen**; on Android, Chrome offers **Install app**; on a
computer, Chrome and Edge show an install button in the address bar. It then
launches full screen with its own icon, indistinguishable from a native app
until you look for a native app's ability to do anything offline.

Which it deliberately cannot, past the code itself. `public/sw.js` serves the
hashed bundles from a cache — their names change whenever their contents do, so
a cached one can never be wrong — and asks the network first for everything
else, falling back to a cache only when there is no network. Nothing off this
origin is touched at all: the ledgers read from `raw.githubusercontent.com` and
every save goes to the Contents API, and both must reach the real thing. An app
that answered a watch list out of a cache would show one of us a version the
other had already changed, which is the failure the whole optimistic-concurrency
dance exists to prevent.

The token is browser storage, so an installed copy counts as a fresh browser and
asks for one the first time.

`index.html` links the manifest with a version query, and the worker refuses to
answer for it at all. Both exist because a cached manifest describes an app that
may no longer be the one here — and the symptom is not a stale name or icon but
an install button insisting the app is already installed, beside an Open that
cannot open anything. Bump the query whenever the manifest's identity changes.

The manifest carries an explicit `id`. Without one an app's identity is its
resolved `start_url`, and Chrome keeps a registration under that key which
survives both uninstalling the app and clearing the site's data — leaving an
install button that insists the app is already installed, next to an Open that
cannot open anything. Changing the `id` mints a new identity and gets past it.
It also decouples identity from `start_url`, so that can move later without
orphaning an installed copy. Changing it again would orphan the copies
installed under the old one, which then need removing by hand.

`tools/make_icons.py` draws the icons (a clapperboard, in the app's own accent
and ink) and needs `pillow`. Run it again only if the shape or the colours
change; the PNGs are committed.

## The imported workbook

`scripts/import-workbook.py` is a one-time import of the original
`2023 movies.xlsx`. It produced `data/catalog/2011.json` through
`data/catalog/2025.json` — 5,408 titles, 685 of them marked seen — plus
`data/categories.json`, the 25 award categories and their scoring.

The workbook is a watchlist, not a pick log: it records *which* movies exist in
each release year and which ones we saw, but never *when* we saw them or *who
picked them*. Turn history therefore cannot be backfilled and starts fresh.
What is preserved is the per-year record of what we watched, which is what the
ballot needs.

`data/catalog/2024.json` also carries RT critic and audience scores recovered
from the `2024 Awards` sheet, and marks the 68 titles that were on that frozen
ballot. It is the only year with a frozen pool in the workbook.

Imported rows have no release dates, so the rules engine cannot re-derive their
year — the sheet they came from is the authority until a catalog refresh fills
the dates in. They are marked `confidence: medium` for that reason.

## Not built yet

- **The rewatch day.** The point totals are meant to drive a rewatch day, which
  nothing builds yet. Once the ballot exists, this is the natural next piece:
  tally both ballots, apply the per-category weights, and produce the lineup.
- **Live parser validation.** The scrapers are unit-tested against fixtures but
  have never run against the live pages, because the machine they were written
  on had no outbound network. The first real run will report what it found and
  warn loudly if a layout has shifted.
