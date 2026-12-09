// Quick chat on the live table (Kevin, 2026-12-08): the preset window, opened from the speech button by your life or its key (T by default), and the bubble shown
// next to a player for a few seconds when they say one. The presets, and which says show: shared/quick-chat.mjs. The page writes and reads them (pages/table/table.js).
import { CHAT_PRESETS, CHAT_GROUPS, BUBBLE_MS } from '../../shared/quick-chat.mjs';
import { effectsMoving } from './vfx.js';

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

let open = null; // the open window's close()

// Opens the window above `anchor` (below it when there is no room), or closes it when it is open (the button and its key both toggle it).
// onPick(id) runs with the preset's id once one is clicked; the window closes first.
export function openQuickChat({ anchor, onPick }) {
  if (open) { open(); return; }
  const panel = make('div', 'chat-menu');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Quick chat');
  for (const group of CHAT_GROUPS) {
    const section = make('div', 'chat-group');
    section.setAttribute('role', 'group');
    section.setAttribute('aria-label', group.title);
    const grid = make('div', 'chat-grid');
    for (const preset of CHAT_PRESETS.filter((each) => each.group === group.id)) {
      const button = make('button', 'secondary chat-preset', preset.text);
      button.type = 'button';
      button.dataset.chat = preset.id;
      button.addEventListener('click', () => { close(); onPick(preset.id); });
      grid.append(button);
    }
    section.append(make('p', 'chat-group-title', group.title), grid);
    panel.append(section);
  }
  document.body.append(panel);
  const box = anchor.getBoundingClientRect();
  const size = panel.getBoundingClientRect();
  const above = box.top - size.height - 8;
  panel.style.left = `${clamp(box.left + box.width / 2 - size.width / 2, 8, window.innerWidth - size.width - 8)}px`;
  panel.style.top = `${above >= 8 ? above : clamp(box.bottom + 8, 8, window.innerHeight - size.height - 8)}px`;
  const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } };
  const onAway = (event) => { if (!panel.contains(event.target) && !anchor.contains(event.target)) close(false); };
  function close(focus = true) {
    panel.remove();
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onAway, true);
    anchor.setAttribute('aria-expanded', 'false');
    open = null;
    if (focus) anchor.focus();
  }
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onAway, true);
  anchor.setAttribute('aria-expanded', 'true');
  open = close;
  panel.querySelector('button')?.focus();
}

// A bubble next to `anchor` (a player's row or life; null puts it at the top of the window) with the player's name and the words, for BUBBLE_MS.
// A new one from the same player replaces theirs. It fades in and out only when the Effects switch is on and motion is not reduced.
const bubbles = new Map(); // uid -> the bubble shown
// Says another player's chat to a screen reader only (2026-12-08): the bubble is hidden from it, and the dice banner used before showed every chat a second time at the top.
let spoken = null;
export function speakChat(text) {
  if (!spoken) { spoken = make('p', 'sr-only chat-spoken'); spoken.setAttribute('aria-live', 'polite'); document.body.append(spoken); }
  // (a screen reader reads a live line only when its words change: the same chat twice in a row is emptied first, then written on the next frame)
  if (spoken.textContent !== text) { spoken.textContent = text; return; }
  spoken.textContent = '';
  requestAnimationFrame(() => { spoken.textContent = text; });
}

export function chatBubble(uid, anchor, { who, text, color = null }) {
  bubbles.get(uid)?.remove();
  const bubble = make('div', 'chat-bubble');
  bubble.setAttribute('aria-hidden', 'true'); // (the page says it for a screen reader)
  bubble.dataset.uid = uid;
  if (color) bubble.style.setProperty('--chat-color', color);
  bubble.append(make('span', 'chat-who', who), make('span', 'chat-text', text));
  const moving = effectsMoving();
  if (!moving) bubble.classList.add('still');
  document.body.append(bubble);
  const size = bubble.getBoundingClientRect();
  const box = anchor && anchor.getBoundingClientRect().width > 0 ? anchor.getBoundingClientRect() : null;
  if (!box) {
    bubble.style.left = `${(window.innerWidth - size.width) / 2}px`;
    bubble.style.top = '64px';
  } else {
    // beside it, on the side with room (the Players list is on the right, so usually its left), level with its middle
    const left = box.left - size.width - 10 >= 8 ? box.left - size.width - 10 : box.right + 10;
    bubble.classList.add(left < box.left ? 'from-right' : 'from-left');
    bubble.style.left = `${clamp(left, 8, window.innerWidth - size.width - 8)}px`;
    bubble.style.top = `${clamp(box.top + box.height / 2 - size.height / 2, 8, window.innerHeight - size.height - 8)}px`;
  }
  bubbles.set(uid, bubble);
  setTimeout(() => {
    if (bubbles.get(uid) === bubble) bubbles.delete(uid);
    if (!moving) { bubble.remove(); return; }
    bubble.classList.add('leaving');
    setTimeout(() => bubble.remove(), 260);
  }, BUBBLE_MS);
  return bubble;
}
