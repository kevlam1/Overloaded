// Leaving and coming back, with three real browsers against the REAL project (List 9, 2026-12-04; about 1 minute).
// Friends reported that a player who left a match could not rejoin by the link, and that after the match the lobby showed
// "Empty seat" but refused every join. The cause found: the host's page went to the lobby before End match freed the leaver's
// seat, so it stayed held for him and everyone else was refused. Rejoining mid-match by the link already worked (checked here too).
// Ann (host) makes a three-seat table, Bo and Cy join, the match starts. Cy leaves and comes back by the link, leaves again,
// Ann ends the match: the seat must be free in the database, and Di, a newcomer, must get it from the lobby.
// Run: node --env-file=.env scripts/check-rejoin-live.mjs
// Makes one throwaway table and deletes it; four kept accounts (scratch-profiles, reused every run; --fresh makes new ones and deletes them). Exit 0 all passed, 1 a check failed.
import { LIVE_PORT } from './lib/live-port.mjs';
import { createServer } from 'vite';
import { openBrowser, openLiveBrowser, FRESH_ACCOUNTS, accountsLine, closeAllBrowsers, waitFor, authOf, sleep, text, tableShown, setValue, click } from './lib/browser.mjs';
import { emptyLibrary, addDeck, serializeLibrary, LIBRARY_KEY } from '../shared/deck-library.mjs';

