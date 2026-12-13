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

  suite('overall: the corners and the middle', () => {
    check('best in the library on both is 100', to4(o(100, 100)), 100);
    check('worst on both is 0', to4(o(0, 0)), 0);
    check('dead middle is 50', to4(o(50, 50)), 50);
    check('the two axes cancelling is 50', to4(o(100, 0)), 50);
    check('and cancelling the other way is also 50', to4(o(0, 100)), 50);
    check('a quarter either side still cancels', to4(o(75, 25)), 50);
    check('the shape is symmetric between the axes', to4(o(90, 40)), to4(o(40, 90)));
  });

  suite('overall: one strong axis carries, but only so far', () => {
    check('best made, middling to sit through', to4(o(100, 50)), 77.7007);
    check('which beats a straight average of the two', o(100, 50) > 75, true);
    check('but loses to the same average spread evenly', o(75, 75) > o(100, 50), true);
    check('and cannot reach the top', o(100, 50) < 100, true);
    check('nothing below the middle on an axis reaches the top', o(100, 49) < 95, true);
    check('above the middle on both can', to4(o(100, 100)), 100);
  });

  suite('overall: raising a score never lowers the total', () => {
    let worst = 0;
    const N = 120;
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= N; j++) {
        const u = -1 + (2 * i) / N;
        const v = -1 + (2 * j) / N;
        const here = R.overallFromAxes(u, v);
        if (i < N) worst = Math.min(worst, R.overallFromAxes(-1 + (2 * (i + 1)) / N, v) - here);
        if (j < N) worst = Math.min(worst, R.overallFromAxes(u, -1 + (2 * (j + 1)) / N) - here);
      }
    }
    check('over the whole square', worst >= -1e-12, true);
    check('the default shape is inside the monotone bound', R.shapeIsMonotone(R.DEFAULT_SHAPE), true);
    check('a balance trim that is too strong is not', R.shapeIsMonotone({ gamma: 0.7, balance: 0.9 }), false);
    check('the bound for gamma 0.7', to4(R.maxBalance(0.7)), 0.4118);
  });

  suite('overall: the shape can be tuned', () => {
    check('gamma 1 with no trim is the plain average', to4(o(100, 50, { gamma: 1, balance: 0 })), 75);
    check('a lower gamma lifts the lopsided film', o(100, 50, { gamma: 0.5, balance: 0.2 }) > o(100, 50), true);
    check('more trim pushes it back down', o(100, 50, { gamma: 0.7, balance: 0.4 }) < o(100, 50), true);
    check('no trim leaves balanced and lopsided level', to4(o(100, 50, { gamma: 0.7, balance: 0 })), to4(o(75, 75, { gamma: 0.7, balance: 0 })));
    check('scores outside the library range are clamped, not extrapolated', to4(R.overallFromAxes(4, 4)), 100);
  });

  suite('overall: no cliff where one axis barely moves', () => {
    const step = (a, e) => Math.abs(o(a, e + 1) - o(a, e));
    check('a point either side of the middle moves it under 2.5', step(50, 50) < 2.5, true);
    check('an excellent film is steadier still', step(100, 50) < 0.6, true);
    check('as is one near the top', step(100, 90) < 0.6, true);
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
    check('half stars are drawn', R.stars(85), '★★★★⯨');
    check('and empty ones', R.stars(40), '★★☆☆☆');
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

  suite('rating: a small library is scored against the scale, not the shelf', () => {
    const few = [film('a', 9, 9, 9, 9), film('b', 3, 3, 3, 3)];
    const d = R.deriveAll(few);
    check('there is no ranking yet', d.get('a').artistryPercentile, null);
    check('so the basis says so', d.get('a').basis, 'absolute');
    check('a strong film still scores well', d.get('a').overall > 80, true);
    check('and a weak one badly', d.get('b').overall < 25, true);
  });

  suite('rating: a full library ranks against itself', () => {
    const lib = Array.from({ length: 12 }, (_, i) => film(`f${i}`, 2 + i * 0.5, 5, 5, 5));
    const d = R.deriveAll(lib);
    check('percentiles appear', d.get('f0').basis, 'percentile');
    check('the weakest is at the bottom', to4(d.get('f0').artistryPercentile), 4.1667);
    check('the strongest at the top', to4(d.get('f11').artistryPercentile), 95.8333);
    check('and the overall follows', d.get('f11').overall > d.get('f0').overall, true);
    check('an overridden axis is what ranks', R.deriveAll([...lib, film('x', 2, 5, 5, 5, { artistryOverride: 10 })]).get('x').artistryPercentile > 90, true);
  });

  suite('rating: calibration drift is only flagged once there is a library', () => {
    check('two generous films are not a trend', R.driftCheck([film('a', 9, 9, 9, 9), film('b', 9, 9, 9, 9)]).drifting, false);
    const generous = Array.from({ length: 12 }, (_, i) => film(`g${i}`, 9, 9, 9, 9));
    check('twelve of them are', R.driftCheck(generous).drifting, true);
    const sober = Array.from({ length: 12 }, (_, i) => film(`s${i}`, 5, 5, 5, 5));
    check('a sober library is left alone', R.driftCheck(sober).drifting, false);
  });

  suite('rating: what the form will not let you save', () => {
    const ok = film('a', 7, 7, 7, 7);
    check('a sound rating has nothing to say', R.validate(ok).length, 0);
    check('a score out of range is caught', R.validate({ ...ok, absorption: 11 }).length, 1);
    check('so are weights that do not add up', R.validate({ ...ok, craftWeights: { ...ok.craftWeights, writing: 0.9 } }).length, 1);
    check('an unscored staying power is fine', R.validate({ ...ok, stayingPower: null }).length, 0);
    check('no declared aim is not', R.validate({ ...ok, declaredAims: [] }).length, 1);
    check('an aim cannot be in both lists', R.validate({ ...ok, bonusAims: [{ aim: 'ideas', score: 8 }] }).length, 1);
  });

  suite('rating: a blank rating starts from its template', () => {
    const b = R.blankRating('r1', { filmId: 'm1', title: 'Dune' }, 'comedy');
    check('it carries the template', b.templateId, 'comedy');
    check('with the weights copied, not shared', b.craftWeights === R.templateById('comedy').craftWeights, false);
    check('the suggested aims are pre-declared', b.declaredAims.map((a) => a.aim).join(','), 'laughs,charm');
    check('staying power is not scored yet', b.stayingPower, null);
    check('and the whole thing validates', R.validate(b).length, 0);
  });
}

export function runPlotHelpers(R) {
  const to4 = (x) => Number(x.toFixed(4));

  suite('plot: the band lines are solved, not sketched', () => {
    check('the 50 band passes through the middle', to4(R.solveU(50, 0)), 0);
    check('and through the cancelling corner', to4(R.solveU(50, -1)), 1);
    check('a film at the very top needs both axes', to4(R.solveU(100, 1)), 1);
    check('no film reaches 100 from below the middle', R.solveU(100, -0.2), null);
    check('nor falls to 0 from above it', R.solveU(0, 0.2), null);
    check('a solved point really is on the band', to4(R.overallFromAxes(R.solveU(80, 0.3), 0.3)), 80);
    check('and so is another', to4(R.overallFromAxes(R.solveU(35, -0.6), -0.6)), 35);
    check('the 50 band is the anti-diagonal', R.contour(50).every((p) => Math.abs(p.u + p.v) < 1e-9), true);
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
