// Tests for shared/quick-chat.mjs: the presets, reading a stored say, which says a page shows, and the history line. Run: node scripts/test-quick-chat.mjs
import { CHAT_PRESETS, CHAT_GROUPS, chatText, chatLine, readSay, newSays, SAY_FRESH_MS, WHEEL_PAGES, WHEEL_DEAD_ZONE, wheelSlice, flipPage, wheelCentre } from '../shared/quick-chat.mjs';
import { cleanText, MAX_TEXT } from '../shared/live-history.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

// the presets
same('twenty-four presets', CHAT_PRESETS.length, 24);
same('every id is one the rules accept', CHAT_PRESETS.every((preset) => /^[a-z0-9-]{1,24}$/.test(preset.id)), true);
same('no two ids are the same', new Set(CHAT_PRESETS.map((preset) => preset.id)).size, 24);
same('no two texts are the same', new Set(CHAT_PRESETS.map((preset) => preset.text)).size, 24);
same('every preset is in a group', CHAT_PRESETS.every((preset) => CHAT_GROUPS.some((group) => group.id === preset.group)), true);
same('eight in each group', CHAT_GROUPS.map((group) => CHAT_PRESETS.filter((preset) => preset.group === group.id).length), [8, 8, 8]);
same('Game has Response and none of Not you, Your turn, My turn? (Kevin, 2026-12-17)', [chatText('response'), chatText('not-you'), chatText('your-turn'), chatText('my-turn')], ['Response', null, null, null]);
same('every history line fits the history as it is', CHAT_PRESETS.every((preset) => cleanText(chatLine(preset.text)) === chatLine(preset.text) && chatLine(preset.text).length <= MAX_TEXT), true);
same('the text of an id', chatText('gg'), 'GG');
same('an id we do not know has none', chatText('hack'), null);
same('the history line', chatLine('GG'), 'said “GG”');

// the chat wheel (2026-12-17): two pages of ten, which slice the pointer points at, flipping pages, staying in the window
same('the wheel has a page per group, eight slices each, every preset once', WHEEL_PAGES.map((page) => [page.title, page.presets.length]).concat([[WHEEL_PAGES.flatMap((page) => page.presets).length]]), [['Chat #1', 8], ['Chat #2', 8], ['Game', 8], [24]]);
same('the pointer straight up is the first slice', wheelSlice(0, -100, 8), 0);
same('straight right is a quarter of the way round', wheelSlice(100, 0, 8), 2);
same('straight down is halfway round', wheelSlice(0, 100, 8), 4);
same('just left of the top is the last slice, not the first', wheelSlice(-50, -100, 8), 7);
same('a slice holds its middle: straight left is the seventh (GG on Chat #1)', [wheelSlice(-100, 0, 8), WHEEL_PAGES[0].presets[6].id], [6, 'gg']);
same('a slice holds its middle: 112 degrees round is still the third (22.5 degrees each side of 90)', wheelSlice(Math.sin(1.96) * 100, -Math.cos(1.96) * 100, 8), 2);
same('inside the dead zone nothing is picked', wheelSlice(10, -WHEEL_DEAD_ZONE + 15, 8), null);
same('a smaller dead zone can be given (the small wheel)', [wheelSlice(0, -25, 8, 20), wheelSlice(0, -15, 8, 20)], [0, null]);
same('far outside the wheel still points at a slice', wheelSlice(0, -900, 8), 0);
same('flipping from the last page goes back to the first, and back again', [flipPage(2, 1, 3), flipPage(0, -1, 3)], [0, 2]);
same('a wheel opened by the left edge is moved in', wheelCentre({ x: 20, y: 400 }, 180, 1366, 768), { x: 188, y: 400 });
same('a wheel opened in the middle stays at the pointer', wheelCentre({ x: 600, y: 300 }, 180, 1366, 768), { x: 600, y: 300 });
same('with no pointer it opens in the middle of the window', wheelCentre(null, 180, 1366, 768), { x: 683, y: 384 });

// reading a stored say
same('a say', readSay({ i: 'gg', at: 1000 }), { id: 'gg', text: 'GG', at: 1000 });
same('an unknown id is not shown', readSay({ i: 'free-text', at: 1000 }), null);
same('without its time', readSay({ i: 'gg' }), null);
same('nothing', readSay(null), null);

// which says a page shows
const now = 100000;
const branches = (says) => Object.fromEntries(Object.entries(says).map(([uid, say]) => [uid, { match: 1, say }]));
let seen = new Map();
same('a fresh say is shown, the sender’s own too', newSays(seen, branches({ alice: { i: 'gg', at: now - 500 }, bob: { i: 'hello', at: now - 100 } }), { match: 1, now }).map((s) => `${s.uid}:${s.text}`), ['alice:GG', 'bob:Hello!']);
same('...once: the same say again shows nothing', newSays(seen, branches({ alice: { i: 'gg', at: now - 500 }, bob: { i: 'hello', at: now - 100 } }), { match: 1, now: now + 200 }), []);
same('a newer say from the same player is shown, even the same words', newSays(seen, branches({ alice: { i: 'gg', at: now + 300 } }), { match: 1, now: now + 400 }).map((s) => s.text), ['GG']);
seen = new Map();
same('an old say (a refresh, or a page that opened late) is not shown', newSays(seen, branches({ alice: { i: 'gg', at: now - SAY_FRESH_MS - 1 } }), { match: 1, now }), []);
same('...and it is remembered, so it never shows later', seen.get('alice'), now - SAY_FRESH_MS - 1);
seen = new Map();
same('while the database’s clock is unknown nothing is looked at', newSays(seen, branches({ alice: { i: 'gg', at: now } }), { match: 1, now: null }), []);
same('...so nothing is lost: it shows once the clock is known', newSays(seen, branches({ alice: { i: 'gg', at: now } }), { match: 1, now: now + 50 }).map((s) => s.text), ['GG']);
seen = new Map();
same('a say from an earlier match is not shown', newSays(seen, { alice: { match: 1, say: { i: 'gg', at: now } } }, { match: 2, now }), []);
same('a damaged say is not shown', newSays(seen, branches({ alice: { i: 'gg', at: 'soon' }, bob: { i: 'not-ours', at: now } }), { match: 1, now }), []);
same('no branches', newSays(new Map(), null, { match: 1, now }), []);

console.log(`All ${checks} quick chat checks passed.`);
