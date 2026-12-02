// "Attachments" in Settings (Kevin, 2026-12-02): which side of a card an attached Aura or Equipment peeks out from, Top (the default), Left, Right or Bottom.
// Kept in this browser under overloaded.attachSide. It decides where a card is put when this player attaches it; the place is stored, so the others see it there too.
const KEY = 'overloaded.attachSide';
const SIDES = [['top', 'Top'], ['left', 'Left'], ['right', 'Right'], ['bottom', 'Bottom']];
export function attachSide() {
  try { const value = localStorage.getItem(KEY); return SIDES.some(([id]) => id === value) ? value : 'top'; } catch { return 'top'; }
}
export function mountAttachSetting(host) {
  if (!host) return;
  const label = document.createElement('label');
  const pick = document.createElement('select');
  pick.id = 'attach-side';
  for (const [id, text] of SIDES) { const option = document.createElement('option'); option.value = id; option.textContent = text; pick.append(option); }
  pick.value = attachSide();
  pick.addEventListener('change', () => { try { localStorage.setItem(KEY, pick.value); } catch { /* (blocked storage: the default stays) */ } });
  label.append('Attachments ', pick);
  host.append(label);
}
