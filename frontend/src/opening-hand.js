// The opening-hand screen (Kevin, 2026-12-01): at the start of a game your hand is shown large over the dimmed table, with
// View battlefield, Mulligan (M) and Keep hand (Enter). After a mulligan that owes cards, you click the cards that go to the bottom
// and Keep hand stays off until exactly that many are picked. The rules are in shared/mulligans.mjs; the page does the mulligan and the keep.
import { imageUrl } from '../../shared/card-image.mjs';
import { bottomOwed, canMulligan, mulliganLabel } from '../../shared/mulligans.mjs';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// onMulligan(): the page takes one mulligan (it may animate) and then calls update(game). onKeep(uids): the page keeps the hand with those cards on the bottom.
export function mountOpeningHand({ onMulligan, onKeep }) {
  const root = document.createElement('div');
  root.className = 'opening';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'opening-title');
  root.innerHTML = `
    <h2 class="opening-title" id="opening-title"></h2>
    <p class="opening-sub"></p>
    <div class="opening-fan" role="group" aria-label="Your opening hand"></div>
    <div class="opening-actions">
      <button type="button" class="opening-view">View battlefield</button>
      <button type="button" class="opening-mulligan">Mulligan <kbd>M</kbd></button>
      <button type="button" class="opening-keep">Keep hand <kbd>Enter</kbd></button>
    </div>`;
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'opening-back';
  back.hidden = true;
  back.textContent = 'Back to your hand';
  document.body.append(root, back);
  const $ = (selector) => root.querySelector(selector);

  let state = null; // { name, kind, game, picked: [uid], busy }
  const owed = () => (state ? bottomOwed(state.kind, state.game.mulligans) : 0);

  function drawFan() {
    const fan = $('.opening-fan');
    const hand = state.game.zones.hand;
    const n = hand.length;
    const step = Math.min(4, 28 / Math.max(1, n)); // degrees between cards
    // how much each card hides of the one before it: as little as 18%, as much as the room across the window needs (the fan stays inside the window)
    const width = (fan.firstElementChild?.offsetWidth || Math.min(window.innerHeight * 0.44, 400) * 0.716);
    const room = window.innerWidth * 0.86; // (the turned cards at the ends reach a little further out than their own width)
    const overlap = n > 1 ? Math.min(0.8, Math.max(0.18, 1 - (room - width) / ((n - 1) * width))) : 0;
    fan.style.setProperty('--overlap', overlap.toFixed(3));
    const old = new Map([...fan.children].map((node) => [node.dataset.uid, node]));
    const nodes = hand.map((card, i) => {
      const node = old.get(card.uid) ?? makeCard(card);
      const off = i - (n - 1) / 2;
      node.style.setProperty('--turn', `${(off * step).toFixed(2)}deg`);
      node.style.setProperty('--drop', `${(off * off * 2.2).toFixed(1)}px`);
      node.style.zIndex = String(i + 1);
      const at = state.picked.indexOf(card.uid);
      node.classList.toggle('picked', at >= 0);
      node.setAttribute('aria-pressed', String(at >= 0));
      node.querySelector('.opening-mark').textContent = at < 0 ? '' : state.kind === 'drawthree' ? 'Bottom' : `Bottom ${at + 1}`; // (Houston's go in a random order: no number)
      node.disabled = owed() === 0 || state.busy;
      return node;
    });
    fan.replaceChildren(...nodes);
  }

  function makeCard(card) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'opening-card';
    node.dataset.uid = card.uid;
    node.setAttribute('aria-label', card.n);
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.src = imageUrl(card.p ?? card.i, 'normal');
    img.addEventListener('error', () => { img.remove(); node.classList.add('no-picture'); }, { once: true });
    const name = document.createElement('span');
    name.className = 'opening-name';
    name.textContent = card.n;
    const mark = document.createElement('span');
    mark.className = 'opening-mark';
    node.append(img, name, mark);
    node.addEventListener('click', () => {
      if (!state || state.busy || owed() === 0) return;
      const at = state.picked.indexOf(card.uid);
      if (at >= 0) state.picked.splice(at, 1);
      else if (state.picked.length < owed()) state.picked.push(card.uid);
      draw();
    });
    return node;
  }

  function draw() {
    if (!state) return;
    const need = owed();
    $('.opening-title').textContent = need ? `Select ${state.picked.length} / ${need} ${need === 1 ? 'card' : 'cards'} to put on the bottom` : state.name;
    const taken = state.game.mulligans;
    $('.opening-sub').textContent = `${mulliganLabel(state.kind)} mulligan${taken ? ` · ${plural(taken, 'mulligan', 'mulligans')} taken` : ''}`;
    $('.opening-mulligan').disabled = state.busy || !canMulligan(state.game, state.kind);
    $('.opening-keep').disabled = state.busy || state.picked.length !== need;
    drawFan();
  }

  function setPeek(on) {
    root.hidden = on;
    back.hidden = !on;
    if (!on) $('.opening-keep').focus({ preventScroll: true });
  }

  $('.opening-view').addEventListener('click', () => setPeek(true));
  back.addEventListener('click', () => setPeek(false));
  $('.opening-mulligan').addEventListener('click', async () => {
    if (!state || state.busy || !canMulligan(state.game, state.kind)) return;
    state.busy = true; state.picked = []; draw();
    try { await onMulligan(); } finally { if (state) { state.busy = false; draw(); } }
  });
  $('.opening-keep').addEventListener('click', () => {
    if (!state || state.busy || state.picked.length !== owed()) return;
    const picked = [...state.picked];
    if (onKeep(picked) !== false) close();
  });
  // M and Enter while the screen is up; every other game key waits until the hand is kept (Tab and Escape still work)
  window.addEventListener('keydown', (event) => {
    if (!state) return;
    if (!back.hidden) { if (event.key === 'Escape' || event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); setPeek(false); } return; }
    if (event.key === 'Tab' || event.key === 'Escape' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.stopPropagation();
    if (event.key === 'm' || event.key === 'M') { event.preventDefault(); $('.opening-mulligan').click(); }
    else if (event.key === 'Enter' && !(event.target instanceof Element && event.target.closest('.opening-card, .opening-view'))) { event.preventDefault(); $('.opening-keep').click(); }
  }, true);

  function open({ name, kind, game }) {
    if (window.__overloadedNoOpening) return; // (the browser checks, whose clicks it would block: scripts/lib/browser.mjs)
    state = { name, kind, game, picked: [], busy: false };
    root.classList.toggle('still', reduced());
    draw();
    setPeek(false);
  }
  // A new game state while the screen is up (after a mulligan, or a save coming back): picks of cards no longer in the hand are dropped.
  function update(game) {
    if (!state || !game) return;
    state.game = game;
    state.picked = state.picked.filter((uid) => game.zones.hand.some((card) => card.uid === uid)).slice(0, owed());
    draw();
  }
  function close() { state = null; root.hidden = true; back.hidden = true; }
  return { open, update, close, isOpen: () => state !== null };
}
