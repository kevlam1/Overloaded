// The tutorial's addresses (shared/tutorial/route.mjs) and their rewrites in vercel.json. Run: node scripts/test-tutorial-routes.mjs
import { readFileSync } from 'node:fs';
import { lessonFromPath, lessonPath } from '../shared/tutorial/route.mjs';

let checks = 0;
function same(label, actual, expected) {
  checks++;
  const a = JSON.stringify(actual); const e = JSON.stringify(expected);
  if (a !== e) { console.error(`FAILED: ${label}: expected ${e}, got ${a}`); process.exit(1); }
}
same('/tutorial is the picker', lessonFromPath('/tutorial'), null);
same('/tutorial/ is the picker', lessonFromPath('/tutorial/'), null);
same('/tutorial/<id> opens that lesson', lessonFromPath('/tutorial/trick-deathtouch-trample'), 'trick-deathtouch-trample');
same('a trailing slash is fine', lessonFromPath('/tutorial/basics-cast-creature/'), 'basics-cast-creature');
same('capitals read as lowercase', lessonFromPath('/tutorial/Basics-Cast-Creature'), 'basics-cast-creature');
same('anything else is not a lesson id', lessonFromPath('/tutorial/<script>'), null);
same('a deeper path is not a lesson', lessonFromPath('/tutorial/a/b'), null);
same('another page is not the tutorial', lessonFromPath('/solo'), null);
same('the path of a lesson', lessonPath('basics-cast-creature'), '/tutorial/basics-cast-creature');
same('the path of the picker', lessonPath(null), '/tutorial');

const rewrites = JSON.parse(readFileSync('vercel.json', 'utf8')).rewrites ?? [];
const to = (source) => rewrites.find((rule) => rule.source === source)?.destination ?? null;
same('vercel.json sends /tutorial to the tutorial page', to('/tutorial'), '/pages/tutorial/index.html');
same('vercel.json sends /tutorial/:lesson to the tutorial page', to('/tutorial/:lesson'), '/pages/tutorial/index.html');
console.log(`All ${checks} tutorial route checks passed.`);
