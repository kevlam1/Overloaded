// Checks shared/pan-keys.mjs: the two keys held to drag the Shared view's table (log entry 422).
import { PAN_DEFAULT, panKeyOf, panKeyLabel, readPanKeys, setPanSlot, pressPans } from '../shared/pan-keys.mjs';

let failed = 0;
let count = 0;
const check = (name, ok) => { count += 1; if (!ok) { failed += 1; console.error('FAILED:', name); } };
const none = new Set();

check('the default is Ctrl only (Space holds the big picture since 2026-12-07)', JSON.stringify(PAN_DEFAULT) === '["Control",null]');
check('the keys of presses: Ctrl, Shift and Alt on their own, Space, a letter in lower case, F5',
  [panKeyOf({ key: 'Control' }), panKeyOf({ key: 'Shift' }), panKeyOf({ key: 'Alt' }), panKeyOf({ key: ' ', code: 'Space' }), panKeyOf({ key: 'W' }), panKeyOf({ key: 'F5' })].join() === 'Control,Shift,Alt,Space,w,F5');
check('Escape, Command, Enter and Tab are not pan keys', [panKeyOf({ key: 'Escape' }), panKeyOf({ key: 'Meta' }), panKeyOf({ key: 'Enter' }), panKeyOf({ key: 'Tab' })].every((key) => key === null));
check('the words for the keys, on Windows and on a Mac', [panKeyLabel('Control'), panKeyLabel('Control', true), panKeyLabel('Alt', true), panKeyLabel('Space'), panKeyLabel('w')].join() === 'Ctrl,Control,Option,Space,W');
check('nothing saved gives the default', JSON.stringify(readPanKeys(null)) === JSON.stringify(PAN_DEFAULT));
check('a saved list with an empty slot is read back', JSON.stringify(readPanKeys('[null,"Space"]')) === '[null,"Space"]');
check('a broken saved list gives the default', JSON.stringify(readPanKeys('[1,2,3]')) === JSON.stringify(PAN_DEFAULT) && JSON.stringify(readPanKeys('{')) === JSON.stringify(PAN_DEFAULT));
check('the old choice of entry 405 becomes the starting keys', readPanKeys(null, 'ctrl').join() === 'Control,' && readPanKeys(null, 'space').join() === ',Space' && readPanKeys(null, 'both').join() === 'Control,Space');
check('a slot emptied (Escape) leaves the other', JSON.stringify(setPanSlot(['Control', 'Space'], 0, null)) === '[null,"Space"]');
check('a key put in one slot leaves the other slot that had it', JSON.stringify(setPanSlot(['Control', 'Space'], 1, 'Control')) === '[null,"Control"]');
check('Ctrl and a press on the empty table pans', pressPans({ button: 0, ctrlKey: true }, PAN_DEFAULT, none));
check('...but not on a card', !pressPans({ button: 0, ctrlKey: true }, PAN_DEFAULT, none, { onCard: true }));
check('Space held and a press pans, on a card too', pressPans({ button: 0 }, ['Control', 'Space'], new Set(['Space']), { onCard: true }));
check('with Ctrl emptied, Ctrl and a press does not pan', !pressPans({ button: 0, ctrlKey: true }, [null, 'Space'], none));
check('with Space emptied, Space held does not pan', !pressPans({ button: 0 }, ['Control', null], new Set(['Space'])));
check('Shift chosen: Shift and a press pans; Command never does; a right press never does', pressPans({ button: 0, shiftKey: true }, ['Shift', null], none) && !pressPans({ button: 0, metaKey: true, ctrlKey: true }, PAN_DEFAULT, none) && !pressPans({ button: 2, ctrlKey: true }, PAN_DEFAULT, none));

if (failed) { console.error(`${failed} of ${count} pan key checks FAILED.`); process.exit(1); }
console.log(`All ${count} pan key checks passed.`);
