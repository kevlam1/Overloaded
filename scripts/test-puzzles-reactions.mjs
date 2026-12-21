// Unit tests of the opponents in a puzzle (shared/puzzles/reactions.mjs): their scripted answers and their best blocks, one check per kind.
// Run: node scripts/test-puzzles-reactions.mjs (or npm run test:puzzles)
import { start, act } from '../shared/tutorial/runner.mjs';
import { CARDS } from '../shared/tutorial/lessons/index.mjs';
import { withReactions } from '../shared/puzzles/reactions.mjs';

let checks = 0;
const failures = [];
const ok = (label, pass, detail = '') => { checks++; if (!pass) failures.push(`${label}${detail ? ` (${detail})` : ''}`); };
const NEXT = { kind: 'next' };
const puzzle = (setup, extra = {}) => withReactions({ id: 'test', kind: 'drill', cards: CARDS, setup: { turn: 3, step: 'main1', ...setup }, goal: () => false, fail: () => false, ...extra });
const run = (game, actions) => actions.reduce((state, action) => act(state, action, game), start(game));
const where = (state, uid) => ['hand', 'battlefield', 'graveyard', 'exile'].flatMap((zone) => ['you', 'opp', 'opp2', 'opp3'].filter((who) => state[who]?.[zone]?.some((card) => card.uid === uid)).map((who) => `${who}.${zone}`))[0] ?? (state.stack.some((item) => item.card.uid === uid) ? 'stack' : null);
const blocksOf = (state) => JSON.stringify(Object.entries(state.combat?.blocks ?? {}).sort());

