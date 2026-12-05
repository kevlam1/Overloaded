// Writing a note (Kevin, 2026-12-05, log entry 419: "editing note should have the entire card appear on the writer's screen instead of another ui, the text editing is on the item
// itself", and Create note the same way). The note is shown big in the middle of the writer's screen only, and the words are typed on it. Above it: its shape (a card, half a card
// high, a quarter of a card high) and the size of its words. Enter or Save keeps it, a click outside keeps it too (or cancels when it is empty), Escape cancels.
// openNoteEditor({ title, text, look, maxLength, returnFocus }) returns a promise of { text, look: { shape, size } }, or null when cancelled. look as in shared/zones.mjs noteLook.
import { NOTE_SHAPES, NOTE_SIZES, NOTE_SIZE_DEFAULT } from '../../shared/zones.mjs';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const SHAPE_WORDS = { card: 'Card', half: 'Half', quarter: 'Quarter' };
let current = null;

export function openNoteEditor({ title = 'Note', text = '', look = null, maxLength = 200, returnFocus = null } = {}) {
  current?.close(null);
  return new Promise((resolve) => {
    let shape = NOTE_SHAPES.includes(look?.shape) ? look.shape : 'card';
    let size = Number.isInteger(look?.size) ? look.size : NOTE_SIZE_DEFAULT;
    const layer = make('div', 'note-editor-layer');
    const panel = make('div', 'note-editor');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', title);

    // the shape and the size of the words
    const tools = make('div', 'note-editor-tools');
    const shapes = make('div', 'note-editor-shapes');
    shapes.setAttribute('role', 'group');
    shapes.setAttribute('aria-label', 'Shape');
    const shapeButtons = NOTE_SHAPES.map((each) => { const button = make('button', 'note-editor-shape', SHAPE_WORDS[each]); button.type = 'button'; button.dataset.shape = each; button.addEventListener('click', () => { shape = each; draw(); paper.focus(); }); return button; });
    shapes.append(...shapeButtons);
    const sizes = make('div', 'note-editor-sizes');
    sizes.setAttribute('role', 'group');
    sizes.setAttribute('aria-label', 'Text size');
    const smaller = make('button', 'note-editor-size', 'A−'); smaller.type = 'button'; smaller.setAttribute('aria-label', 'Smaller words'); smaller.title = 'Smaller words';
    const bigger = make('button', 'note-editor-size', 'A+'); bigger.type = 'button'; bigger.setAttribute('aria-label', 'Bigger words'); bigger.title = 'Bigger words';
    smaller.addEventListener('click', () => { size = Math.max(1, size - 1); draw(); paper.focus(); });
    bigger.addEventListener('click', () => { size = Math.min(NOTE_SIZES, size + 1); draw(); paper.focus(); });
    sizes.append(smaller, bigger);
    tools.append(shapes, sizes);

    // the note itself, big: the words are typed on it
    const paper = make('textarea', 'note-editor-paper');
    paper.value = String(text ?? '');
    paper.maxLength = maxLength;
    paper.spellcheck = false;
    paper.placeholder = 'Type the note';
    paper.setAttribute('aria-label', title);
    const foot = make('div', 'note-editor-foot');
    const help = make('p', 'note-editor-help', 'Enter saves. Esc cancels.');
    help.setAttribute('role', 'status');
    const save = make('button', 'note-editor-save', 'Save'); save.type = 'button';
    foot.append(help, save);
    panel.append(tools, paper, foot);
    layer.append(panel);
    document.body.append(layer);

    function draw() {
      paper.dataset.shape = shape;
      paper.dataset.size = String(size);
      for (const button of shapeButtons) button.setAttribute('aria-pressed', String(button.dataset.shape === shape));
      smaller.disabled = size <= 1;
      bigger.disabled = size >= NOTE_SIZES;
    }
    let done = false;
    function close(value) {
      if (done) return;
      done = true;
      current = null;
      document.removeEventListener('keydown', onKey, true);
      layer.remove();
      if (value === null && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      resolve(value);
    }
    function keep({ quiet = false } = {}) {
      const words = paper.value.trim();
      if (!words) { if (quiet) { close(null); return; } help.textContent = 'Type the note first.'; help.classList.add('bad'); paper.focus(); return; }
      close({ text: words, look: { shape, size } });
    }
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(null); return; }
      if (event.key === 'Enter' && !event.shiftKey && event.target === paper) { event.preventDefault(); event.stopPropagation(); keep(); }
    };
    paper.addEventListener('input', () => { help.classList.remove('bad'); help.textContent = 'Enter saves. Esc cancels.'; });
    save.addEventListener('click', () => keep());
    layer.addEventListener('pointerdown', (event) => { if (event.target === layer) { event.preventDefault(); keep({ quiet: true }); } }); // (a click outside keeps it, or cancels an empty one)
    for (const type of ['click', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu']) layer.addEventListener(type, (event) => { event.stopPropagation(); if (type === 'contextmenu') event.preventDefault(); }); // (nothing reaches the table under it)
    document.addEventListener('keydown', onKey, true);
    current = { close };
    draw();
    paper.focus({ preventScroll: true });
    paper.setSelectionRange(paper.value.length, paper.value.length);
    requestAnimationFrame(() => { if (!done) paper.focus({ preventScroll: true }); }); // (the menu that opened this gives the focus back to its card as it closes: take it again)
  });
}
