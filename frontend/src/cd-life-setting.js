// "Commander damage changes life" in Settings (2026-12-03 feedback; off by default): with it on, changing a player's commander damage also changes their life by the
// same amount the other way (shared/player-counters.mjs damageHitsLife). Kept in this browser under overloaded.cdLife ('1' is on). Only the live table has commander damage.
const KEY = 'overloaded.cdLife';
let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
export const cdHitsLife = () => on;
export function mountCdLifeSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'cd-life';
  box.checked = on;
  box.addEventListener('change', () => { on = box.checked; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* (blocked storage: it still works for this page) */ } });
  label.append(box, ' Commander damage changes life');
  host.append(label);
}
