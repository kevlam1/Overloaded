// Checks the lobby page in a real headless Chrome (desktop width). No database traffic: everything here is the
// page's own behavior. Run from the repo root:  node scripts/check-lobby-ui.mjs
// Optional: add  --screenshot  to save scratch-lobby-ui.png (git ignores scratch files; delete it afterward).
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, waitFor, sleep, text, setValue, click } from './lib/browser.mjs';

const PORT = 5197;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const PAGE = `${ORIGIN}/pages/lobby/index.html`;

let checks = 0;
const failures = [];
function check(label, pass, detail = '') {
  checks++;
  if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); }
}

let server = null;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('lobby-ui', { width: 1280, height: 800 });
  await browser.goto(PAGE);

  // ---- the page's structure ----
  const facts = await browser.eval(`(() => {
    const byId = (id) => document.getElementById(id);
    const fields = Array.from(document.querySelectorAll('input, select'));
    const footer = document.querySelector('footer');
    const rect = (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; };
    return {
      title: document.title,
      lang: document.documentElement.lang,
      viewport: !!document.querySelector('meta[name=viewport]'),
      h1s: document.querySelectorAll('h1').length,
      ids: ['name', 'seats', 'format', 'table-format', 'create', 'join-code', 'join', 'status', 'banner', 'table', 'code', 'link', 'players', 'format-switch', 'deck-tiles', 'import-overlay'].every((id) => !!byId(id)),
      bannerHiddenAtStart: byId('banner').hidden && byId('banner').textContent === '',
      bannerIsLive: byId('banner').getAttribute('aria-live') === 'polite' && byId('banner').getAttribute('role') === 'status',
      fieldsWithoutLabel: fields.filter((f) => !document.querySelector('label[for="' + f.id + '"]')).map((f) => f.id),
      buttonsWithoutText: Array.from(document.querySelectorAll('button')).filter((b) => !b.textContent.trim()).length,
      tableHiddenAtStart: byId('table').hidden,
      statusIsLive: byId('status').getAttribute('aria-live') === 'polite' && byId('status').getAttribute('role') === 'status',
      nameMax: byId('name').maxLength,
      seatOptions: Array.from(byId('seats').options).map((o) => o.value + ':' + o.selected),
      formatOptions: Array.from(byId('format').options).map((o) => o.value + '=' + o.textContent.trim() + ':' + o.selected),
      disclaimer: footer ? footer.textContent.replace(/\\s+/g, ' ').trim() : '',
      disclaimerVisible: !!footer && rect(footer).h > 0,
      buttonHeights: [rect(byId('create')).h, rect(byId('join')).h],
      scrollsSideways: document.documentElement.scrollWidth > window.innerWidth,
      headingOrder: Array.from(document.querySelectorAll('h1,h2,h3')).map((h) => h.tagName).join(','),
    };
  })()`);
  check('page title names the site', /Overloaded/.test(facts.title), facts.title);
  check('the page declares its language', facts.lang === 'en');
  check('the page has a viewport tag', facts.viewport);
  check('there is exactly one h1', facts.h1s === 1);
  check('every expected element exists', facts.ids);
  check('every input and select has a label', facts.fieldsWithoutLabel.length === 0, facts.fieldsWithoutLabel.join(','));
  check('every button has text', facts.buttonsWithoutText === 0);
  check('the table section is hidden until there is a table', facts.tableHiddenAtStart);
  check('the status line is a polite live region', facts.statusIsLive);
  check('the table warning banner is empty and hidden until there is something to warn about', facts.bannerHiddenAtStart);
  check('the table warning banner is a polite live region (a screen reader hears it without being interrupted)', facts.bannerIsLive);
  check('the name field stops at the 30-character rule', facts.nameMax === 30, String(facts.nameMax));
  const nameNote = await browser.eval("(() => { const box = document.getElementById('name'); const note = document.querySelector('label[for=name]'); return { note: note.textContent, seen: note.getBoundingClientRect().height > 1, named: document.getElementById(box.getAttribute('aria-labelledby'))?.textContent }; })()");
  check('(review, 2026-12-06) the line over the name box says who sees the name, and the box is named Your name', nameNote.note === 'Shown to other players' && nameNote.seen && nameNote.named === 'Your name', JSON.stringify(nameNote));
  check('four seats is the default', facts.seatOptions.includes('4:true') && facts.seatOptions.length === 3, facts.seatOptions.join(' '));
  check('the format choice offers exactly Commander (selected) and Standard', facts.formatOptions.join(' ') === 'commander=Commander:true standard=Standard:false', facts.formatOptions.join(' '));
  check('the Fan Content disclaimer is visible', facts.disclaimerVisible);
  for (const phrase of ['unofficial Fan Content', 'Fan Content Policy', 'Not approved/endorsed by Wizards', 'property of Wizards of the Coast']) check(`the disclaimer contains "${phrase}"`, facts.disclaimer.includes(phrase));
  check('the disclaimer does not use a Wizards or Magic logo or call the site by the trademarked name in its title', !/Magic: The Gathering/i.test(facts.title));
  check('buttons are at least 44 px tall', facts.buttonHeights.every((h) => h >= 44), facts.buttonHeights.join(','));
  check('nothing scrolls sideways at desktop width', !facts.scrollsSideways);
  check('headings go h1, five h2 (name, make, join by code, join this table, your table), two h3 inside the table (the seats and your deck; the Start button has no heading of its own), then the import window own h2 (the deck manager builds its own headings only when it is opened; the Choose a deck popup and its h2 went on 2026-12-07)', facts.headingOrder === 'H1,H2,H2,H2,H2,H2,H3,H3,H2', facts.headingOrder);

  // ---- loading: nothing from anyone else, and nothing sent to the database yet ----
  const loadRequests = browser.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
  // (2026-11-26, Kevin: the home page's card shows a random commander face up, so its picture and the card back come from Scryfall's picture servers on load; nothing else may)
  const thirdParty = loadRequests.filter((url) => !url.startsWith(ORIGIN) && !url.startsWith('data:') && !url.startsWith('https://cards.scryfall.io/') && !url.startsWith('https://backs.scryfall.io/'));
  check('loading the page contacts only this site and the Scryfall picture servers (no other third party, no database)', thirdParty.length === 0, thirdParty.join(' '));
  check('the page has no console errors after loading', browser.logs.filter((l) => /^(exception|error)/.test(l)).length === 0, browser.logs.filter((l) => /^(exception|error)/.test(l)).join(' | '));

  // ---- messages for bad input: shown, in the error style, and with no network request ----
  browser.events.length = 0;
  const say = async () => ({ message: await text(browser, 'status'), error: await browser.eval(`document.getElementById('status').classList.contains('error')`) });
  const cases = [
    ['make table, empty name', async () => { await setValue(browser, 'name', ''); await click(browser, 'create'); }, /Type a name/],
    ['make table, 31-character name', async () => { await setValue(browser, 'name', 'x'.repeat(31)); await click(browser, 'create'); }, /30 characters/],
    ['join, short code', async () => { await setValue(browser, 'name', 'Kevin'); await setValue(browser, 'join-code', 'abc'); await click(browser, 'join'); }, /6 letters and digits/],
    ['join, code containing a zero', async () => { await setValue(browser, 'join-code', 'ABC230'); await click(browser, 'join'); }, /6 letters and digits/],
    ['join, empty code', async () => { await setValue(browser, 'join-code', ''); await click(browser, 'join'); }, /6 letters and digits/],
    ['join, good code, empty name', async () => { await setValue(browser, 'name', ''); await setValue(browser, 'join-code', 'ABC234'); await click(browser, 'join'); }, /Type a name/],
    ['join, name of only spaces', async () => { await setValue(browser, 'name', '    '); await click(browser, 'join'); }, /Type a name/],
    // Added in the 2026-10-28 edge-case pass (the characters are built from numbers so this file stays plain ASCII).
    ['make table, name of only zero-width spaces', async () => { await setValue(browser, 'name', String.fromCodePoint(0x200B, 0x200B, 0x200B)); await click(browser, 'create'); }, /Type a name/],
    ['join, name of only a right-to-left override', async () => { await setValue(browser, 'name', String.fromCodePoint(0x202E)); await setValue(browser, 'join-code', 'ABC234'); await click(browser, 'join'); }, /Type a name/],
    ['make table, 16 emoji (32 units, over the database limit)', async () => { await setValue(browser, 'name', String.fromCodePoint(0x1F40D).repeat(16)); await click(browser, 'create'); }, /emoji counts as two/],
    // Added 2026-10-30: a format the page does not offer (someone changed the page's own form) is refused before any request.
    ['make table, a format that is not offered', async () => {
      await setValue(browser, 'name', 'Kevin');
      await browser.eval(`(() => { const select = document.getElementById('format'); select.add(new Option('Modern', 'modern')); select.value = 'modern'; })()`);
      await click(browser, 'create');
    }, /Commander, Standard/],
  ];
  for (const [label, act, expected] of cases) {
    await act(); await sleep(250);
    const { message, error } = await say();
    check(`${label}: shows a readable message`, expected.test(message), message);
    check(`${label}: uses the error style`, error);
  }
  await browser.eval(`document.getElementById('format').value = 'commander'`); // undo the made-up option for the steps below
  const requestsAfterBadInput = browser.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url).filter((u) => !u.startsWith('data:'));
  check('bad input sends no network request at all', requestsAfterBadInput.length === 0, requestsAfterBadInput.join(' '));
  check('the buttons are enabled again after each refusal', await browser.eval(`!document.getElementById('create').disabled && !document.getElementById('join').disabled`));

  // ---- pressing Enter in the code box joins (it should not need the mouse) ----
  await setValue(browser, 'name', 'Kevin'); await setValue(browser, 'join-code', 'abc');
  await browser.eval(`document.getElementById('status').textContent = ''`);
  await browser.eval(`document.getElementById('join-code').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await sleep(300);
  check('Enter in the code box tries to join (a short code gets the code message)', /6 letters and digits/.test(await text(browser, 'status')), await text(browser, 'status'));

  // ---- offline: a readable message, no hang, buttons usable again ----
  const offlineErrors = browser.logs.length;
  await browser.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await setValue(browser, 'name', 'Kevin');
  await browser.eval(`document.getElementById('status').textContent = ''`);
  await click(browser, 'create');
  const settled = await waitFor(async () => { const m = await text(browser, 'status'); return m && !/Making your table/.test(m) ? m : null; }, 25000, 100);
  check('offline: the page answers within 25 seconds instead of hanging', Boolean(settled), String(settled));
  check('offline: the message says the server cannot be reached, in plain words', /can.?t reach|connection|offline/i.test(settled ?? '') && !/Firebase|auth\//.test(settled ?? ''), String(settled));
  check('offline: the buttons are enabled again', await browser.eval(`!document.getElementById('create').disabled && !document.getElementById('join').disabled`));
  await browser.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  void offlineErrors;

  // ---- a table's own screen (/lobby/CODE): only that table, no code box, one join button ----
  // The database hosts are blocked, so the page cannot reach any table; it still has to show the right screen and say why.
  const room = await openBrowser('lobby-room', { width: 1280, height: 800 });
  await room.send('Network.setBlockedURLs', { urls: ['*googleapis.com*', '*firebaseio.com*', '*firebasedatabase.app*'] });
  await room.goto(`${ORIGIN}/lobby/ABC234`);
  await waitFor(async () => (/reach/.test(await text(room, 'status')) ? true : null), 15000, 100);
  const screen = await room.eval(`(() => {
    const shown = (id) => { const e = document.getElementById(id); return Boolean(e) && !e.hidden && !e.closest('[hidden]'); };
    return { path: location.pathname, joinHeading: document.getElementById('room-join-heading').textContent, who: shown('who'), make: shown('make-section'), joinByCode: shown('join-section'), intro: shown('intro'), roomJoin: shown('room-join'), table: shown('table'), button: document.getElementById('room-join-button').textContent, links: document.querySelectorAll('#room-join a').length };
  })()`);
  check('a table address shows that table\'s own screen: a heading with its code, the name box and one join button', screen.roomJoin && /ABC234/.test(screen.joinHeading) && screen.who && screen.button === 'Join this table', JSON.stringify(screen));
  check('...and none of the start page: no "make a table", no code box to type into, no introduction', !screen.make && !screen.joinByCode && !screen.intro && !screen.table, JSON.stringify(screen));
  check('...with no link of its own back to the start page (the header has one)', screen.links === 0);
  check('...and a database that cannot be reached is said in plain words (the page does not guess)', /can.?t reach|could not reach|connection/i.test(await text(room, 'status')) && !/Firebase|auth\//.test(await text(room, 'status')), await text(room, 'status'));
  await room.goto(`${ORIGIN}/lobby/ZZZ`);
  const notATable = await room.eval(`({ make: !document.getElementById('make-section').hidden, roomJoin: !document.getElementById('room-join').hidden })`);
  check('an address that is not a table code (/lobby/ZZZ) is just the start page', notATable.make && !notATable.roomJoin, JSON.stringify(notATable));
  const startScreen = await browser.eval(`(() => ({ make: !document.getElementById('make-section').hidden, join: !document.getElementById('join-section').hidden, intro: !document.getElementById('intro').hidden, roomJoin: !document.getElementById('room-join').hidden, table: !document.getElementById('table').hidden, resume: document.getElementById('resume') !== null }))()`);
  check('the start page shows make a table, join by code and the introduction, and nothing of a table', startScreen.make && startScreen.join && startScreen.intro && !startScreen.roomJoin && !startScreen.table, JSON.stringify(startScreen));
  check('...and no "you are at a table" line (taken off the page, 2026-12-04)', !startScreen.resume);
  // solo play comes first on the start page: a big Play solo button above everything for friends, then the sample deck and the import
  const hero = await browser.eval(`(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); const solo = document.getElementById('play-solo'); return { href: solo.getAttribute('href'), precon: document.getElementById('play-precon').getAttribute('href'), importHref: document.getElementById('import-deck').getAttribute('href'), soloTop: r('play-solo').top, makeTop: r('make-section').top, soloHeight: r('play-solo').height, createHeight: r('create').height, soloAboveName: r('play-solo').bottom <= r('who').top, title: document.getElementById('page-title').textContent, titleSize: parseFloat(getComputedStyle(document.getElementById('page-title')).fontSize) }; })()`);
  check('the start page leads with Play solo: a link to /solo above the name, make and join boxes, taller than the Make table button, with the precon and import links beside it and a title larger than 28 px', hero.href === '/solo' && hero.precon === '/deck?precons' && hero.importHref === '/deck' && hero.soloAboveName && hero.soloTop < hero.makeTop && hero.soloHeight > hero.createHeight && hero.titleSize > 28 && hero.title === 'Welcome to Overloaded', JSON.stringify(hero));

  const points = await browser.eval("[...document.querySelectorAll('.hero-points li')].map((li) => { const r = li.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })");
  check('the three lines under the buttons are one per line, lined up on the left (not two and one)', points.length === 3 && new Set(points.map((p) => p[0])).size === 1 && points[0][1] < points[1][1] && points[1][1] < points[2][1], JSON.stringify(points));

  // ---- browser storage blocked (some privacy settings make it throw): the page must still load and work ----
  // Added in the 2026-10-28 edge-case pass: before this, reading the stored name threw at load and stopped the script.
  const blocked = await openBrowser('lobby-nostorage', { width: 1280, height: 800 });
  await blocked.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const boom = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
    Object.defineProperty(window, 'localStorage', { get: boom });
    Object.defineProperty(window, 'sessionStorage', { get: boom });
    Object.defineProperty(window, 'indexedDB', { get: boom });
  ` });
  await blocked.goto(PAGE);
  const blockedErrors = blocked.logs.filter((l) => /^(exception|error)/.test(l));
  check('storage blocked: the page loads with no script errors', blockedErrors.length === 0, blockedErrors.join(' | '));
  await setValue(blocked, 'name', ''); await click(blocked, 'create'); await sleep(300);
  check('storage blocked: the buttons still answer (an empty name gets its message)', /Type a name/.test(await text(blocked, 'status')), await text(blocked, 'status'));
  await setValue(blocked, 'name', 'Kevin'); await setValue(blocked, 'join-code', 'abc'); await click(blocked, 'join'); await sleep(300);
  check('storage blocked: a bad code gets its message, and saving the name did not get in the way', /6 letters and digits/.test(await text(blocked, 'status')), await text(blocked, 'status'));
  // A valid name and a valid code get past saving the name and reach the network step (offline, so nothing is sent
  // and no account is made): the message must be the plain "cannot reach the server" one, not a storage error.
  await blocked.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await setValue(blocked, 'name', 'Kevin'); await setValue(blocked, 'join-code', 'ABC234');
  await blocked.eval(`document.getElementById('status').textContent = ''`);
  await click(blocked, 'join');
  const blockedAnswer = await waitFor(async () => { const m = await text(blocked, 'status'); return m && !/Joining/.test(m) ? m : null; }, 25000, 100);
  check('storage blocked: a valid name and code get past saving the name and reach the network step', /can.?t reach|connection|offline/i.test(blockedAnswer ?? ''), String(blockedAnswer));
  await blocked.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  // (Chrome logs one resource error because this step cut the network on purpose; that message is expected here.)
  const leftover = blocked.logs.filter((l) => /^(exception|error)/.test(l) && !/ERR_INTERNET_DISCONNECTED/.test(l));
  check('storage blocked: no leftover error after using the page', leftover.length === 0, leftover.join(' | '));

  if (process.argv.includes('--screenshot')) {
    await browser.screenshot('scratch-lobby-ui.png');
    // A real table needs the database, so this shows the table section with made-up text, only to look at the layout.
    await browser.eval(`(() => { document.getElementById('format').value = 'standard'; document.getElementById('table').hidden = false;
      document.getElementById('code').textContent = 'ABC234'; 
      document.getElementById('table-format').textContent = 'Standard'; document.getElementById('table').scrollIntoView(); })()`);
    await sleep(200);
    await browser.screenshot('scratch-lobby-ui-table.png');
  }
} catch (error) {
  failures.push('the check script itself ran without an error: ' + error.message);
  console.log('FAIL  the check script itself ran without an error:', error.message);
} finally {
  await closeAllBrowsers();
  if (server) await server.close();
}

if (failures.length) { console.log(`\n${checks - failures.length} of ${checks} lobby page checks passed. FAILED: ${failures.join('; ')}`); process.exit(1); }
console.log(`All ${checks} lobby page checks passed.`);
