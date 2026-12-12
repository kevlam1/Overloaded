// The build's CSS minifier keeps every translate, rotate and scale (Kevin, 2026-12-12). Vite 8 minifies CSS with Lightning CSS, which folds translate, rotate and scale into
// transform when one rule sets both, and drops them: on the built site a docked action bar kept the floating bar's translate: -50% and sat half outside the rail, hiding
// Draw, while the dev server (no minifier) and every page check were fine. This runs each rule that sets one of the three through the same minifier and checks it is still there.
// (lightningcss comes with Vite; nothing new is installed.)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'lightningcss';

let failed = 0;
let passed = 0;
function ok(name, condition, detail = '') {
  if (condition) { passed++; return; }
  failed++;
  console.error(`FAILED: ${name}${detail ? `: ${detail}` : ''}`);
}

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { if (!/node_modules|public/.test(path)) walk(path, out); } else if (path.endsWith('.css')) out.push(path);
  }
  return out;
};
const minify = (css) => String(transform({ filename: 'x.css', code: Buffer.from(css), minify: true }).code);
const INDIVIDUAL = /(?:^|[;\s])(translate|rotate|scale)\s*:/g;

// 1. each rule (outside @keyframes and @media, which the simple reader below doesn't nest into) that sets translate, rotate or scale keeps it after minifying
let rules = 0;
for (const file of walk('frontend')) {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]*)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const selector = m[1].trim();
    if (!selector || /^(from|to|\d+%)/.test(selector)) continue; // (a keyframe step)
    const props = [...m[2].matchAll(INDIVIDUAL)].map((hit) => hit[1]);
    if (props.length === 0) continue;
    rules++;
    const out = minify(`.x{${m[2]}}`);
    for (const prop of new Set(props)) ok(`${file.replace(/\\/g, '/')}: "${selector.slice(-60)}" keeps ${prop} after minifying`, new RegExp(`[{;]${prop}:`).test(out), out.slice(0, 160));
  }
}
ok('found the rules to check', rules > 50, String(rules));

// 2. the docked tools' reset, in the minified game-shell.css (the bug Kevin hit)
const shell = minify(readFileSync('frontend/src/styles/game-shell.css', 'utf8'));
ok('a docked tool resets translate in the minified CSS', shell.includes('.tool-dock>.tool-docked:where(*){translate:none!important}'));

if (failed) { console.error(`${failed} of ${failed + passed} CSS build checks FAILED.`); process.exit(1); }
console.log(`All ${passed} CSS build checks passed (${rules} rules minified).`);
