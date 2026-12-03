// Checks shared/attach.mjs. Run: node scripts/test-attach.mjs
import { attachKind, canHost, attachmentsOf, attachCard, carryAttachments } from '../shared/attach.mjs';

let failed = 0;
const check = (label, pass) => { if (!pass) { failed++; console.log(`FAIL  ${label}`); } };
const types = { bear: 'Creature — Bear', sword: 'Artifact — Equipment', pacifism: 'Enchantment — Aura', forest: 'Basic Land — Forest' };
const card = (uid, kind, px, py) => ({ uid, n: kind, kind, px, py });
const isAttachable = (c) => attachKind(types[c.kind]) !== null;
const game = (list) => Object.freeze({ zones: Object.freeze({ battlefield: Object.freeze(list) }) });
const order = (g) => g.zones.battlefield.map((c) => c.uid).join(',');

check('kinds come from the type line, and what each may go on', attachKind(types.sword) === 'equipment' && attachKind(types.pacifism) === 'aura' && attachKind(types.bear) === null && canHost('equipment', types.bear) && !canHost('equipment', types.forest) && canHost('aura', types.forest));
let g = game([card('bear', 'bear', 20, 20), card('sword', 'sword', 50, 30), card('aura', 'pacifism', 70, 30)]);
g = attachCard(g, 'sword', 'bear', isAttachable);
check('attaching puts the card 1 row above, just behind its card', order(g) === 'sword,bear,aura' && g.zones.battlefield[0].px === 20 && g.zones.battlefield[0].py === 19);
g = attachCard(g, 'aura', 'bear', isAttachable);
check('a second one goes 2 rows above, behind the first', order(g) === 'aura,sword,bear' && g.zones.battlefield[0].py === 18 && attachmentsOf(g.zones.battlefield, 'bear', isAttachable).map((c) => c.uid).join() === 'sword,aura');
const moved = game(g.zones.battlefield.map((c) => (c.uid === 'bear' ? { ...c, px: 60, py: 25 } : c)));
const carried = carryAttachments(g, moved, isAttachable);
check('moving the card moves what is attached by the same amount', carried.zones.battlefield.find((c) => c.uid === 'sword').px === 60 && carried.zones.battlefield.find((c) => c.uid === 'aura').py === 23 && order(carried) === 'aura,sword,bear');
const pulled = game(g.zones.battlefield.map((c) => (c.uid === 'sword' ? { ...c, px: 90 } : c)));
check('dragging an attached card away detaches it', carryAttachments(g, pulled, isAttachable).zones.battlefield.find((c) => c.uid === 'sword').px === 90);
const top = attachCard(game([card('bear', 'bear', 5, 0), card('sword', 'sword', 50, 30)]), 'sword', 'bear', isAttachable);
check('at the top edge it goes below instead', top.zones.battlefield[0].py === 1);
const left = attachCard(game([card('bear', 'bear', 30, 10), card('sword', 'sword', 50, 30)]), 'sword', 'bear', isAttachable, { side: 'left' });
check('the Left setting puts it a cell to the left, and it still counts as attached', left.zones.battlefield[0].px === 29 && left.zones.battlefield[0].py === 10 && attachmentsOf(left.zones.battlefield, 'bear', isAttachable).length === 1);

const instant = game([card('swift', 'sword', 20, 19), { uid: 'bolt', n: 'Bolt', kind: 'bolt', t: 'Instant', px: 20, py: 20 }]);
check('nothing is attached to an instant, even when a card sits where it would be (2026-12-02)', attachmentsOf(instant.zones.battlefield, 'bolt', isAttachable).length === 0);

if (failed) { console.log(`${failed} attach checks FAILED.`); process.exit(1); }
console.log('All attach checks passed.');
