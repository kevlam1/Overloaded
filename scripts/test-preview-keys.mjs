// Checks shared/preview-keys.mjs: the keys held to show the big picture of a card.
import assert from 'node:assert/strict';
import { previewDefault, readPreviewKeys, setPreviewSlot, withoutKeys, previewKeyOf } from '../shared/preview-keys.mjs';
import { PAN_DEFAULT } from '../shared/pan-keys.mjs';

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; };

check('Windows and Linux: Alt and Space; a Mac: Space only', () => { assert.deepEqual(previewDefault(false), ['Alt', 'Space']); assert.deepEqual(previewDefault(true), ['Space', null]); });
check('nothing saved, or junk, gives the default for the computer', () => { for (const text of [null, '', 'x', '{}', '["Alt"]', '[1,2]']) { assert.deepEqual(readPreviewKeys(text, false), ['Alt', 'Space']); assert.deepEqual(readPreviewKeys(text, true), ['Space', null]); } });
check('a saved choice is read back', () => { assert.deepEqual(readPreviewKeys('["Shift",null]'), ['Shift', null]); assert.deepEqual(readPreviewKeys('[null,"v"]'), [null, 'v']); });
check('a key put in the other slot leaves it', () => { assert.deepEqual(setPreviewSlot(['Alt', 'Space'], 0, 'Space'), ['Space', null]); assert.deepEqual(setPreviewSlot(['Alt', 'Space'], 1, null), ['Alt', null]); });
check('Space and Alt are read from a key press', () => { assert.equal(previewKeyOf({ key: ' ', code: 'Space' }), 'Space'); assert.equal(previewKeyOf({ key: 'Alt', code: 'AltLeft' }), 'Alt'); assert.equal(previewKeyOf({ key: 'Escape' }), null); });
check('Space is no longer a default key for dragging the table', () => { assert.deepEqual(PAN_DEFAULT, ['Control', null]); });
check('a key held for the big picture does not also drag the table', () => { assert.deepEqual(withoutKeys(['Control', 'Space'], ['Alt', 'Space']), ['Control', null]); assert.deepEqual(withoutKeys(['Control', null], ['Alt', 'Space']), ['Control', null]); });

console.log(`All preview key checks passed (${checks}).`);
