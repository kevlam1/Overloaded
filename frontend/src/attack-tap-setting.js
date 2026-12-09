// "Attacking taps" in Settings (Kevin, 2026-12-09, log entry 484; on by default): declaring an attack taps the attackers, except a card with vigilance (shared/combat.mjs
// attackTaps). Off, attacks tap nothing, for a board where another card gives vigilance (that can't be seen). Kept in this browser under overloaded.attackTaps.
const KEY = 'overloaded.attackTaps';
export function attackTapsOn() { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } }
export function mountAttackTapSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'attack-taps';
  box.checked = attackTapsOn();
  box.addEventListener('change', () => { try { localStorage.setItem(KEY, box.checked ? 'on' : 'off'); } catch { /* (blocked storage: the default stays) */ } });
  label.append(box, ' Attacking taps');
  host.append(label);
}
