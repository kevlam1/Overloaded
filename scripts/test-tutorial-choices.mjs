// What the tutorial's card menus offer and what its engine lets a player do, against the rules (Kevin, 2026-12-11: "im able to tap my mountain for mana.. and can still
// sacrifice it? what?"). Every menu item must be a move of the real game: no free Sacrifice (701.21a), no bare Tap of a card that makes no mana, no free Untap, no Equip
// onto the creature the Equipment is already on (701.3b). A player draws once, in their own draw step (504.1), never at will.
// node scripts/test-tutorial-choices.mjs
import { LESSONS, CARDS } from '../shared/tutorial/lessons/index.mjs';
import { start, act, allowed, locate } from '../shared/tutorial/runner.mjs';
import { choicesFor } from '../shared/tutorial/choices.mjs';

let checks = 0;
const failures = [];
const check = (label, pass, detail = '') => { checks++; if (!pass) { failures.push(label); console.log(`FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); } };

// every moment of every lesson's solution, with every card of yours that a menu could be opened on
const offered = [];
for (const lesson of LESSONS) {
  let state = start(lesson);
  const look = (moment) => { for (const zone of ['hand', 'battlefield', 'command']) for (const card of state.you[zone]) for (const choice of choicesFor(state, card.uid, lesson.tools)) offered.push({ lesson: lesson.id, tools: lesson.tools ?? [], moment, card: card.n, uid: card.uid, choice, state }); };
  look(0);
  (lesson.solution ?? []).forEach((action, index) => { state = act(state, action, lesson); look(index + 1); });
}
const bad = (test) => offered.filter(test).map((each) => `${each.lesson} ${each.moment} ${each.card}: ${each.choice.label}`);
check('menus were looked at', offered.length > 100, String(offered.length));
check('no card offers Sacrifice', bad((each) => each.choice.action.kind === 'sacrifice').length === 0, bad((each) => each.choice.action.kind === 'sacrifice').slice(0, 3).join('; '));
check('no card offers a bare Tap', bad((each) => each.choice.label === 'Tap').length === 0, bad((each) => each.choice.label === 'Tap').slice(0, 3).join('; '));
check('only a card that makes mana offers a tap', bad((each) => each.choice.action.kind === 'tap' && !Array.isArray(locate(each.state, each.uid)?.card.mn) && !locate(each.state, each.uid)?.card.sacMana).length === 0); // (sacMana: a Treasure, one mana of any color, 2026-12-16)
check('no card offers Untap', bad((each) => each.choice.action.kind === 'untap').length === 0, bad((each) => each.choice.action.kind === 'untap').slice(0, 3).join('; '));
check('Equip never offers the creature it is on', bad((each) => each.choice.action.kind === 'equip' && locate(each.state, each.uid)?.card.att === each.choice.action.on).length === 0);
// the table's own tools (Move to, +1/+1 counter, Exact copy; 2026-12-17) only in a lesson whose tools list names them, and there they are
const TOOL_LINE = (each) => Boolean(each.choice.under) || ['counter', 'copy'].includes(each.choice.action.kind);
check('a lesson without tools offers none of the table\'s tools', bad((each) => TOOL_LINE(each) && !each.tools.length).length === 0, bad((each) => TOOL_LINE(each) && !each.tools.length).slice(0, 3).join('; '));
for (const [tool, test] of [['move', (each) => each.choice.under === 'Move to'], ['counters', (each) => each.choice.action.kind === 'counter'], ['tokens', (each) => each.choice.action.kind === 'copy']]) check(`a lesson with ${tool} offers it`, offered.some((each) => each.tools.includes(tool) && test(each)));

// drawing (504.1): small drills of their own, so a lesson's steps don't decide
const drill = (setup) => ({ id: 'test-draw', kind: 'drill', title: 'Draw', setup, cards: { Forest: CARDS.Forest }, goal: () => false });
const library = ['Forest', 'Forest', 'Forest'];
const mainPhase = drill({ turn: 3, step: 'main1', you: { library }, opp: { library } });
check('a draw in your main phase is refused', allowed(start(mainPhase), { kind: 'draw' }, mainPhase).ok === false);
const drawStep = drill({ turn: 3, step: 'draw', you: { library }, opp: { library } });
check('a draw in your draw step is allowed once', allowed(start(drawStep), { kind: 'draw' }, drawStep).ok === true);
const drawn = act(start(drawStep), { kind: 'draw' }, drawStep);
check('a second draw in the same draw step is refused', allowed(drawn, { kind: 'draw' }, drawStep).ok === false);
const upkeep = drill({ turn: 3, step: 'upkeep', you: { library }, opp: { library } });
const entered = act(start(upkeep), { kind: 'next' }, upkeep);
check('Next into the draw step draws one card', entered.step === 'draw' && entered.you.hand.length === 1, `${entered.step} ${entered.you.hand.length}`);
check('after that, a draw by hand is refused', allowed(entered, { kind: 'draw' }, upkeep).ok === false);

if (failures.length) { console.log(`${failures.length} of ${checks} tutorial choice checks FAILED.`); process.exit(1); }
console.log(`All ${checks} tutorial choice checks passed (${offered.length} menu items looked at).`);
