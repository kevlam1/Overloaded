// Tests for shared/priority.mjs: reading an answer, the round for the top card, who is asked, the words, and the safe next id. Run: node scripts/test-priority.mjs
import { readAnswer, priorityRound, asksMe, roundWords, nextAboveAnswers } from '../shared/priority.mjs';
import { emptyStack, addCard, addText, resolveTop } from '../shared/stack.mjs';

let checks = 0;
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.log(`FAILED CHECK: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); process.exit(1); }
};

// reading an answer
same('a pass', readAnswer({ s: 's3', r: 'p' }), { s: 's3', r: 'p' });
same('a hold', readAnswer({ s: 's3', r: 'h' }), { s: 's3', r: 'h' });
same('another answer is not one', readAnswer({ s: 's3', r: 'x' }), null);
same('an id that is not a stack item', readAnswer({ s: 'c3', r: 'p' }), null);
same('nothing', readAnswer(undefined), null);

// the round: Bob put Lightning Bolt on the stack (stored with its owner, as every page reads it back)
const bolt = { uid: 'c4', n: 'Lightning Bolt' };
const owned = (stack, owner) => ({ ...stack, items: stack.items.map((item) => ({ ...item, owner: item.owner ?? owner })) });
let stack = owned(addCard(emptyStack(), bolt), 'bob');
const players = ['alice', 'bob', 'carol'];
let round = priorityRound(stack, players, {});
same('the top card and its caster', [round.item.id, round.item.card.n, round.caster], ['s1', 'Lightning Bolt', 'bob']);
same('everyone else is asked, in turn order', round.rows.map((row) => `${row.uid}:${row.state}`), ['alice:waiting', 'carol:waiting']);
same('...so Alice’s page asks her', asksMe(round, 'alice'), true);
same('...and Bob’s page does not ask him', asksMe(round, 'bob'), false);
same('...nor a player who is out of the game', asksMe(priorityRound(stack, ['alice', 'bob'], {}), 'carol'), false);
same('the words', roundWords(round, { alice: 'Alice', carol: 'Carol' }, 'bob'), 'Waiting for Alice, waiting for Carol.');
round = priorityRound(stack, players, { alice: { pr: { s: 's1', r: 'p' } }, carol: { pr: { s: 's1', r: 'h' } } });
same('Alice passed and Carol is responding', round.rows.map((row) => row.state), ['passed', 'holding']);
same('...not everyone passed yet', round.allPassed, false);
same('...the words, mine as You', roundWords(round, { alice: 'Alice', carol: 'Carol' }, 'alice'), 'You passed, Carol is responding.');
same('...and as Carol sees it', roundWords(round, { alice: 'Alice', carol: 'Carol' }, 'carol'), 'Alice passed, you are responding.');
same('...and when it waits for me', roundWords(priorityRound(stack, players, {}), { carol: 'Carol' }, 'alice'), 'Waiting for you, waiting for Carol.');
round = priorityRound(stack, players, { alice: { pr: { s: 's1', r: 'p' } }, carol: { pr: { s: 's1', r: 'p' } } });
same('both passed: everyone passed', [round.allPassed, roundWords(round, {}, 'bob')], [true, 'Everyone passed.']);
same('...and nobody is asked any more', asksMe(round, 'alice') || asksMe(round, 'carol'), false);

// a new top card is a new round
stack = owned(addCard(stack, { uid: 'c9', n: 'Counterspell' }), 'carol');
round = priorityRound(stack, players, { alice: { pr: { s: 's1', r: 'p' } }, carol: { pr: { s: 's1', r: 'h' } } });
same('Carol responds with Counterspell: a new round, Bob is asked now, Alice again', [round.caster, round.rows.map((row) => `${row.uid}:${row.state}`)], ['carol', ['alice:waiting', 'bob:waiting']]);
same('a note on top does not start a round: the top CARD does', priorityRound(owned(addText(stack, 0, 'in response').stack, 'alice'), players, {}).item.card.n, 'Counterspell');
const resolved = resolveTop(stack).stack;
same('once Counterspell resolves, the round is Lightning Bolt’s again, with the answers it had', priorityRound(resolved, players, { alice: { pr: { s: 's1', r: 'p' } } }).rows.map((row) => row.state), ['passed', 'waiting']);
same('an empty stack: no round', priorityRound(emptyStack(), players, {}), null);
same('...and nobody is asked', asksMe(null, 'alice'), false);
same('a card just put there by my page has no owner yet: it is mine, so I am not asked', asksMe(priorityRound(addCard(emptyStack(), bolt), players, {}, 'alice'), 'alice'), false);
same('with one player left there is nobody to pass', priorityRound(stack, ['carol'], {}).allPassed, false);

// the next id is above every stored answer, so an old pass never counts for a new card
same('no answers: from 1', nextAboveAnswers({}), 1);
same('above the highest answer', nextAboveAnswers({ alice: { pr: { s: 's7', r: 'p' } }, bob: { pr: { s: 's12', r: 'h' } }, carol: {} }), 13);
same('a damaged answer is left out', nextAboveAnswers({ alice: { pr: { s: 's99', r: 'z' } } }), 1);
const reused = owned(addCard({ ...emptyStack(), next: nextAboveAnswers({ alice: { pr: { s: 's1', r: 'p' } } }) }, bolt), 'bob');
same('the stack emptied and a new card came: with the safe next id, Alice’s old pass for s1 does not count', priorityRound(reused, players, { alice: { pr: { s: 's1', r: 'p' } } }).rows[0].state, 'waiting');

console.log(`All ${checks} priority checks passed.`);
