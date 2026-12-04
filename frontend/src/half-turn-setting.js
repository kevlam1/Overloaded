// "Turn the table by half a turn" in Settings (2026-12-03 feedback; off by default): with it on, Ctrl+Q and Ctrl+E turn the Shared view's table 180 degrees instead of 90
// (src/plane-camera.js asks halfTurns()). Kept in this browser under overloaded.halfTurn ('1' is on).
const KEY = 'overloaded.halfTurn';
let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
export const halfTurns = () => on;
export function mountHalfTurnSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'half-turn';
  box.checked = on;
  box.addEventListener('change', () => { on = box.checked; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* (blocked storage: it still works for this page) */ } });
  label.append(box, ' Ctrl+Q and Ctrl+E turn the table 180°');
  host.append(label);
}
