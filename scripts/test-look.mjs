// Tests for shared/look.mjs: sleeves and playmats, the same limits as the database rules. Run: node scripts/test-look.mjs
import { readFileSync } from 'node:fs';
import { SLEEVE_MAX, MAT_MAX, SLEEVE_SIZE, MAT_BOX, QUALITIES, SHRINK_STEPS, goodPicture, readLook, looksOf, drawSize, cutCover, fitPicture, lookWrites, lookStyleText, MAT_TINT } from '../shared/look.mjs';

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

// The limits come from the rules file, never from the module under test (a test that reads the module's own number passes whatever the number is; entry 52's lesson).
const rules = JSON.parse(readFileSync('backend/database.rules.json', 'utf8')).rules.tables['$code'].look['$uid'];
const limitIn = (key) => Number(/length <= (\d+)/.exec(rules[key]['.validate'])?.[1]);
check('the sleeve limit is the one in the rules, 60,000', SLEEVE_MAX === limitIn('sl') && limitIn('sl') === 60000, String(limitIn('sl')));
check('the playmat limit is the one in the rules, 280,000', MAT_MAX === limitIn('mat') && limitIn('mat') === 280000, String(limitIn('mat')));
check('the picture pattern is the one in the rules', ['sl', 'mat'].every((key) => rules[key]['.validate'].includes(String.raw`matches(/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+\/]+={0,2}$/)`)));

// a data URL of exactly `length` characters (base64 body of A's)
const picture = (type, length) => { const head = `data:image/${type};base64,`; return head + 'A'.repeat(length - head.length); };

check('a WebP sleeve at exactly the limit is good', goodPicture('sl', picture('webp', SLEEVE_MAX)));
check('a sleeve one character over the limit is refused', !goodPicture('sl', picture('webp', SLEEVE_MAX + 1)));
check('a JPEG playmat at exactly its limit is good', goodPicture('mat', picture('jpeg', MAT_MAX)));
check('a playmat one character over its limit is refused', !goodPicture('mat', picture('jpeg', MAT_MAX + 1)));
check('a PNG is refused (the rules take WebP and JPEG only)', !goodPicture('sl', picture('png', 100)));
check('an SVG is refused', !goodPicture('mat', 'data:image/svg+xml;base64,PHN2Zz4='));
check('text that is not base64 is refused', !goodPicture('sl', 'data:image/webp;base64,abc def'));
check('padding is allowed only at the end, at most two', goodPicture('sl', 'data:image/webp;base64,QUJD==') && !goodPicture('sl', 'data:image/webp;base64,QU==JD') && !goodPicture('sl', 'data:image/webp;base64,QUJD==='));
check('a web address is refused (only a stored picture)', !goodPicture('mat', 'https://example.com/mat.webp'));
check('an unknown key is refused', !goodPicture('x', picture('webp', 100)));

const sl = picture('webp', 200); const mat = picture('jpeg', 300);
check('readLook keeps good pictures', JSON.stringify(readLook({ sl, mat })) === JSON.stringify({ sl, mat }));
check('readLook drops a damaged sleeve and keeps the playmat', JSON.stringify(readLook({ sl: 'data:image/png;base64,AAAA', mat })) === JSON.stringify({ sl: null, mat }));
check('readLook of nothing is two nulls', JSON.stringify(readLook(null)) === JSON.stringify({ sl: null, mat: null }));

const members = { a: { name: 'Alice' }, b: { name: 'Bob' } };
const branch = { a: { sl }, b: { sl, mat }, z: { sl } };
check('looksOf reads every member and skips a stranger', [...looksOf(branch, members).keys()].join() === 'a,b');
check('looksOf with others hidden keeps only mine', [...looksOf(branch, members, { me: 'a', hideOthers: true }).keys()].join() === 'a');
check('looksOf leaves out a member with nothing good', !looksOf({ a: { sl: 'bad' } }, members).has('a'));

check('a sleeve is always drawn at the sleeve size', JSON.stringify(drawSize('sl', 4000, 300)) === JSON.stringify(SLEEVE_SIZE));
check('a big playmat fits inside the box, keeping its shape', JSON.stringify(drawSize('mat', 3200, 1200)) === JSON.stringify({ width: 1600, height: 600 }));
check('a tall playmat fits by its height', JSON.stringify(drawSize('mat', 900, 1800)) === JSON.stringify({ width: 450, height: 900 }));
check('a small playmat is never made larger', JSON.stringify(drawSize('mat', 800, 450)) === JSON.stringify({ width: 800, height: 450 }));
check('the box is wide', MAT_BOX.width > MAT_BOX.height);

const wide = cutCover(1000, 500, SLEEVE_SIZE);
check('a wide picture cut for a sleeve keeps its full height and its middle', wide.y === 0 && wide.height === 500 && Math.abs(wide.width / wide.height - SLEEVE_SIZE.width / SLEEVE_SIZE.height) < 1e-9 && Math.abs(wide.x - (1000 - wide.width) / 2) < 1e-9);
const tall = cutCover(300, 1000, SLEEVE_SIZE);
check('a tall picture cut for a sleeve keeps its full width and its middle', tall.x === 0 && tall.width === 300 && Math.abs(tall.width / tall.height - SLEEVE_SIZE.width / SLEEVE_SIZE.height) < 1e-9 && Math.abs(tall.y - (1000 - tall.height) / 2) < 1e-9);

