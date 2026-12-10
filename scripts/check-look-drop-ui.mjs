// Short browser check of dropping and pasting a sleeve or playmat picture on the lobby's tiles (log entry 512; src/look-pictures.js acceptPicture). The look card is
// shown alone, offline (it is hidden until a lobby is joined), so the picture is kept in this browser and nothing is sent. Real headless Chrome; the drag and the paste
// carry a real picture file, made on a canvas.
// Run from the repo root: node scripts/check-look-drop-ui.mjs [--screenshot]
import { createServer } from 'vite';
import { openBrowser, closeAllBrowsers, sleep } from './lib/browser.mjs';

const PORT = 5216;
const SHOT = process.argv.includes('--screenshot');
let checks = 0;
const failures = [];
const check = (name, ok, detail = '') => { checks += 1; if (!ok) failures.push(name); console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };
let server;
try {
  server = await createServer({ configFile: 'vite.config.js', logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1' } });
  await server.listen();
  const browser = await openBrowser('look-drop', { width: 1366, height: 800 });
  const ev = (expression) => browser.eval(expression);
  await browser.goto(`http://127.0.0.1:${PORT}/pages/lobby/index.html`);
  await ev(`localStorage.removeItem('overloaded.look')`);
  await browser.goto(`http://127.0.0.1:${PORT}/pages/lobby/index.html`);
  await sleep(800);
  await ev(`(() => { const card = document.querySelector('.room-look'); for (let el = card; el && el !== document.body; el = el.parentElement) { el.hidden = false; if (getComputedStyle(el).display === 'none') el.style.display = 'block'; } card.scrollIntoView({ block: 'center' }); })()`);
  await ev(`(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 840; const x = c.getContext('2d'); x.fillStyle = '#2b6cb0'; x.fillRect(0, 0, 600, 840); const blob = await new Promise((d) => c.toBlob(d, 'image/png')); window.__file = new File([blob], 'pic.png', { type: 'image/png' }); })()`);
  const drag = (target, type) => ev(`(() => { const dt = new DataTransfer(); dt.items.add(window.__file); ${target}.dispatchEvent(new DragEvent('${type}', { bubbles: true, cancelable: true, dataTransfer: dt })); })()`);
  const paste = (fill) => ev(`(() => { const dt = new DataTransfer(); ${fill}; document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt })); })()`);
  const stored = () => ev(`JSON.parse(localStorage.getItem('overloaded.look') || '{}')`);
  const sleeveTile = `document.getElementById('pick-sleeve').closest('.look-tile')`;

  // dragging a picture over a tile lights it
  await drag('document.body', 'dragenter');
  await drag(sleeveTile, 'dragenter');
  const lit = await ev(`({ page: document.body.classList.contains('picture-dragging'), over: ${sleeveTile}.classList.contains('drop-over'), color: getComputedStyle(${sleeveTile}).borderTopStyle })`);
  check('dragging a picture over the sleeve tile lights it', lit.page && lit.over && lit.color === 'solid', JSON.stringify(lit));
  if (SHOT) await browser.screenshot('scratch-look-drop.png');

  // dropping it sets the sleeve
  await drag(sleeveTile, 'drop');
  await sleep(1500);
  check('dropping a picture sets the sleeve', Boolean((await stored()).sl) && await ev(`document.getElementById('pick-sleeve').classList.contains('set') && !document.body.classList.contains('picture-dragging')`));

  // pasting with the pointer over the playmat tile sets the playmat
  const box = await ev(`(() => { const r = document.getElementById('pick-mat').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
  await sleep(150);
  await paste('dt.items.add(window.__file)');
  await sleep(1500);
  check('pasting a picture over the playmat tile sets the playmat', Boolean((await stored()).mat));

  // pasting text there says there is no picture
  await paste(`dt.setData('text/plain', 'hello')`);
  await sleep(200);
  const said = await ev(`document.body.innerText.includes('No picture to paste')`);
  check('pasting text over a tile says there is no picture', said);
  await closeAllBrowsers();
} catch (error) {
  failures.push('the check script itself ran without an error');
  console.log(`FAIL  the check script itself ran without an error  (${error.message})`);
  await closeAllBrowsers();
} finally {
  await server?.close();
}
console.log(failures.length ? `${failures.length} of ${checks} look drop checks FAILED.` : `All ${checks} look drop checks passed.`);
process.exit(failures.length ? 1 : 0);
