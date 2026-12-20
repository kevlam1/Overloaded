// The puzzles' addresses (shared/puzzles/route.mjs) and their rewrites in vercel.json. (The daily puzzle and its checks went on 2026-12-19, log entry 596.)
// Run: node scripts/test-puzzles-pages.mjs (or npm run test:puzzles)
import { readFileSync } from 'node:fs';
import { isPuzzlePath, puzzleFromPath, puzzlePath } from '../shared/puzzles/route.mjs';

let checks = 0;
const failures = [];
const same = (label, actual, expected) => { checks++; const a = JSON.stringify(actual); const e = JSON.stringify(expected); if (a !== e) failures.push(`${label}: expected ${e}, got ${a}`); };

same('/puzzles is the list', [isPuzzlePath('/puzzles'), puzzleFromPath('/puzzles')], [true, null]);
same('/puzzles/ is the list', [isPuzzlePath('/puzzles/'), puzzleFromPath('/puzzles/')], [true, null]);
same('/puzzles/<id> opens that puzzle', puzzleFromPath('/puzzles/pump-the-open-one'), 'pump-the-open-one');
same('capitals read as lowercase', puzzleFromPath('/puzzles/Pump-The-Open-One'), 'pump-the-open-one');
same('anything else is not a puzzle id', puzzleFromPath('/puzzles/<script>'), null);
same('a broken escape is not a puzzle id', puzzleFromPath('/puzzles/%E0%A4%A'), null);
same('a deeper path is not a puzzle', [isPuzzlePath('/puzzles/a/b'), puzzleFromPath('/puzzles/a/b')], [false, null]);
same('the tutorial is not the puzzles', [isPuzzlePath('/tutorial'), isPuzzlePath('/tutorial/puzzles')], [false, false]);
same('the paths', [puzzlePath('pump-the-open-one'), puzzlePath(null)], ['/puzzles/pump-the-open-one', '/puzzles']);

const rewrites = JSON.parse(readFileSync('vercel.json', 'utf8')).rewrites ?? [];
const to = (source) => rewrites.find((rule) => rule.source === source)?.destination ?? null;
same('vercel.json sends /puzzles and /puzzles/:puzzle to the tutorial page', [to('/puzzles'), to('/puzzles/:puzzle')], ['/pages/tutorial/index.html', '/pages/tutorial/index.html']);
const vite = readFileSync('vite.config.js', 'utf8');
same('the dev server rewrites /puzzles too', /\(tutorial\|puzzles\)/.test(vite), true);

if (failures.length) { for (const line of failures) console.log(`FAILED CHECK: ${line}`); console.log(`FAILED: ${failures.length} of ${checks} puzzle page checks.`); process.exit(1); }
console.log(`All ${checks} puzzle page checks passed.`);