// ---- scripted answers ----
const counterCreature = { who: 'opp', when: { kind: 'cast', type: 'Creature' }, do: [{ kind: 'tap', ref: 'island-1' }, { kind: 'tap', ref: 'island-2' }, { kind: 'cast', ref: 'counter', target: '$spell' }] };
const blue = (extra = {}) => ({ battlefield: [{ ref: 'island-1', name: 'Island' }, { ref: 'island-2', name: 'Island' }], hand: [{ ref: 'counter', name: 'Counterspell' }], ...extra });
const twoBears = { battlefield: ['f1', 'f2', 'f3', 'f4'].map((ref) => ({ ref, name: 'Forest' })), hand: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'bears-2', name: 'Grizzly Bears' }, { ref: 'growth', name: 'Giant Growth' }] };
{
  const game = puzzle({ you: twoBears, opp: blue() }, { reactions: [counterCreature] });
  const cast = run(game, [{ kind: 'tap', ref: 'f1' }, { kind: 'tap', ref: 'f2' }, { kind: 'cast', ref: 'bears' }]);
  ok('casting a creature: they answer at once, Counterspell on top of it, paid with their Islands', cast.stack[0]?.card.uid === 'counter' && cast.stack[1]?.card.uid === 'bears' && cast.opp.battlefield.every((card) => card.tapped), JSON.stringify(cast.stack.map((item) => item.card.uid)));
  const resolved = run(game, [{ kind: 'tap', ref: 'f1' }, { kind: 'tap', ref: 'f2' }, { kind: 'cast', ref: 'bears' }, { kind: 'pass' }]);
  ok('...and when it resolves, your creature is countered', where(resolved, 'bears') === 'you.graveyard' && resolved.stack.length === 0, where(resolved, 'bears'));
  const second = run(game, [{ kind: 'tap', ref: 'f1' }, { kind: 'tap', ref: 'f2' }, { kind: 'cast', ref: 'bears' }, { kind: 'pass' }, { kind: 'tap', ref: 'f3' }, { kind: 'tap', ref: 'f4' }, { kind: 'cast', ref: 'bears-2' }]);
  ok('an answer fires once: the second creature is not answered', second.stack.length === 1 && second.stack[0].card.uid === 'bears-2');
  const instant = run(puzzle({ you: { ...twoBears, battlefield: [...twoBears.battlefield, { ref: 'elves', name: 'Llanowar Elves' }] }, opp: blue() }, { reactions: [counterCreature] }), [{ kind: 'tap', ref: 'f1' }, { kind: 'cast', ref: 'growth', target: 'elves' }]);
  ok('a spell of another type is not answered', instant.stack.length === 1 && instant.stack[0].card.uid === 'growth');
  const tapped = run(puzzle({ you: twoBears, opp: blue({ battlefield: [{ ref: 'island-1', name: 'Island', tapped: true }, { ref: 'island-2', name: 'Island' }] }) }, { reactions: [counterCreature] }), [{ kind: 'tap', ref: 'f1' }, { kind: 'tap', ref: 'f2' }, { kind: 'cast', ref: 'bears' }]);
  ok('an answer they can\'t pay for is skipped, and your spell stands', tapped.stack.length === 1 && tapped.stack[0].card.uid === 'bears' && where(tapped, 'counter') === 'opp.hand');
}
{
  // they Shock your Goblin once two creatures attack; and Shock your Bears when combat begins
  const you = { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'goblin', name: 'Raging Goblin' }] };
  const red = { battlefield: [{ ref: 'm1', name: 'Mountain' }], hand: [{ ref: 'shock', name: 'Shock' }] };
  const onAttack = puzzle({ you, opp: red }, { blocks: 'none', reactions: [{ when: { kind: 'attacks', min: 2 }, do: [{ kind: 'tap', ref: 'm1' }, { kind: 'cast', ref: 'shock', target: 'goblin' }] }] });
  const one = run(onAttack, [NEXT, NEXT, { kind: 'attack', ref: 'bears' }, NEXT]);
  ok('"when at least 2 attack": one attacker is not enough', one.stack.length === 0 && one.step === 'blockers');
  const two = run(onAttack, [NEXT, NEXT, { kind: 'attack', ref: 'bears' }, { kind: 'attack', ref: 'goblin' }, NEXT]);
  ok('...two are: their Shock goes on the stack at your Goblin as blockers come', two.stack[0]?.card.uid === 'shock' && two.stack[0].target === 'goblin' && two.step === 'blockers');
  const onStep = run(puzzle({ you, opp: red }, { blocks: 'none', reactions: [{ when: { kind: 'step', step: 'begin-combat' }, do: [{ kind: 'tap', ref: 'm1' }, { kind: 'cast', ref: 'shock', target: 'bears' }] }] }), [NEXT]);
  ok('"when a step begins": their Shock at your Bears as combat begins', onStep.step === 'begin-combat' && onStep.stack[0]?.target === 'bears');
}

