import { check, suite } from './harness.mjs';

export default function run(R) {
  const to4 = (x) => Number(x.toFixed(4));
  const drama = R.templateById('drama').craftWeights;
  const comedy = R.templateById('comedy').craftWeights;
  const aims = (...pairs) => pairs.map(([aim, score]) => ({ aim, score }));

  // ---- the eleven cases the spec ships with -----------------------------

  suite('rating: artistry is the craft scores under the template weights', () => {
    check(
      'spec 1 — drama',
      to4(R.artistry({ writing: 9, direction: 8, performances: 9, visuals: 7, editingSound: 7, ambition: 8 }, drama)),
      8.45
    );
    check(
      'spec 2 — comedy',
      to4(R.artistry({ writing: 7, direction: 7, performances: 9, visuals: 6, editingSound: 9, ambition: 5 }, comedy)),
      7.65
    );
    check('every template adds up to 100%', R.TEMPLATES.every((t) => Math.abs(R.CRAFT.reduce((s, c) => s + t.craftWeights[c], 0) - 1) < 1e-9), true);
  });

  suite('rating: payoff weights an aim by how well it landed', () => {
    check('spec 3 — two declared aims', to4(R.payoff(aims(['emotionalImpact', 9], ['ideas', 8]), []).value), 8.5294);
    check('spec 6 — a single aim is itself', to4(R.payoff(aims(['laughs', 9]), []).value), 9);
    check('spec 7 — a declared aim that failed still counts', to4(R.payoff(aims(['laughs', 4], ['romance', 9]), []).value), 7.4615);
    check('spec 10 — k = 0 is a plain average', to4(R.lehmer([4, 9], 0)), 6.5);
    check('spec 10 — k = 1 leans towards the peak', to4(R.lehmer([4, 9], 1)), 7.4615);
    check('spec 10 — k = 2 leans harder', to4(R.lehmer([4, 9], 2)), 8.1753);
  });

  suite('rating: a bonus aim counts only when it lifts the result', () => {
    const r8 = R.payoff(aims(['a', 9], ['b', 8]), aims(['c', 9], ['d', 7]));
    check('spec 8 — the high bonus is taken', to4(r8.value), 8.6923);
    check('spec 8 — and named', r8.counted.join(','), 'c');
    const r9 = R.payoff(aims(['a', 8], ['b', 8]), aims(['c', 8]));
    check('spec 9 — a tie is not a lift', to4(r9.value), 8);
    check('spec 9 — so it is not counted', r9.counted.length, 0);
    check(
      'the order they were entered in does not matter',
      to4(R.payoff(aims(['a', 9], ['b', 8]), aims(['d', 7], ['c', 9])).value),
      8.6923
    );
    check('a bonus below the mean leaves it alone', to4(R.payoff(aims(['a', 9]), aims(['b', 2])).value), 9);
  });

  suite('rating: enjoyment waits a week before it is final', () => {
    const p = R.payoff(aims(['emotionalImpact', 9], ['ideas', 8]), []).value;
    const full = R.enjoyment(6, p, 9);
    check('spec 4 — complete', to4(full.value), 8.0147);
    check('spec 4 — and not provisional', full.provisional, false);
    const part = R.enjoyment(6, p, null);
    check('spec 5 — provisional', to4(part.value), 7.6863);
    check('spec 5 — and says so', part.provisional, true);
    check('spec 6 — a single aim end to end', to4(R.enjoyment(9, R.payoff(aims(['laughs', 9]), []).value, 7).value), 8.5);
  });

  suite('rating: percentiles share a place on a tie', () => {
    const lib = [5, 7, 7, 8];
    check('spec 11 — the bottom', R.percentile(5, lib), 12.5);
    check('spec 11 — the tied pair', R.percentile(7, lib), 50);
    check('spec 11 — the top', R.percentile(8, lib), 87.5);
    check('a lone film is its own middle', R.percentile(6, [6]), 50);
    check('float noise does not split a tie', R.percentile(0.1 + 0.2, [0.3, 1]), 25);
  });

  // ---- the overall band ---------------------------------------------------

  const o = (a, e, shape) => R.overallFromAxes(R.axisFromPercentile(a), R.axisFromPercentile(e), shape);

  suite('overall: the anchors hold whatever the shape', () => {
    check('best in the library on both is 100', to4(o(100, 100)), 100);
    check('worst on both is 0', to4(o(0, 0)), 0);
    check('the middle of the plot is 50', to4(o(50, 50)), 50);
    check('and stays 50 at every peak setting', [1, 1.5, 2, 3, 4].map((peak) => to4(o(50, 50, { peak }))).join(','), '50,50,50,50,50');
    check('the shape is symmetric between the axes', to4(o(90, 40)), to4(o(40, 90)));
  });

  suite('overall: topping one axis puts a floor under a film', () => {
    check('best made, worst to sit through', to4(o(100, 0)), 77.7203);
    check('and the other way round', to4(o(0, 100)), 77.7203);
    check('which is the stated floor', to4(R.floorForATopAxis()), 77.7203);
    check('no film with a top axis falls below it', [0, 10, 25, 50, 75].every((e) => o(100, e) >= 77.7), true);
    check('a plain average would have left it at the middle', to4(o(100, 0, { peak: 1 })), 50);
  });

  suite('overall: the weak axis moves it smoothly, never in jumps', () => {
    check('artistry 25 with top enjoyment', to4(o(25, 100)), 78.3405);
    check('artistry 30 with top enjoyment', to4(o(30, 100)), 78.7396);
    check('five percentile points are worth under a point', o(30, 100) - o(25, 100) < 1, true);
    let worst = 0;
    for (let a = 0; a <= 100; a++) {
      for (let e = 0; e < 100; e++) {
        worst = Math.max(worst, Math.abs(o(a, e + 1) - o(a, e)), Math.abs(o(e + 1, a) - o(e, a)));
      }
    }
    check('and nowhere on the plot is a point worth more than one', worst < 1, true);
  });

  suite('overall: the top of the scale needs both axes', () => {
    check('excellent at one thing, middling at the other', to4(o(100, 50)), 81.7375);
    check('which is short of the top', o(100, 50) < 90, true);
    check('still short with the weak axis at the median', o(100, 51) < 90, true);
    check('near the top on both gets there', o(99, 99) > 98, true);
    check('nothing short of both does', [50, 70, 90, 95].every((e) => o(100, e) < 99), true);
  });

  suite('overall: raising a score never lowers the total', () => {
    let worst = 0;
    const N = 120;
    for (const peak of [1, 2, 4]) {
      for (let i = 0; i <= N; i++) {
        for (let j = 0; j <= N; j++) {
          const u = -1 + (2 * i) / N;
          const v = -1 + (2 * j) / N;
          const here = R.overallFromAxes(u, v, { peak });
          if (i < N) worst = Math.min(worst, R.overallFromAxes(-1 + (2 * (i + 1)) / N, v, { peak }) - here);
          if (j < N) worst = Math.min(worst, R.overallFromAxes(u, -1 + (2 * (j + 1)) / N, { peak }) - here);
        }
      }
    }
    check('over the whole square, at every setting', worst >= -1e-12, true);
    check('a peak below 1 is clamped rather than allowed', to4(o(100, 50, { peak: 0.2 })), to4(o(100, 50, { peak: 1 })));
  });

  suite('overall: the one knob does what it says', () => {
    check('at 1 it is the plain average', to4(o(100, 50, { peak: 1 })), 75);
    check('at 1 the two axes cancel exactly', to4(o(75, 25, { peak: 1 })), 50);
    check('turning it up lifts the lopsided film', o(100, 50, { peak: 3 }) > o(100, 50, { peak: 2 }), true);
    check('and turning it down lowers it', o(100, 50, { peak: 1.5 }) < o(100, 50), true);
    check('and raises the floor under a top axis', R.floorForATopAxis({ peak: 3 }) > R.floorForATopAxis({ peak: 2 }), true);
    check('an even pair is untouched by it', to4(o(75, 75, { peak: 4 })), 75);
    check('scores outside the library range are clamped, not extrapolated', to4(R.overallFromAxes(4, 4)), 100);
  });

  // ---- scales -------------------------------------------------------------

  suite('rating: one number, three scales', () => {
    check('0–100 is whole numbers', R.formatScore(77.7164, 'hundred'), '78');
    check('0–10 keeps a decimal', R.formatScore(77.7164, 'ten'), '7.8');
    check('stars land on a half', R.formatScore(77.7164, 'stars'), '4');
    check('and round to the nearest half', R.toScale(85, 'stars'), 4.5);
    check('a perfect score is five stars', R.toScale(100, 'stars'), 5);
    check('the floor is none', R.toScale(0, 'stars'), 0);
    check('typing on one scale stores one scale', R.fromScale(4.5, 'stars'), 90);
    check('and on the ten scale too', R.fromScale(7.8, 'ten'), 78);
    check('a half lands on the fifth star', R.starFills(85).join(','), '1,1,1,1,0.5');
    check('four flat', R.starFills(80).join(','), '1,1,1,1,0');
    check('two of five', R.starFills(40).join(','), '1,1,0,0,0');
    check('all of them', R.starFills(100).join(','), '1,1,1,1,1');
    check('none of them', R.starFills(0).join(','), '0,0,0,0,0');
    check('a half on its own', R.starFills(10).join(','), '0.5,0,0,0,0');
    check('and it always comes to five', R.starFills(63).length, 5);
  });

  // ---- overrides and the library -----------------------------------------

  const film = (id, craft, absorption, aimScore, staying, extra = {}) => ({
    id,
    filmId: id,
    title: id,
    templateId: 'balanced',
    craftWeights: R.templateById('balanced').craftWeights,
    craftScores: { writing: craft, direction: craft, performances: craft, visuals: craft, editingSound: craft, ambition: craft },
    absorption,
    declaredAims: [{ aim: 'ideas', score: aimScore }],
    bonusAims: [],
    stayingPower: staying,
    best: 'the one good thing',
    heldBack: 'the one bad thing',
    ratedAt: '2026-01-01',
    ...extra,
  });

  suite('rating: an override replaces the number but never erases it', () => {
    const r = film('a', 6, 6, 6, 6, { artistryOverride: 9 });
    const d = R.deriveAll([r]).get('a');
    check('the calculation is kept', to4(d.artistryCalculated), 6);
    check('the override is what counts', d.artistry, 9);
    check('and is flagged', d.artistryOverridden, true);
    check('the other axis is untouched', to4(d.enjoyment), 6);
    check('an overall override wins over both', R.deriveAll([film('b', 6, 6, 6, 6, { overallOverride: 91 })]).get('b').overall, 91);
    check(
      'and the calculation survives it untouched',
      to4(R.deriveAll([film('b', 6, 6, 6, 6, { overallOverride: 91 })]).get('b').overallCalculated),
      to4(R.deriveAll([film('b', 6, 6, 6, 6)]).get('b').overall)
    );
  });

  suite('rating: a film is scored against the scale, not the shelf', () => {
    const few = [film('a', 9, 9, 9, 9), film('b', 3, 3, 3, 3)];
    const d = R.deriveAll(few);
    check('a strong film scores well', d.get('a').overall > 80, true);
    check('and a weak one badly', d.get('b').overall < 25, true);
  });

  suite('rating: adding films never moves the ones already rated', () => {
    const alone = R.deriveAll([film('a', 7, 7, 7, 7)]).get('a');
    const crowd = Array.from({ length: 30 }, (_, i) => film(`f${i}`, 10, 10, 10, 10));
    const among = R.deriveAll([film('a', 7, 7, 7, 7), ...crowd]).get('a');
    check('the axes hold', [to4(among.artistry), to4(among.enjoyment)].join(), [to4(alone.artistry), to4(alone.enjoyment)].join());
    check('and so does the overall', to4(among.overall), to4(alone.overall));
    const weak = R.deriveAll([film('a', 7, 7, 7, 7), ...Array.from({ length: 30 }, (_, i) => film(`w${i}`, 1, 1, 1, 1))]).get('a');
    check('a library of duds does not inflate it either', to4(weak.overall), to4(alone.overall));
    check('the same scores always give the same number', to4(alone.overall), 66.6667);
  });

  suite('rating: percentiles are still there, for the plot', () => {
    const lib = Array.from({ length: 12 }, (_, i) => film(`f${i}`, 2 + i * 0.5, 5, 5, 5));
    const d = R.deriveAll(lib);
    check('the weakest is at the bottom', to4(d.get('f0').artistryPercentile), 4.1667);
    check('the strongest at the top', to4(d.get('f11').artistryPercentile), 95.8333);
    check('a lone film is its own middle', R.deriveAll([film('a', 6, 6, 6, 6)]).get('a').artistryPercentile, 50);
    check('and an overridden axis is what ranks', R.deriveAll([...lib, film('x', 2, 5, 5, 5, { artistryOverride: 10 })]).get('x').artistryPercentile > 90, true);
  });

  suite('rating: calibration drift is only flagged once there is a library', () => {
    check('two generous films are not a trend', R.driftCheck([film('a', 9, 9, 9, 9), film('b', 9, 9, 9, 9)]).drifting, false);
    const generous = Array.from({ length: 12 }, (_, i) => film(`g${i}`, 9, 9, 9, 9));
    check('twelve of them are', R.driftCheck(generous).drifting, true);
    const sober = Array.from({ length: 12 }, (_, i) => film(`s${i}`, 5, 5, 5, 5));
    check('a sober library is left alone', R.driftCheck(sober).drifting, false);
  });

  suite('rating: the anchors name every stretch of the scale', () => {
    check('a broken craft', R.anchorFor(1).label, 'Broke it');
    check('and a nearly broken one', R.anchorFor(2.5).label, 'Broke it');
    check('weak starts at 3', R.anchorFor(3).label, 'Weak');
    check('not noticing is the middle, not the bottom', R.anchorFor(5).label, 'Invisible');
    check('and stays the middle at 6.5', R.anchorFor(6.5).label, 'Invisible');
    check('noticed and good at 7', R.anchorFor(7).label, 'Noticed, and good');
    check('the top rung at 9', R.anchorFor(9).label, 'The reason to watch');
    check('and at 10', R.anchorFor(10).label, 'The reason to watch');
  });

  suite('rating: marks move a craft without taking it over', () => {
    const up = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, 1]));
    check('no marks, no movement', R.markAdjustment(undefined), 0);
    check('an empty set is the same', R.markAdjustment({}), 0);
    check('one strength is worth half the swing', R.markAdjustment(up(1)), 1);
    check('two are worth more', R.markAdjustment(up(2)), 1.3333);
    check('and six more still', R.markAdjustment(up(6)), 1.7143);
    check('but never the whole span', R.markAdjustment(up(50)) < R.MARK_SPAN, true);
    check('a weakness mirrors it', R.markAdjustment({ a: -1 }), -1);
    check('an even split cancels', R.markAdjustment({ a: 1, b: -1 }), 0);
    check('three up and one down still leans up', R.markAdjustment({ a: 1, b: 1, c: 1, d: -1 }), 0.8);
    check(
      'a six-item craft cannot outswing a three-item one',
      R.markAdjustment(up(6)) === R.markAdjustment({ a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 }),
      true
    );
  });

  suite('rating: a craft score is the base plus what you noticed', () => {
    check('nothing marked leaves it alone', R.craftValue(6), 6);
    check('a strength lifts it', R.craftValue(6, { a: 1, b: 1 }), 7.3333);
    check('a weakness drops it', R.craftValue(6, { a: -1, b: -1 }), 4.6667);
    check('it cannot climb off the top', R.craftValue(10, { a: 1, b: 1, c: 1 }), 10);
    check('nor fall off the bottom', R.craftValue(1, { a: -1, b: -1, c: -1 }), 1);
    const allUp = { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 };
    check('invisible marked all the way up reaches the next rung', R.anchorFor(R.craftValue(5.5, allUp)).label, 'Noticed, and good');
  });

  suite('rating: a craft out of play costs the film nothing', () => {
    const w = R.templateById('balanced').craftWeights;
    const flat = { writing: 7, direction: 7, performances: 7, visuals: 2, editingSound: 7, ambition: 7 };
    check('a weak craft drags the average', to4(R.artistry(flat, w)) < 7, true);
    check('dropping it renormalises the rest', to4(R.artistry(flat, w, undefined, ['visuals'])), 7);
    check('the old two-argument call is untouched', to4(R.artistry(flat, w)), to4(R.artistry(flat, w, undefined, [])));
    const marked = R.artistry(flat, w, { writing: { premise: 1, dialogue: 1 } }, ['visuals']);
    check('and marks still apply to what is left', marked > 7, true);
  });

  suite('rating: every craft has something to look for', () => {
    check('all six are covered', R.CRAFT.every((c) => (R.SUB_ITEMS[c] ?? []).length >= 3), true);
    check('the keys are unique inside a craft', R.CRAFT.every((c) => new Set(R.SUB_ITEMS[c].map((i) => i.key)).size === R.SUB_ITEMS[c].length), true);
    check('and every one explains itself', R.CRAFT.every((c) => R.SUB_ITEMS[c].every((i) => i.label && i.hint)), true);

    // The keys are stored in the ratings files, so renaming one would quietly
    // drop a mark and move a score that was already settled. Changing this
    // list is allowed; doing it by accident is not.
    check(
      'the stored keys are pinned',
      R.CRAFT.map((c) => `${c}:${R.SUB_ITEMS[c].map((i) => i.key).join('+')}`).join(' '),
      'writing:premise+dialogue+structure+characters+ending+line ' +
        'direction:staging+camera+tone+pacing+shot ' +
        'performances:lead+supporting+chemistry+casting ' +
        'visuals:photography+design+costume+effects+palette ' +
        'editingSound:rhythm+clarity+sound+score ' +
        'ambition:originality+risk+earned'
    );
  });

  suite('rating: your own history is the only yardstick', () => {
    const lib = [film('a', 8, 5, 5, 5), film('b', 4, 5, 5, 5), film('c', 6, 5, 5, 5)];
    const st = R.craftStats(lib, 'writing');
    check('it counts what it has', st.count, 3);
    check('the middle is the middle', st.median, 6);
    check('and the high-water mark is named', `${st.best.title} ${st.best.score}`, 'a 8');
    check('a craft out of play is left out of it', R.craftStats([...lib, film('d', 10, 5, 5, 5, { craftNotInPlay: ['writing'] })], 'writing').count, 3);
    check('an empty library has no yardstick', R.craftStats([], 'writing').median, null);
    check('marks count toward it', R.craftStats([film('a', 6, 5, 5, 5, { craftMarks: { writing: { premise: 1 } } })], 'writing').best.score, 7);
  });

  suite('rating: the memory pile is listed for a rewatch', () => {
    const lib = [film('a', 7, 7, 7, 7), film('b', 7, 7, 7, 7, { fromMemory: true })];
    check('only the ballpark ones', R.awaitingRewatch(lib).map((r) => r.id).join(), 'b');
    check('and none when they are all fresh', R.awaitingRewatch([film('a', 7, 7, 7, 7)]).length, 0);
  });

  suite('rating: what the form will not let you save', () => {
    const ok = film('a', 7, 7, 7, 7);
    check('a sound rating has nothing to say', R.validate(ok).length, 0);
    check('a score out of range is caught', R.validate({ ...ok, absorption: 11 }).length, 1);
    check('so are weights that do not add up', R.validate({ ...ok, craftWeights: { ...ok.craftWeights, writing: 0.9 } }).length, 1);
    check('an unscored staying power is fine', R.validate({ ...ok, stayingPower: null }).length, 0);
    check('no declared aim is not', R.validate({ ...ok, declaredAims: [] }).length, 1);
    check('an aim cannot be in both lists', R.validate({ ...ok, bonusAims: [{ aim: 'ideas', score: 8 }] }).length, 1);
    // Asked for, never enforced: a prompt you cannot get past stops being a
    // discipline and starts being a toll, paid in whatever words clear it.
    check('an empty best thing does not block a save', R.validate({ ...ok, best: '  ' }).length, 0);
    check('nor does an empty held-back', R.validate({ ...ok, heldBack: '' }).length, 0);
    check('nor both at once', R.validate({ ...ok, best: '', heldBack: '' }).length, 0);
    check('and neither when absent altogether', R.validate({ ...ok, best: undefined, heldBack: undefined }).length, 0);
    check(
      'artistry cannot be read off two crafts',
      R.validate({ ...ok, craftNotInPlay: ['visuals', 'editingSound', 'ambition', 'direction'] }).length,
      1
    );
    check(
      'three is enough',
      R.validate({ ...ok, craftNotInPlay: ['visuals', 'editingSound', 'ambition'] }).length,
      0
    );
    check(
      'a craft cannot be out of play and marked up at once',
      R.validate({ ...ok, craftNotInPlay: ['visuals'], craftMarks: { visuals: { palette: 1 } } }).length,
      1
    );
  });

  suite('rating: a blank rating starts from its template', () => {
    const b = R.blankRating('r1', { filmId: 'm1', title: 'Dune' }, 'comedy');
    check('it carries the template', b.templateId, 'comedy');
    check('with the weights copied, not shared', b.craftWeights === R.templateById('comedy').craftWeights, false);
    check('the suggested aims are pre-declared', b.declaredAims.map((a) => a.aim).join(','), 'laughs,charm');
    check('staying power is not scored yet', b.stayingPower, null);
    check('and the whole thing validates', R.validate(b).length, 0);
    check('nothing is marked to begin with', b.craftMarks, undefined);
  });
}

