// Sleeves and playmats in the browser (Kevin, 2026-12-08: "my own sleeves and playmats that the other players see"; the limits and the order of tries are in shared/look.mjs).
// A picked file is never stored as it is: it is drawn on a canvas and saved as a WebP picture (JPEG where the browser can't make WebP), shrunk until it fits the
// database's limit. So whatever was picked (a huge photo, an SVG, a GIF), what is stored and shown to others is a plain, small picture.
// The last sleeve and playmat I picked are kept in this browser only (MY_LOOK_KEY), so the next table starts with them.
import { drawSize, fitPicture, readLook, goodPicture } from '../../shared/look.mjs';
import { makeSafeStore } from './safe-store.js';

export const MY_LOOK_KEY = 'overloaded.look';
const FILE_MAX = 30 * 1024 * 1024; // (a bigger file is refused before it is opened: reading it could stall the page)
const BEHIND = '#1a1a1a'; // (a see-through picture is drawn over the table's dark, since a JPEG has no see-through parts)
const store = makeSafeStore();

// file: a File from an <input type="file">; key: 'sl' (sleeve) or 'mat' (playmat). Returns { url } or { error } in a few words.
export async function pictureFromFile(file, key) {
  if (!file || !/^image\//.test(file.type ?? '')) return { error: 'Pick a picture file.' };
  if (file.size > FILE_MAX) return { error: 'That file is too large.' };
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { return { error: 'That picture can’t be read.' }; }
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return { error: 'This browser can’t make pictures.' };
    const encode = async (size, quality) => {
      canvas.width = size.width; canvas.height = size.height;
      context.fillStyle = BEHIND; context.fillRect(0, 0, size.width, size.height);
      context.imageSmoothingQuality = 'high';
      // the whole picture, every time: a sleeve's is stretched to the card's shape (Kevin, 2026-12-10, log entry 511: "Stretch to fill"; it was cut from the middle before,
      // which lost the top and bottom of a tall picture), and a playmat's size already has the picture's shape
      context.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, 0, 0, size.width, size.height);
      const webp = canvas.toDataURL('image/webp', quality);
      return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
    };
    const result = await fitPicture(key, drawSize(key, bitmap.width, bitmap.height), encode);
    return result.url ? { url: result.url } : { error: 'That picture is too detailed to store.' };
  } finally {
    bitmap.close?.();
  }
}

// My last picks in this browser: { sl, mat }, each a good picture or null.
export function myLook() {
  try { return readLook(JSON.parse(store.get(MY_LOOK_KEY) ?? 'null')); } catch { return readLook(null); }
}
// Keeps my picks for the next table (a full storage only means they aren't remembered).
export function keepMyLook({ sl = null, mat = null }) {
  if (!sl && !mat) return store.remove(MY_LOOK_KEY);
  return store.set(MY_LOOK_KEY, JSON.stringify({ ...(sl ? { sl } : {}), ...(mat ? { mat } : {}) }));
}

// The CSS value for a picture: url("data:..."), or '' for none. Only a picture the rules' pattern accepts (base64 characters only, so nothing can break out
// of the quotes); anything else gives '' and the plain card back shows.
export const cssPicture = (url) => (goodPicture('mat', url) ? `url("${url}")` : '');

// Settings, Look (table page only). "Others' sleeves and playmats": on unless switched off, kept in this browser (Claude's suggestion, 2026-12-08: a way to hide
// a picture a stranger picked). And my playmat, changed or removed during a match (the sleeve is fixed once the match starts, so it isn't offered there).
export const OTHERS_KEY = 'overloaded.othersLook';
export const othersLookOn = () => store.get(OTHERS_KEY) !== 'off';
const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
export function mountOthersLookSwitch(host, onChange) {
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'others-look';
  box.checked = othersLookOn();
  box.addEventListener('change', () => { store.set(OTHERS_KEY, box.checked ? 'on' : 'off'); onChange(box.checked); });
  label.append(box, ' Others’ sleeves and playmats');
  host.append(label);
}
// A row already dressed like Settings' rows (src/settings-tidy.js dresses only switches, lists and sliders). A click on the row opens the file box (the label's first
// control), like a click on a switch's row. Returns { show(url) } to show my playmat or none.
export function mountMatSetting(host, { onFile, onRemove, onMiss = () => {} }) {
  if (!host) return { show() {} };
  const label = make('label', 'set-row mat-row');
  label.dataset.tidy = 'done';
  const file = make('input');
  file.type = 'file';
  file.id = 'my-mat-file';
  file.accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
  file.hidden = true;
  const text = make('span', 'set-text');
  text.append(make('span', 'set-name', 'Your playmat'), make('span', 'set-hint', 'Click, drop or paste a picture. Everyone sees it.'));
  const preview = make('span', 'mat-preview');
  preview.setAttribute('aria-hidden', 'true');
  const change = make('button', 'secondary mat-change', 'Change');
  change.type = 'button';
  change.id = 'my-mat';
  const remove = make('button', 'secondary mat-remove', 'Remove');
  remove.type = 'button';
  remove.id = 'my-mat-remove';
  const controls = make('span', 'mat-controls');
  controls.append(preview, change, remove);
  label.append(file, text, controls);
  change.addEventListener('click', (event) => { event.preventDefault(); file.value = ''; file.click(); });
  remove.addEventListener('click', (event) => { event.preventDefault(); onRemove(); });
  file.addEventListener('change', () => { const picked = file.files?.[0]; if (picked) onFile(picked); });
  host.append(label);
  acceptPicture(label, { onFile, onMiss }); // (drop or paste a picture on the row: log entry 512)
  return {
    show(url) {
      preview.style.backgroundImage = cssPicture(url);
      preview.classList.toggle('set', Boolean(url));
      remove.hidden = !url;
      change.textContent = url ? 'Change' : 'Add';
    },
  };
}

