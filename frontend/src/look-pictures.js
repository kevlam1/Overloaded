// Sleeves and playmats in the browser (Kevin, 2026-12-08: "my own sleeves and playmats that the other players see"; the limits and the order of tries are in shared/look.mjs).
// A picked file is never stored as it is: it is drawn on a canvas and saved as a WebP picture (JPEG where the browser can't make WebP), shrunk until it fits the
// database's limit. So whatever was picked (a huge photo, an SVG, a GIF), what is stored and shown to others is a plain, small picture.
// The last sleeve and playmat I picked are kept in this browser only (MY_LOOK_KEY), so the next table starts with them.
import { drawSize, cutCover, fitPicture, readLook, goodPicture } from '../../shared/look.mjs';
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
      // a sleeve is cut to the card's shape from the middle of the picture; a playmat keeps all of it (its size already has the picture's shape)
      const cut = key === 'sl' ? cutCover(bitmap.width, bitmap.height, size) : { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
      context.drawImage(bitmap, cut.x, cut.y, cut.width, cut.height, 0, 0, size.width, size.height);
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
export function mountMatSetting(host, { onFile, onRemove }) {
  if (!host) return { show() {} };
  const label = make('label', 'set-row mat-row');
  label.dataset.tidy = 'done';
  const file = make('input');
  file.type = 'file';
  file.id = 'my-mat-file';
  file.accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
  file.hidden = true;
  const text = make('span', 'set-text');
  text.append(make('span', 'set-name', 'Your playmat'), make('span', 'set-hint', 'Under your battlefield. Everyone sees it.'));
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
  return {
    show(url) {
      preview.style.backgroundImage = cssPicture(url);
      preview.classList.toggle('set', Boolean(url));
      remove.hidden = !url;
      change.textContent = url ? 'Change' : 'Add';
    },
  };
}
