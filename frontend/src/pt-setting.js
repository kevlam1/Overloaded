// "Always show P/T" in Settings (Kevin, 2026-12-02; on by default): a creature's power and toughness box shows all the time, not only while the pointer is on the card.
// Kept in this browser under overloaded.alwaysPT ('0' is off); the style sheet does the rest through body.pt-always.
const KEY = 'overloaded.alwaysPT';
const read = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export function mountPtSetting(host) {
  let on = read();
  document.body.classList.toggle('pt-always', on);
  if (!host) return;
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'always-pt';
  box.checked = on;
  box.addEventListener('change', () => { on = box.checked; document.body.classList.toggle('pt-always', on); try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* (blocked storage: it still works for this page) */ } });
  label.append(box, ' Always show P/T');
  host.append(label);
}
