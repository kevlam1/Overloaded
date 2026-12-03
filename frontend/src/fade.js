// Menus and small windows fade out instead of vanishing (Kevin, 2026-12-03: "menus that pop up should appear smoothly and fade in and out"). They fade in from the style
// sheet (menu-in, at the end of style.css). Only the opacity changes: a menu's submenus are placed against the window, and a moving parent would carry them along.
// The element stops taking the pointer and keys at once, and loses its ids, so a new menu opened while it fades is the only one that answers.
// Under prefers-reduced-motion, and in the browser checks (window.__overloadedNoFade: a fading menu would still match their selectors), it is removed at once.
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const FADE_MS = 130;

export function fadeOut(element, ms = FADE_MS) {
  if (!element?.isConnected) return;
  if (reduced() || window.__overloadedNoFade || typeof element.animate !== 'function') { element.remove(); return; }
  element.inert = true;
  element.style.pointerEvents = 'none';
  element.classList.add('fading-out');
  element.removeAttribute('id');
  for (const node of element.querySelectorAll('[id]')) node.removeAttribute('id');
  for (const node of [element, ...element.querySelectorAll('[role]')]) node.removeAttribute('role');
  element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' }).finished.then(() => element.remove(), () => element.remove());
}