export function runPlotHelpers(R) {
  const to4 = (x) => Number(x.toFixed(4));

  suite('plot: the band lines are solved, not sketched', () => {
    check('the 50 band passes through the middle of the plot', to4(R.solveU(50, 0)), 0);
    check('a solved point really is on the band', to4(R.overallFromAxes(R.solveU(80, 0.3), 0.3)), 80);
    check('and so is another', to4(R.overallFromAxes(R.solveU(35, -0.6), -0.6)), 35);
    check('a film at the very top needs both axes', to4(R.solveU(100, 1)), 1);
    check('no film reaches 100 from below the middle', R.solveU(100, -0.2), null);
    check('nor falls to 0 from above it', R.solveU(0, 0.2), null);
    check(
      'the 50 band stops once enjoyment alone puts a film past it',
      R.solveU(50, 0.5),
      null
    );
    check('it bends away from the corner rather than running straight', to4(R.solveU(50, -1)), 0.2867);
    check('a band line runs left to right', R.contour(80).every((p, i, a) => i === 0 || p.v > a[i - 1].v), true);
  });

  suite('plot: only a few genres can hold a colour apart', () => {
    const r = (genre, fromMemory) => ({ genre, fromMemory, declaredAims: [], bonusAims: [] });
    const lib = [r('Drama'), r('Drama'), r('Comedy'), r('Comedy'), r('Comedy'), r('Horror'), r('Western')];
    check('the commonest come first', R.topGenres(lib).join(','), 'Comedy,Drama,Horror');
    check('the cap is respected', R.topGenres(lib, 2).join(','), 'Comedy,Drama');
    check('a tie breaks by name, so the colours hold still', R.topGenres([r('Zombie'), r('Action')], 1).join(','), 'Action');
    check('remembered ratings do not vote — they are grey anyway', R.topGenres([r('Drama'), r('Epic', true), r('Epic', true)], 1).join(','), 'Drama');
    check('a film with no genre is not a genre', R.topGenres([r(null), r(undefined), r('  ')]).length, 0);
  });
}
