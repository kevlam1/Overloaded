// "Count commander tax" in Settings (Kevin, 2026-12-02, on by default): a commander moved out of the command zone adds a cast to its tax by itself (shared/commander-zone.mjs autoTax).
// Kept in this browser under overloaded.autoTax.
const KEY = 'overloaded.autoTax';
export function autoTaxOn() { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } }
export function mountAutoTaxSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'auto-tax';
  box.checked = autoTaxOn();
  box.addEventListener('change', () => { try { localStorage.setItem(KEY, box.checked ? 'on' : 'off'); } catch { /* (blocked storage: the default stays) */ } });
  label.append(box, ' Count commander tax');
  host.append(label);
}