const DB = (process.env.FIREBASE_DATABASE_URL ?? '').replace(/\/$/, '');
const API_KEY = process.env.FIREBASE_API_KEY ?? '';
if (!DB || !API_KEY) { console.log('The Firebase settings are not in the environment. Run: node --env-file=.env scripts/check-rejoin-live.mjs'); process.exit(1); }
const ORIGIN = `http://127.0.0.1:${LIVE_PORT}`;
const PAGE = `${ORIGIN}/pages/lobby/index.html`;
const rest = async (method, path, token) => {
  const response = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(token)}`, { method });
  let json = null; try { json = await response.json(); } catch {}
  return { status: response.status, json };
};
const deleteAccount = (token) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json', Referer: 'https://overloaded-spell.vercel.app/' }, body: JSON.stringify({ idToken: token }) }).catch(() => {});

const results = [];
const record = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

// One saved Commander deck per player, written the way the deck page writes it.
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let idNumber = 0;
const libraryFor = (commander) => addDeck(emptyLibrary(), {
  version: 1, name: 'Deck', savedAt: new Date().toISOString(), skipped: 0, text: '', commander: [uuid(100)],
  cards: [{ i: uuid(100), n: commander, qty: 1, section: 'commander' }, { i: uuid(1), n: 'Island', qty: 30, section: 'main' }],
}, { format: 'commander', bracket: null, newId: () => `d${String(++idNumber).padStart(10, '0')}` }).library;

const pathIs = (browser, path) => waitFor(async () => (await browser.eval('location.pathname')) === path ? true : null, 25000, 200);
// The match buttons (Leave, End the match) work once the table page knows the match is on and who you are.
const matchReady = (browser) => waitFor(async () => (await browser.eval(`!document.getElementById('match-actions').hidden`)) || null, 25000, 200);
const statusOf = (browser) => browser.eval(`document.getElementById('status')?.textContent ?? ''`).catch(() => '');
const dialogOpen = (browser) => browser.eval(`document.getElementById('deck-dialog').open`);
async function readyUp(browser) {
  await click(browser, 'ready');
  await waitFor(async () => (await dialogOpen(browser)) || null, 8000, 100);
  await browser.eval(`(() => { const s = document.getElementById('deck-dialog-pick'); s.value = s.options[0].value; s.dispatchEvent(new Event('change')); })()`);
  await click(browser, 'deck-dialog-ok');
}

let server = null; let exitCode = 0;
const people = {}; let code = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: LIVE_PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const [ann, bo, cy] = [await openLiveBrowser('rejoin-ann'), await openLiveBrowser('rejoin-bo'), await openLiveBrowser('rejoin-cy')];
  for (const [page, commander] of [[ann, 'Krenko, Mob Boss'], [bo, 'Ezuri, Renegade Leader'], [cy, 'Talrand, Sky Summoner']]) {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.fakeImages('https://cards.scryfall.io/*');
    await page.goto(PAGE);
    await page.eval(`localStorage.setItem(${JSON.stringify(LIBRARY_KEY)}, ${JSON.stringify(serializeLibrary(libraryFor(commander)))})`);
    await page.goto(PAGE);
  }
  await setValue(ann, 'name', 'Ann');
  await ann.eval(`(() => { const s = document.getElementById('seats'); s.value = '3'; s.dispatchEvent(new Event('change')); })()`);
  await click(ann, 'create');
  await waitFor(async () => (await tableShown(ann)) || null, 20000);
  people.ann = await authOf(ann);
  code = (await text(ann, 'code')).trim();
  for (const [page, name, key] of [[bo, 'Bo', 'bo'], [cy, 'Cy', 'cy']]) {
    await setValue(page, 'name', name);
    await setValue(page, 'join-code', code);
    await click(page, 'join');
    await waitFor(async () => (await tableShown(page)) || null, 20000);
    people[key] = await authOf(page);
  }
  const seats = async () => (await rest('GET', `tables/${code}/seats`, people.ann.token)).json ?? [];
  record('three players hold seats 1 to 3', JSON.stringify((await seats()).slice(1)) === JSON.stringify([people.ann.uid, people.bo.uid, people.cy.uid]));

  for (const page of [ann, bo, cy]) await readyUp(page);
  await waitFor(async () => (await ann.eval(`document.getElementById('start').disabled`)) === false ? true : null, 20000, 250);
  await click(ann, 'start');
  for (const page of [ann, bo, cy]) await pathIs(page, `/table/${code}`);
  record('the match starts and all three are at the table page', (await cy.eval('location.pathname')) === `/table/${code}`);

  // Cy leaves mid-match and comes back by the table's link.
  await matchReady(cy);
  // Cy draws a card first, so a game dealt again would show (8 cards in hand instead of the 7 of a new deal)
  const cyPublic = async () => { const p = (await rest('GET', `tables/${code}/public/${people.cy.uid}`, people.ann.token)).json; return p ? { hand: p.counts?.hand, library: p.counts?.library, battlefield: (p.battlefield ?? []).length } : null; };
  await waitFor(async () => (await cyPublic())?.hand === 7 ? true : null, 20000, 250);
  // Cy plays his commander with the automatic commander tax off, so no cast is counted: once he comes back, only his deck says it is his commander (entry 402)
  const menuPick = async (page, selector, words) => {
    const opened = await page.eval(`(() => { const c = document.querySelector(${JSON.stringify(selector)}); if (!c) return false; const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); return true; })()`);
    await sleep(250);
    return opened && page.eval(`(() => { const items = [...document.querySelectorAll('.card-menu [role="menuitem"]')]; const m = items.find((x) => ${JSON.stringify(words)}.includes(x.textContent.trim())); if (!m) return items.map((x) => x.textContent.trim()).join('|'); m.click(); return true; })()`);
  };
  const cyCommand = async () => (await rest('GET', `tables/${code}/public/${people.cy.uid}/command`, people.ann.token)).json;
  await cy.eval("localStorage.setItem('overloaded.autoTax', 'off')");
  const commanderUid = await cy.eval("document.querySelector('#command .cmd-slot .card')?.dataset.uid ?? null");
  const played = await menuPick(cy, '#command .cmd-slot .card', ['Play', 'Cast', 'Battlefield', 'Move to battlefield']);
  record('Cy plays his commander with no cast counted: his command zone is empty', played === true && Boolean(await waitFor(async () => ((await cyCommand()) === null ? true : null), 15000, 250)), JSON.stringify({ played, commanderUid, command: await cyCommand() }));
  await click(cy, 'draw');
  const before = await waitFor(async () => { const p = await cyPublic(); return p?.hand === 8 ? p : null; }, 15000, 250);
  record('Cy draws: 8 cards in his hand before he leaves', Boolean(before), JSON.stringify(await cyPublic()));
  await click(cy, 'leave'); // (the page asks first; the test browser says yes)
  record('Cy leaves: his browser goes to the start page', Boolean(await pathIs(cy, '/')), await statusOf(cy));
  record('his member entry is gone', (await rest('GET', `tables/${code}/members/${people.cy.uid}`, people.ann.token)).json === null);
  record('his seat is kept for him while the match is on', (await seats())[3] === people.cy.uid);
  const otherPiles = (page) => page.eval(`document.querySelectorAll('#battlefield .plane-piles:not(.mine)').length`);
  record("Ann's Shared view shows only Bo's piles now, not Cy's (List 9)", Boolean(await waitFor(async () => (await otherPiles(ann)) === 1 ? true : null, 15000, 250)), String(await otherPiles(ann)));
  await cy.goto(`${ORIGIN}/lobby/${code}`);
  record('Cy opens the table link again and is taken back to the table page, not told it closed', Boolean(await pathIs(cy, `/table/${code}`)), await cy.eval(`document.querySelector('.closed-table')?.textContent ?? ''`));
  record('...and he is a member again, in seat 3', (await rest('GET', `tables/${code}/members/${people.cy.uid}/seat`, people.ann.token)).json === '3');
  await matchReady(cy);
  const handOnPage = await waitFor(async () => { const n = await cy.eval(`document.querySelectorAll('#hand .card').length`); return n > 0 ? n : null; }, 20000, 250);
  record('his game is as he left it: the same 8 cards in hand on his page, the same library and battlefield', handOnPage === 8 && JSON.stringify(await cyPublic()) === JSON.stringify(before), JSON.stringify({ handOnPage, now: await cyPublic(), before }));
  const sent = await menuPick(cy, `#battlefield > .card[data-uid="${commanderUid}"]`, ['Command zone', 'Move to command zone']);
  record('after coming back, Cy can still send his commander back to the command zone', sent === true && Boolean(await waitFor(async () => ((await cyCommand()) !== null ? true : null), 15000, 250)), JSON.stringify({ sent, status: await statusOf(cy) }));
  record("Ann's table shows Cy's piles again", Boolean(await waitFor(async () => (await otherPiles(ann)) === 2 ? true : null, 15000, 250)), String(await otherPiles(ann)));

  // Cy leaves again, and Ann ends the match.
  await matchReady(cy);
  await click(cy, 'leave');
  record('Cy leaves again', Boolean(await pathIs(cy, '/')) && (await rest('GET', `tables/${code}/members/${people.cy.uid}`, people.ann.token)).json === null, await statusOf(cy));
  await matchReady(ann);
  await click(ann, 'end-match');
  record("Ann ends the match and her page goes back to the lobby", Boolean(await pathIs(ann, `/lobby/${code}`)));
  const freed = await waitFor(async () => ((await seats())[3] ?? null) === null ? true : null, 15000, 250);
  record('the seat Cy left is free in the database', Boolean(freed), JSON.stringify(await seats()));
  record("Ann's lobby shows seat 3 as an empty seat", Boolean(await waitFor(async () => (await ann.eval(`Boolean(document.querySelector('#players .empty-seat[data-seat="3"]'))`)) || null, 15000, 250)));
  const di = await openLiveBrowser('rejoin-di');
  await di.goto(PAGE);
  await setValue(di, 'name', 'Di');
  await setValue(di, 'join-code', code);
  await click(di, 'join');
  await waitFor(async () => (await tableShown(di)) || null, 20000);
  people.di = await authOf(di);
  const diSeat = people.di?.uid ? (await rest('GET', `tables/${code}/members/${people.di.uid}/seat`, people.ann.token)).json : null;
  record('Di, a newcomer, joins and gets that seat (the reported "Can’t join this table")', diSeat === '3', String(diSeat));

  record('no page errors', ![ann, bo, cy].some((p) => p.logs.some((l) => /^exception:/.test(l))), [ann, bo, cy].flatMap((p) => p.logs.filter((l) => /^exception:/.test(l))).join(' | '));
} catch (error) {
  record('the check script itself ran without an error', false, error.message); exitCode = 1;
} finally {
  try {
    if (people.ann?.token && code) {
      await rest('DELETE', `tables/${code}`, people.ann.token);
      await rest('DELETE', `hosts/${people.ann.uid}`, people.ann.token);
      const left = await rest('GET', `tables/${code}/meta`, people.ann.token);
      console.log(`cleanup: throwaway table removed: ${left.status === 401 || left.json === null}`);
    }
  } catch {}
  if (FRESH_ACCOUNTS) for (const account of Object.values(people)) if (account?.token) await deleteAccount(account.token);
  await closeAllBrowsers();
  if (server) await server.close();
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
console.log(accountsLine());
if (failed.length) { console.log('FAILED:', failed.map((r) => r.name).join('; ')); exitCode = 1; }
process.exit(exitCode);
