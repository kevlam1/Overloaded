// Hover tips (Kevin, 2026-11-28: rework the tooltips): the browser's own tooltip of a `title` is replaced by a small styled bubble above the element (below it when there is no room).
// The words stay in `title`: while the bubble shows they are moved to data-tip-title, so the browser does not show its own as well, and they are put back when it hides.
// Mouse and pen only (a touch has no hover), after a short rest, gone on a press, a key, a scroll or the pointer leaving. Imported once by each page for its side effect.
// The test browser turns it off (window.__overloadedNoTips, scripts/lib/browser.mjs), because the checks read `title` attributes.
const DELAY_MS = 450;
let bubble = null;
let owner = null;
let timer = null;

function bubbleEl() {
  if (bubble) return bubble;
  bubble = document.createElement('div');
  bubble.className = 'tip-bubble';
  bubble.setAttribute('role', 'tooltip');
  bubble.hidden = true;
  document.body.append(bubble);
  return bubble;
}

function hide() {
  clearTimeout(timer); timer = null;
  if (owner) {
    const words = owner.getAttribute('data-tip-title');
    if (words !== null) { owner.setAttribute('title', words); owner.removeAttribute('data-tip-title'); }
    owner = null;
  }
  if (bubble) bubble.hidden = true;
}

function show(element) {
  const words = element.getAttribute('title');
  if (!words || !element.isConnected) return;
  owner = element;
  element.setAttribute('data-tip-title', words);
  element.removeAttribute('title');
  const tip = bubbleEl();
  tip.textContent = words;
  tip.hidden = false;
  const at = element.getBoundingClientRect();
  const box = tip.getBoundingClientRect();
  const room = document.documentElement;
  const above = at.top - box.height - 8 >= 4;
  const top = above ? at.top - box.height - 8 : Math.min(at.bottom + 8, room.clientHeight - box.height - 4);
  const left = Math.max(4, Math.min(at.left + at.width / 2 - box.width / 2, room.clientWidth - box.width - 4));
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  tip.dataset.side = above ? 'above' : 'below';
}

if (typeof document !== 'undefined' && !window.__overloadedNoTips) {
  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const element = event.target.closest?.('[title]');
    if (!element || element === owner) return;
    hide();
    timer = setTimeout(() => show(element), DELAY_MS);
  });
  document.addEventListener('pointerout', (event) => {
    const leaving = owner ?? event.target.closest?.('[title]');
    if (leaving && !leaving.contains(event.relatedTarget)) hide();
  });
  for (const type of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(type, hide, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('blur', hide);
}
