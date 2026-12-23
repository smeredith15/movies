#!/usr/bin/env node
/**
 * Runs every suite. `turns.ts` is TypeScript, so it is compiled to a throwaway
 * directory first rather than duplicating the logic in JavaScript.
 */
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { report } from './harness.mjs';
import runEligibility from './eligibility.test.mjs';
import runParse from './parse.test.mjs';
import runTurns from './turns.test.mjs';
import runIndex from './index.test.mjs';
import runCategories from './categories.test.mjs';
import runEntryTypes from './entryTypes.test.mjs';
import runDraft from './draft.test.mjs';
import runAdded from './added.test.mjs';
import runMarks from './marks.test.mjs';
import runBrowse from './browse.test.mjs';
import runRefresh from './refresh.test.mjs';
import runBrowseIndex from './browseIndex.test.mjs';
import runBallot from './ballot.test.mjs';
import runPeople from './people.test.mjs';
import runTmdb from './tmdb.test.mjs';
import runTitleSearch from './titleSearch.test.mjs';
import runFirstShowing from './firstshowing.test.mjs';
import runSw from './sw.test.mjs';
import runResolve from './resolve.test.mjs';
import runSearchIndex from './searchIndex.test.mjs';
import runWatchOrder from './watchOrder.test.mjs';
import runAdditions from './additions.test.mjs';
import runPickOptions from './pickOptions.test.mjs';
import runRating, { runPlotHelpers } from './rating.test.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = resolve(ROOT, '.test-build');

rmSync(BUILD, { recursive: true, force: true });
execFileSync(
  'npx',
  [
    'tsc',
    'src/lib/turns.ts',
    'src/lib/watchOrder.ts',
    'src/lib/catalogIndex.ts',
    'src/lib/draft.ts',
    'src/lib/added.ts',
    'src/lib/marks.ts',
    'src/components/Browse.tsx',
    'src/lib/ballot.ts',
    'src/lib/people.ts',
    'src/lib/titleSearch.ts',
    'src/lib/pickOptions.ts',
    'src/lib/rating.ts',
    'src/lib/tmdbIndex.ts',
    'src/lib/github.ts',
    '--rootDir', 'src',
    '--jsx', 'react-jsx',
    '--outDir', BUILD,
    // CommonJS, because the source uses extensionless imports that Node's ESM
    // resolver rejects but its CJS resolver handles natively.
    '--module', 'commonjs',
    '--target', 'es2022',
    '--moduleResolution', 'node',
    '--skipLibCheck',
  ],
  { cwd: ROOT, stdio: 'inherit' }
);

// The project is "type": "module", so mark the throwaway build as CommonJS.
writeFileSync(resolve(BUILD, 'package.json'), '{"type":"commonjs"}');

const require = createRequire(import.meta.url);
const turns = require(resolve(BUILD, 'lib/turns.js'));
const watchOrder = require(resolve(BUILD, 'lib/watchOrder.js'));
const catalogIndex = require(resolve(BUILD, 'lib/catalogIndex.js'));
const draft = require(resolve(BUILD, 'lib/draft.js'));
const added = require(resolve(BUILD, 'lib/added.js'));
const marks = require(resolve(BUILD, 'lib/marks.js'));
const browse = require(resolve(BUILD, 'components/Browse.js'));
const ballot = require(resolve(BUILD, 'lib/ballot.js'));
const people = require(resolve(BUILD, 'lib/people.js'));
const titleSearch = require(resolve(BUILD, 'lib/titleSearch.js'));
const pickOptions = require(resolve(BUILD, 'lib/pickOptions.js'));
const rating = require(resolve(BUILD, 'lib/rating.js'));
const tmdbIndex = require(resolve(BUILD, 'lib/tmdbIndex.js'));
const github = require(resolve(BUILD, 'lib/github.js'));

runEligibility();
runParse();
runTurns(turns);
runWatchOrder(watchOrder);
runAdditions(await import(pathToFileURL(resolve(ROOT, 'shared/additions.js')).href));
runIndex(catalogIndex);
runCategories();
runEntryTypes();
await runDraft(draft);
runAdded(added);
runMarks(marks);
runBrowse(browse);
runPeople(people);
runBallot(ballot, await import(pathToFileURL(resolve(ROOT, 'shared/eligibility.js')).href));
runRefresh(await import(pathToFileURL(resolve(ROOT, 'scripts/refresh-catalog.mjs')).href));
runSearchIndex(await import(pathToFileURL(resolve(ROOT, 'scripts/search-index.mjs')).href));
runBrowseIndex(await import(pathToFileURL(resolve(ROOT, 'scripts/browse-index.mjs')).href));
runTitleSearch(titleSearch, tmdbIndex);
runPickOptions(pickOptions);
runRating(rating);
runPlotHelpers(rating);
runSw();
await runResolve(
  await import(pathToFileURL(resolve(ROOT, 'scripts/refresh-catalog.mjs')).href),
  github
);
runFirstShowing(await import(pathToFileURL(resolve(ROOT, 'scripts/firstshowing.mjs')).href));
await runTmdb(await import(pathToFileURL(resolve(ROOT, 'scripts/tmdb.mjs')).href));

rmSync(BUILD, { recursive: true, force: true });
process.exit(report() === 0 ? 0 : 1);
