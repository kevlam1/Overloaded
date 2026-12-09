// Tests for shared/quick-chat.mjs: the presets, reading a stored say, which says a page shows, and the history line. Run: node scripts/test-quick-chat.mjs
import { CHAT_PRESETS, CHAT_GROUPS, chatText, chatLine, readSay, newSays, SAY_FRESH_MS } from '../shared/quick-chat.mjs';
import { cleanText, MAX_TEXT } from '../shared/live-history.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

// the presets
same('twenty presets', CHAT_PRESETS.length, 20);
same('every id is one the rules accept', CHAT_PRESETS.every((preset) => /^[a-z0-9-]{1,24}$/.test(preset.id)), true);
same('no two ids are the same', new Set(CHAT_PRESETS.map((preset) => preset.id)).size, 20);
same('no two texts are the same', new Set(CHAT_PRESETS.map((preset) => preset.text)).size, 20);
same('every preset is in a group', CHAT_PRESETS.every((preset) => CHAT_GROUPS.some((group) => group.id === preset.group)), true);
same('ten in each group', CHAT_GROUPS.map((group) => CHAT_PRESETS.filter((preset) => preset.group === group.id).length), [10, 10]);
same('every history line fits the history as it is', CHAT_PRESETS.every((preset) => cleanText(chatLine(preset.text)) === chatLine(preset.text) && chatLine(preset.text).length <= MAX_TEXT), true);
same('the text of an id', chatText('gg'), 'GG');
same('an id we do not know has none', chatText('hack'), null);
same('the history line', chatLine('GG'), 'said “GG”');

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
