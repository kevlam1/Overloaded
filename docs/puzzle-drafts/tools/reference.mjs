// Prints what a puzzle may use, read from the Overloaded project (read only): every card in the lessons' card table with what the engine
// gives it, and every rule quote the lessons and puzzles already use (so a draft never quotes a rule from memory).
// Run from puzzle-drafts: node tools/reference.mjs [cards|rules]
import { CARDS, LESSONS } from '../../../shared/tutorial/lessons/index.mjs';
import { PUZZLES } from '../../../shared/puzzles/index.mjs';

const what = process.argv[2] ?? 'cards';
if (what === 'cards') {
  for (const [name, card] of Object.entries(CARDS).sort(([a], [b]) => a.localeCompare(b))) {
    const extra = ['spell', 'ability', 'aura', 'grant', 'protection', 'ward', 'sacMana'].filter((key) => card[key] !== undefined).map((key) => `${key}=${JSON.stringify(card[key])}`);
    console.log(`${name} | ${card.t} | ${card.m ?? ''} | ${card.pt ?? ''} | k=${(card.k ?? []).join(',')} | mn=${(card.mn ?? []).join(',')} | ${extra.join(' ')}`);
  }
}
if (what === 'rules') {
  const seen = new Map();
  for (const item of [...LESSONS, ...PUZZLES]) for (const rule of item.rules ?? []) {
    const list = seen.get(rule.cr) ?? new Set();
    list.add(rule.quote);
    seen.set(rule.cr, list);
  }
  const order = (cr) => cr.split(/(\d+)/).filter(Boolean).map((part) => (/^\d+$/.test(part) ? part.padStart(5, '0') : part)).join('');
  for (const cr of [...seen.keys()].sort((a, b) => order(a).localeCompare(order(b)))) for (const quote of seen.get(cr)) console.log(`${cr} :: ${quote}`);
}
