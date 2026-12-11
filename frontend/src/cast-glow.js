// "Can I cast this?" (Dec 9 pick; Kevin, 2026-12-09, log entry 508: "sure" to a basic version): a card in my hand, or my commander in the command zone, that my untapped mana
// sources and my mana box can pay for gets a soft edge (CSS .castable). What it counts and what it can't know: shared/cast-check.mjs. The cost lines ("Noncreature spells cost
// {1} more to cast") come from the rules files of the cards on every battlefield (src/card-rules.js, one small file per group of cards, each fetched once).
// Settings, Cards: "Show what I can cast" (on by default, kept in this browser under overloaded.castGlow) and "Count mana from" (overloaded.castGlowFrom). Only for me: nothing is saved or sent.
import { parseCost, costLinesOf, costChange, canPay, costColors } from '../../shared/cast-check.mjs';
import { manaSourceOf } from '../../shared/land-mana.mjs';

const KEY = 'overloaded.castGlow';
export function castGlowOn() { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } }
// Which mana the glow counts (Kevin, 2026-12-10, log entry 529): my untapped mana sources and my mana pool (both, the default), only the mana pool, or only the board.
const FROM_KEY = 'overloaded.castGlowFrom';
export const GLOW_FROM = [['both', 'Board and mana pool'], ['pool', 'Mana pool only'], ['board', 'Board only']];
export function castGlowFrom() { try { const value = localStorage.getItem(FROM_KEY); return GLOW_FROM.some(([id]) => id === value) ? value : 'both'; } catch { return 'both'; } }

// host: the Settings group; onChange: draw again.
export function mountCastGlowSetting(host, onChange = () => {}) {
  if (!host) return;
  const label = document.createElement('label');
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'cast-glow', checked: castGlowOn() });
  box.addEventListener('change', () => { try { localStorage.setItem(KEY, box.checked ? 'on' : 'off'); } catch { /* (blocked storage: the default stays) */ } onChange(); });
  label.append(box, ' Show what I can cast');
  // the mana it counts, greyed out while the glow is off
  const fromLabel = document.createElement('label');
  const pick = document.createElement('select');
  pick.id = 'cast-glow-from';
  for (const [id, text] of GLOW_FROM) { const option = document.createElement('option'); option.value = id; option.textContent = text; pick.append(option); }
  pick.value = castGlowFrom();
  pick.disabled = !box.checked;
  pick.addEventListener('change', () => { try { localStorage.setItem(FROM_KEY, pick.value); } catch { /* (blocked storage: the default stays) */ } onChange(); });
  box.addEventListener('change', () => { pick.disabled = !box.checked; });
  fromLabel.append('Count mana from ', pick);
  host.append(label, fromLabel);
}

// What my untapped cards can make, one list of choices each. A source that also costs generic mana (a Signet's {1}) counts only what it makes beyond that cost.
export function sourcesOf(cards, info) {
  const out = [];
  for (const card of cards ?? []) {
    if (!card || card.tapped === true) continue;
    const source = manaSourceOf(info(card), card);
    if (!source?.choices.length || (source.creature && card.sick === true)) continue;
    // (a Signet's {1}, {T}: Add {U}{B} nets one mana, either U or B; a bigger cost takes letters from the front)
    const net = (choice) => (source.cost === 1 ? [...choice].map((_, at) => choice.slice(0, at) + choice.slice(at + 1)) : [choice.slice(source.cost)]);
    const choices = source.cost > 0 ? [...new Set(source.choices.flatMap(net))].filter(Boolean) : source.choices;
    if (choices.length) out.push(choices);
  }
  return out;
}

// read(): { game, fields: { uid: battlefield cards } (every player's, mine included), me: my uid }. info(card): the card list entry. rules: a rules loader (load(name)).
// pool: the mana box (pool()). handOf(uid) and commandOf(uid): my card's element in the hand or the command zone. Returns { update }.
export function mountCastGlow({ read, info, rules, pool }) {
  const lines = new Map(); // card name -> its cost lines ([] for none), or null while its rules load
  let waiting = 0;
  function linesOf(name) {
    if (lines.has(name)) return lines.get(name);
    lines.set(name, null);
    waiting++;
    rules.load(name).then(({ state, entry }) => {
      if (state === 'failed') { lines.delete(name); return; } // (the network failed: the next update asks again)
      lines.set(name, state === 'ready' ? (entry?.f ?? []).slice(0, 1).flatMap((face) => costLinesOf(face?.x)) : []);
    }).finally(() => { waiting--; update(); });
    return null;
  }
  function update() {
    const glows = [...document.querySelectorAll('#hand > .card[data-uid], #command-zone .card[data-uid]')];
    const now = read();
    const game = now?.game;
    if (!game || !castGlowOn()) { for (const element of glows) element.classList.remove('castable'); return; }
    const active = [];
    for (const [uid, cards] of Object.entries(now.fields ?? {})) {
      for (const card of cards ?? []) {
        if (!card?.n || card.tok === true || card.faceDown === true || /\bLand\b/.test(String(card.t ?? ''))) continue;
        for (const line of linesOf(card.n) ?? []) active.push({ line, mine: uid === now.me });
      }
    }
    const from = castGlowFrom(); // (log entry 529: board, mana pool, or both)
    const sources = from === 'pool' ? [] : sourcesOf(game.zones.battlefield, info);
    const box = from === 'board' ? {} : pool?.pool?.() ?? {};
    const tax = game.tax ?? {};
    for (const element of glows) {
      const uid = element.dataset.uid;
      const inHand = element.closest('#hand');
      const card = (inHand ? game.zones.hand : game.zones.command)?.find((each) => each.uid === uid);
      const entry = card ? info(card) : null;
      const type = String(entry?.t ?? card?.t ?? '');
      const text = card?.m || entry?.m || '';
      const cost = text ? parseCost(text) : null;
      let castable = false;
      if (card && cost && !/\bLand\b/.test(type.split('//')[0]) && card.emb !== true) {
        const extra = costChange(active, type.split('//')[0], costColors(text)) + (inHand ? 0 : 2 * (Number.isInteger(tax[uid]) ? tax[uid] : 0));
        castable = canPay(cost, { extra, sources, pool: box });
      }
      element.classList.toggle('castable', castable);
      if (inHand) document.querySelector(`.hand-lift-layer > .card[data-copy-of="${uid}"]`)?.classList.toggle('castable', castable); // (the copy shown lifted under the pointer)
    }
  }
  pool?.listen?.(() => update());
  return { update, loading: () => waiting > 0 };
}
