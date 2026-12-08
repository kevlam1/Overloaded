// Checks shared/view-help.mjs: the first-time help of each table view.
import assert from 'node:assert/strict';
import { HELP, VIEWS, VIEW_TITLES, readSeen, writeSeen, shouldShow, markSeen, unmarkSeen, helpLines } from '../shared/view-help.mjs';
import { ACTIONS } from '../shared/keybinds.mjs';

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; };

check('every view has a title, a short intro and a few short sections of short lines, each with at least one key', () => { for (const view of VIEWS) { assert.ok(VIEW_TITLES[view]); assert.ok(HELP[view].intro.length <= 60); assert.ok(HELP[view].sections.length >= 2 && HELP[view].sections.length <= 3); for (const section of HELP[view].sections) { assert.ok(section.lines.length >= 2 && section.lines.length <= 8); for (const [keys, does] of section.lines) assert.ok(keys.length >= 1 && does.length <= 40); } } });
check('the keys it names are the default keys', () => { const key = (id) => ACTIONS.find((a) => a.id === id).defaults; assert.deepEqual(key('tap'), ['e', 'q']); assert.equal(key('draw')[0], 'd'); assert.equal(key('settings')[0], 'tab'); assert.equal(key('flip')[0], 'f'); assert.equal(key('undo')[0], 'z'); assert.equal(key('nextPhase')[0], 'p'); });
check('every @key names a real action, or the pan or pick key', () => { for (const view of VIEWS) for (const section of HELP[view].sections) for (const [keys] of section.lines) for (const key of keys) if (key.startsWith('@')) assert.ok(['pan', 'pick', 'preview'].includes(key.slice(1)) || ACTIONS.some((a) => a.id === key.slice(1)), key); });
check('the help shows the keys of this player: Tap rebound to T shows Double-click or T', () => { const lines = helpLines([[['Double-click', '@tap'], 'Tap or untap']], (id) => (id === 'tap' ? ['T'] : [])); assert.deepEqual(lines, [[['Double-click', 'T'], 'Tap or untap', undefined]]); });
check('a line whose only key is unbound is left out; a pressed-together line missing a key is left out', () => { const keysOf = () => []; assert.deepEqual(helpLines([[['@undo'], 'Undo'], [['@pick', 'Click'], 'Pick', 'plus'], [['Alt'], 'Big']], keysOf), [[['Alt'], 'Big', undefined]]); });
check('both pan keys show, and the middle button', () => { const lines = helpLines(HELP.shared.sections[0].lines, (id) => (id === 'pan' ? ['Ctrl', 'Space'] : [])); assert.ok(lines.some(([keys]) => keys.join() === 'Ctrl,Space,Middle button')); });
check('nothing stored, or junk, shows every help', () => { for (const text of [null, '', 'x', '{}', '[1]']) assert.deepEqual(readSeen(text), []); });
check('a view put away is not shown again, the others are', () => { const seen = markSeen([], 'grid'); assert.equal(shouldShow(seen, 'grid'), false); assert.equal(shouldShow(seen, 'solo'), true); });
check('kept and read back in the same order', () => { assert.deepEqual(readSeen(writeSeen(markSeen(markSeen([], 'shared'), 'solo'))), ['solo', 'shared']); });
check('an unknown view is never shown and never stored', () => { assert.equal(shouldShow([], 'party'), false); assert.deepEqual(markSeen([], 'party'), []); });
check('the switch in About shows a view again', () => { assert.equal(shouldShow(unmarkSeen(['grid', 'solo'], 'grid'), 'grid'), true); });

console.log(`All view help checks passed (${checks}).`);
