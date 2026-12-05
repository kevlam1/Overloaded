// Checks shared/platform-keys.mjs: the Mac names of keys and the key an Option press is for.
import { isMacPlatform, keyName, platformText, copyKeys, keyOfEvent, pickClick } from '../shared/platform-keys.mjs';

let failed = 0;
const check = (name, ok) => { if (!ok) { failed += 1; console.error('FAILED:', name); } };

check('a Mac is a Mac', isMacPlatform({ platform: 'MacIntel' }) && isMacPlatform({ userAgentData: { platform: 'macOS' } }));
check('Windows is not a Mac', !isMacPlatform({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }));
check('no navigator is not a Mac', !isMacPlatform(undefined));
check('Alt is Option on a Mac', keyName('Alt', true) === 'Option' && keyName('Alt', false) === 'Alt');
check('Ctrl is Control on a Mac', keyName('Ctrl', true) === 'Control' && keyName('Q', true) === 'Q');
check('a sentence names Option', platformText('Hold Alt', true) === 'Hold Option' && platformText('Hold Alt', false) === 'Hold Alt');
check('copy is Command+C on a Mac', copyKeys(true) === 'Command+C' && copyKeys(false) === 'Ctrl+C');
// picking a card with a click (log entry 417): Ctrl on Windows, Command on a Mac (where Control and a click is a right-click); not with Shift or Alt
check('Ctrl and a click picks on Windows, a plain click or Command does not', pickClick({ ctrlKey: true }, false) && !pickClick({}, false) && !pickClick({ metaKey: true }, false) && !pickClick(null, false));
check('Command and a click picks on a Mac, Control does not', pickClick({ metaKey: true }, true) && !pickClick({ ctrlKey: true }, true));
check('...and never with Shift or Alt held too', !pickClick({ ctrlKey: true, shiftKey: true }, false) && !pickClick({ ctrlKey: true, altKey: true }, false));
check('Option+Q is read as q', keyOfEvent({ altKey: true, key: 'œ', code: 'KeyQ' }) === 'q');
check('Option+E (an accent) is read as e', keyOfEvent({ altKey: true, key: 'Dead', code: 'KeyE' }) === 'e');
check('Option+2 is read as 2', keyOfEvent({ altKey: true, key: '™', code: 'Digit2' }) === '2');
check('a plain key is what it typed', keyOfEvent({ altKey: false, key: 'q', code: 'KeyQ' }) === 'q');
check('Alt+a letter keeps the letter', keyOfEvent({ altKey: true, key: 'a', code: 'KeyQ' }) === 'a');
check('Alt+an arrow stays an arrow', keyOfEvent({ altKey: true, key: 'ArrowUp', code: 'ArrowUp' }) === 'ArrowUp');

if (failed) { console.error(`${failed} platform key checks failed.`); process.exit(1); }
console.log('All platform key checks passed.');
