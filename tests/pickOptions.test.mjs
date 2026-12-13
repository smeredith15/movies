import { check, suite } from './harness.mjs';

export default function run({ filterOptions, scoreOption, exactMatch }) {
  const pool = [
    { key: 'anora-2024', label: 'Anora', meta: '2024' },
    { key: 'conclave-2024', label: 'Conclave', meta: '2024' },
    { key: 'dune-2-2024', label: 'Dune: Part Two', meta: '2024' },
    { key: 'digger-2026', label: 'Digger', meta: '2026', alias: "Iñárritu's Digger" },
  ];
  const labels = (q, limit) => filterOptions(pool, q, limit).map((o) => o.label);

  suite('picker: an empty field offers the whole list', () => {
    check('nothing typed is not nothing to show', labels(''), [
      'Anora',
      'Conclave',
      'Dune: Part Two',
      'Digger',
    ]);
    check('whitespace counts as nothing typed', labels('   ').length, 4);
    check('the list is capped', labels('', 2), ['Anora', 'Conclave']);
    check('and keeps the order it was given', labels('', 2)[0], 'Anora');
  });

  suite('picker: matching what was typed', () => {
    check('one letter is enough to filter', labels('d'), ['Dune: Part Two', 'Digger']);
    check('a match inside a title counts', labels('part'), ['Dune: Part Two']);
    check('case is ignored', labels('ANORA'), ['Anora']);
    check('punctuation is ignored', labels('dune part two'), ['Dune: Part Two']);
    check('no match is an empty list', labels('casablanca'), []);
  });

  suite('picker: a title we used to know it by', () => {
    check('a former title still finds the film', labels('inarritu'), ['Digger']);
    check('and accents in it fold', labels("Iñárritu's"), ['Digger']);
    check('but it ranks below a current title', scoreOption(pool[3], 'digger') < scoreOption(pool[3], 'inarritu'), true);
    check('a film with no former title is unaffected', scoreOption(pool[0], 'inarritu'), null);
  });

  suite('picker: the quiet half of a row is searchable too', () => {
    const cast = [
      { key: '0', label: 'Mikey Madison', meta: 'Anora — Ani' },
      { key: '1', label: 'Ralph Fiennes', meta: 'Conclave — Cardinal Lawrence' },
    ];
    check('typing a film finds who was in it', filterOptions(cast, 'conclave').map((o) => o.label), ['Ralph Fiennes']);
    check('a name still beats a film', filterOptions(cast, 'anora')[0].label, 'Mikey Madison');
    check(
      'a name wins even when another row names it in its meta',
      filterOptions([{ key: 'a', label: 'Anora', meta: '2024' }, ...cast], 'anora')[0].label,
      'Anora'
    );
  });

  suite('picker: a title typed in full links itself', () => {
    check('an exact title is found', exactMatch(pool, 'Conclave')?.key, 'conclave-2024');
    check('case and punctuation do not matter', exactMatch(pool, 'dune part two')?.key, 'dune-2-2024');
    check('a partial title is not a match', exactMatch(pool, 'Dune'), null);
    check('an empty field matches nothing', exactMatch(pool, '  '), null);
    check('a write-in matches nothing', exactMatch(pool, 'Some Film Nobody Logged'), null);
  });
}