// ---- Drop and paste (Kevin, 2026-12-10, log entry 512: "lets do both, make sure the ui is modern and good"; instead of image addresses, which would need the site's
// security policy opened to other sites) ----
// A picture dropped on a target, or pasted (Ctrl+V or Command+V) while the pointer is on it or it has the focus, goes to onFile like a picked file; the page shrinks and stores
// it as always, so nothing is fetched from another site. While a file is dragged over the page, every target shows that it takes a drop (body.picture-dragging); the one
// under the pointer lights up (.drop-over). A file let go anywhere else is caught, so the browser never opens it in place of the game. onMiss(words): what to say when
// there was no picture (a link dragged from another page, a paste of text).
const pictureTargets = new Set();
const imageIn = (list) => {
  for (const item of list ?? []) {
    const file = typeof item.getAsFile === 'function' ? (item.kind === 'file' && /^image\//.test(item.type) ? item.getAsFile() : null) : (/^image\//.test(item.type ?? '') ? item : null);
    if (file) return file;
  }
  return null;
};
const carriesFile = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
const carriesLink = (event) => [...(event.dataTransfer?.types ?? [])].includes('text/uri-list');
const live = (entry) => entry.target.isConnected && !entry.target.closest('[hidden]') && entry.enabled();
let pageListening = false;
function listenOnPage() {
  if (pageListening) return;
  pageListening = true;
  let depth = 0;
  const done = () => { depth = 0; document.body.classList.remove('picture-dragging'); };
  document.addEventListener('dragenter', (event) => { if (!carriesFile(event) || ![...pictureTargets].some(live)) return; depth += 1; document.body.classList.add('picture-dragging'); });
  document.addEventListener('dragleave', (event) => { if (!carriesFile(event)) return; depth -= 1; if (depth <= 0) done(); });
  document.addEventListener('dragover', (event) => { if (carriesFile(event) && [...pictureTargets].some(live)) event.preventDefault(); }); // (so a drop off a target is caught below, not opened by the browser)
  document.addEventListener('drop', (event) => { if (carriesFile(event) && [...pictureTargets].some(live)) event.preventDefault(); done(); });
  document.addEventListener('dragend', done);
  window.addEventListener('blur', done);
  document.addEventListener('paste', (event) => {
    const active = document.activeElement;
    const typing = active instanceof HTMLElement && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) && active.type !== 'file';
    const entry = [...pictureTargets].filter(live).find((each) => each.target.contains(active) || (!typing && each.target.matches(':hover')));
    if (!entry) return;
    const file = imageIn(event.clipboardData?.items) ?? imageIn(event.clipboardData?.files);
    if (!file) { if (!typing) entry.onMiss('No picture to paste. Copy an image first.'); return; }
    event.preventDefault();
    entry.target.classList.add('pasted');
    setTimeout(() => entry.target.classList.remove('pasted'), 600);
    entry.onFile(file);
  });
}
// target: the element that takes the picture. enabled(): false while it can't change (a sleeve once the match has started). Returns nothing.
export function acceptPicture(target, { onFile, onMiss = () => {}, enabled = () => true }) {
  if (!target) return;
  const entry = { target, onFile, onMiss, enabled };
  pictureTargets.add(entry);
  listenOnPage();
  let depth = 0;
  const leave = () => { depth = 0; target.classList.remove('drop-over'); };
  target.addEventListener('dragenter', (event) => { if (!(carriesFile(event) || carriesLink(event)) || !live(entry)) return; event.preventDefault(); depth += 1; target.classList.add('drop-over'); });
  target.addEventListener('dragover', (event) => { if (!(carriesFile(event) || carriesLink(event)) || !live(entry)) return; event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; });
  target.addEventListener('dragleave', () => { depth -= 1; if (depth <= 0) leave(); });
  target.addEventListener('drop', (event) => {
    if (!live(entry)) return;
    event.preventDefault();
    leave();
    const file = imageIn(event.dataTransfer?.files) ?? imageIn(event.dataTransfer?.items);
    if (file) onFile(file);
    else onMiss(carriesLink(event) ? 'That’s a link. Copy the image and paste it here.' : 'Drop a picture file.');
  });
}