// fitPicture: the first try that fits wins; then smaller sizes; nothing fitting gives null
const first = await fitPicture('sl', SLEEVE_SIZE, async () => picture('webp', 100));
check('a picture that fits at once is kept at the best quality, first try', first.url !== null && first.quality === QUALITIES[0] && first.tries === 1);
let calls = [];
const later = await fitPicture('sl', SLEEVE_SIZE, async (size, quality) => { calls.push(quality); return calls.length < 3 ? picture('webp', SLEEVE_MAX + 5) : picture('webp', 500); });
check('a picture too big at first is tried at lower qualities until it fits', later.url !== null && later.quality === QUALITIES[2] && later.tries === 3);
const shrunk = await fitPicture('mat', { width: 1600, height: 900 }, async (size) => picture('jpeg', size.width >= 1600 ? MAT_MAX + 1 : 1000));
check('when no quality fits, the picture is drawn smaller and fits', shrunk.url !== null && shrunk.size.width === 1280 && shrunk.size.height === 720 && shrunk.tries === QUALITIES.length + 1);
const never = await fitPicture('sl', SLEEVE_SIZE, async () => picture('webp', SLEEVE_MAX + 1));
check('a picture that never fits gives null after every try', never.url === null && never.tries === QUALITIES.length * (SHRINK_STEPS + 1));
const png = await fitPicture('sl', SLEEVE_SIZE, async () => 'data:image/png;base64,AAAA');
check('a browser that can make neither kind stops at once with null', png.url === null && png.tries === 1);

check('in the lobby my look is written whole', JSON.stringify(lookWrites('a', { sl, mat }, { inLobby: true })) === JSON.stringify([['look/a', { sl, mat }]]));
check('in the lobby removing both deletes my entry', JSON.stringify(lookWrites('a', {}, { inLobby: true })) === JSON.stringify([['look/a', null]]));
check('in a match only the playmat is written, so the sleeve stays', JSON.stringify(lookWrites('a', { sl, mat }, { inLobby: false })) === JSON.stringify([['look/a/mat', mat]]));
check('in a match removing the playmat deletes only it', JSON.stringify(lookWrites('a', { sl }, { inLobby: false })) === JSON.stringify([['look/a/mat', null]]));

// lookStyleText: whose pictures go where (one rule per line: body, my battlefield, then one per other player)
const styleOf = (looks, uids = ['a', 'b']) => lookStyleText(new Map(Object.entries(looks)), 'a', uids).split('\n');
const bobSleeve = picture('webp', 150); const bobMat = picture('jpeg', 250);
const both = styleOf({ a: { sl, mat }, b: { sl: bobSleeve, mat: bobMat } });
check('my sleeve goes on body, so my piles and face-down cards have it', both[0].startsWith('body {') && both[0].includes(`--sleeve: url("${sl}")`) && both[0].includes('--sleeve-shift: -99999px 0'));
check('my playmat goes on my battlefield only (not on body, which would cover the Shared view\'s whole table)', !both[0].includes('--mat') && both[1].startsWith('body:not(.plane-on) #my-board > .battlefield, .plane-home.mine {') && both[1].includes(`--mat: url("${mat}")`));
check("another player's sleeve and playmat go on their areas, by their uid", both.length === 3 && both[2].startsWith(':is(.opponent[data-uid="b"], [data-owner="b"]) {') && both[2].includes(`url("${bobSleeve}")`) && both[2].includes(`url("${bobMat}")`));
const bare = styleOf({ a: { sl, mat } });
check('a player with no pictures gets the values unset on their areas, so mine never shows there', bare[2].includes('--sleeve: initial; --sleeve-shift: initial;') && bare[2].includes('--mat: initial; --mat-tint: initial;') && !bare[2].includes('url('));
check('with no pictures of mine, nothing of mine is set', styleOf({})[0] === 'body { --sleeve: initial; --sleeve-shift: initial; }');
check('a uid that is not plain letters and digits is skipped (it would go inside a selector)', styleOf({}, ['a', 'b"] body {', 'ok_1-x']).length === 3 && styleOf({}, ['a', 'ok_1-x'])[2].includes('[data-owner="ok_1-x"]'));
check('a damaged picture is never put in a url()', !styleOf({ a: { sl: 'data:image/webp;base64,AA") ; x: url("y' } })[0].includes('url('));
const hidden = lookStyleText(looksOf({ a: { sl }, b: { sl: bobSleeve, mat: bobMat } }, members, { me: 'a', hideOthers: true }), 'a', ['a', 'b']).split('\n');
check("with others' pictures switched off, mine still show and theirs are unset", hidden[0].includes(`url("${sl}")`) && hidden[2].includes('--sleeve: initial') && !hidden[2].includes('url('));
check("the playmat's tint reads Settings' Playmat opacity (--mat-dim), 45% when unset, as before (log entry 496)", MAT_TINT.split('var(--mat-dim, 45%)').length === 3 && !MAT_TINT.includes(' 45%,'));

if (failures.length) { console.log(`\n${checks - failures.length} of ${checks} look checks passed.`); process.exit(1); }
console.log(`All ${checks} look checks passed.`);
