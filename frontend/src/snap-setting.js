// "Snap to other cards" in Settings (Kevin, 2026-12-03: "Off by default, a switch in Settings."; log entry 441): while a card is carried on the battlefield it lines up with the
// column or row of other cards (shared/snap-cells.mjs) and a guide line shows it. Kept in this browser under overloaded.snapCards ('1' is on).
const KEY = 'overloaded.snapCards';
let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
export const snapToCards = () => on;
export function mountSnapSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'snap-cards';
  box.checked = on;
  box.addEventListener('change', () => { on = box.checked; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* (blocked storage: it still works for this page) */ } });
  label.append(box, ' Snap to other cards');
  host.append(label);
}