// ---- blocks ----
const attackers = { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }, { ref: 'giant', name: 'Hill Giant' }] };
const attackBoth = [NEXT, NEXT, { kind: 'attack', ref: 'bears' }, { kind: 'attack', ref: 'giant' }, NEXT];
{
  const atThree = run(puzzle({ you: attackers, opp: { life: 3, battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] } }), attackBoth);
  ok('at 3 life, against Bears and a Giant, their Elves chump the Giant (they live at 1)', blocksOf(atThree) === JSON.stringify([['elves', 'giant']]), blocksOf(atThree));
  const finished = run(puzzle({ you: attackers, opp: { life: 3, battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] } }), [...attackBoth, NEXT]);
  ok('...and after damage they are at 1', finished.opp.life === 1, String(finished.opp.life));
  const keep = run(puzzle({ you: { battlefield: [{ ref: 'bears', name: 'Grizzly Bears' }] }, opp: { battlefield: [{ ref: 'their-giant', name: 'Hill Giant' }, { ref: 'elves', name: 'Llanowar Elves' }] } }), [NEXT, NEXT, { kind: 'attack', ref: 'bears' }, NEXT]);
  ok('when blocking with either saves the same life, the one that lives and kills yours blocks (their Giant, not the Elves)', blocksOf(keep) === JSON.stringify([['their-giant', 'bears']]), blocksOf(keep));
  const none = run(puzzle({ you: attackers, opp: { life: 3, battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] } }, { blocks: 'none' }), attackBoth);
  ok('blocks: none, and they never block', blocksOf(none) === '[]');
  const tappedBlocker = run(puzzle({ you: attackers, opp: { life: 3, battlefield: [{ ref: 'elves', name: 'Llanowar Elves', tapped: true }] } }), attackBoth);
  ok('a tapped creature does not block', blocksOf(tappedBlocker) === '[]');
}
{
  // a pod: each defending player blocks the creatures attacking them
  const pod = puzzle({
    you: attackers,
    opp: { life: 2, battlefield: [{ ref: 'elves', name: 'Llanowar Elves' }] },
    opp2: { life: 3, battlefield: [{ ref: 'elves-2', name: 'Llanowar Elves' }] },
    opp3: { life: 20 },
  });
  const both = run(pod, [NEXT, NEXT, { kind: 'attack', ref: 'bears', target: 'opp' }, { kind: 'attack', ref: 'giant', target: 'opp2' }, NEXT]);
  ok('at a table of four, each defending player blocks the creature attacking them', blocksOf(both) === JSON.stringify([['elves', 'bears'], ['elves-2', 'giant']]), blocksOf(both));
}
{
  // an answer made as you attack resolves before anyone blocks (500.2, 509.1): they Shock your Bears, then block what is left
  const game = puzzle({ you: attackers, opp: { life: 3, battlefield: [{ ref: 'm1', name: 'Mountain' }, { ref: 'elves', name: 'Llanowar Elves' }], hand: [{ ref: 'shock', name: 'Shock' }] } },
    { reactions: [{ when: { kind: 'attacks' }, do: [{ kind: 'tap', ref: 'm1' }, { kind: 'cast', ref: 'shock', target: 'bears' }] }] });
  const answered = run(game, attackBoth);
  ok('their Shock at your attacker is on the stack: no blocks yet', answered.stack[0]?.card.uid === 'shock' && blocksOf(answered) === '[]', blocksOf(answered));
  const after = run(game, [...attackBoth, { kind: 'pass' }]);
  ok('...it resolves (your Bears die), then their Elves block the Giant', where(after, 'bears') === 'you.graveyard' && blocksOf(after) === JSON.stringify([['elves', 'giant']]), `${where(after, 'bears')} ${blocksOf(after)}`);
}

{
  // with first strike in the fight, a block that needs a damage split is scored over the whole combat, not after first-strike damage only
  // (playOut sets the usual split again before each damage step). Blocking the double striker with both loses 8; blocking the other two loses 2.
  const fight = puzzle({
    you: { battlefield: [{ ref: 'ace', name: 'Fencing Ace' }, { ref: 'baloth', name: 'Vigilant Baloth' }, { ref: 'giant', name: 'Hill Giant' }] },
    opp: { life: 15, battlefield: [{ ref: 'wall', name: 'Wall of Stone' }, { ref: 'myr', name: 'Darksteel Myr' }] },
  });
  const blocked = run(fight, [NEXT, NEXT, { kind: 'attack', ref: 'ace' }, { kind: 'attack', ref: 'baloth' }, { kind: 'attack', ref: 'giant' }, NEXT]);
  const good = [JSON.stringify([['myr', 'baloth'], ['wall', 'giant']]), JSON.stringify([['myr', 'giant'], ['wall', 'baloth']])];
  ok('against a double striker, a 5/5 and a 3/3, their Wall and Myr block the 5/5 and the 3/3 (they end at 13), not both the double striker', good.includes(blocksOf(blocked)), blocksOf(blocked));
}
if (failures.length) { for (const line of failures) console.log(`FAILED CHECK: ${line}`); console.log(`FAILED: ${failures.length} of ${checks} puzzle reaction checks.`); process.exit(1); }
console.log(`All ${checks} puzzle reaction checks passed.`);
