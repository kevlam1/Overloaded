// Tests for shared/lobby-deck.mjs: what the lobby sends for a saved deck, which deck it offers, and what a seat shows.
import { emptyLibrary, addDeck } from '../shared/deck-library.mjs';
import { deckFieldsOf, defaultDeckFor, deckChoiceLabel, isReady, hasConceded, isMarkedDead, seatDeckText, seatCommander, seatArtId, seatBracket, bracketLimitOf, overBracketLimit, BRACKET_LIMITS } from '../shared/lobby-deck.mjs';

let checks = 0;
const fail = (label, detail) => { console.log(`FAILED CHECK: ${label}: ${detail}`); process.exit(1); };
const same = (label, actual, expected) => {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(expected === undefined ? actual : actual)}`);
};

const deckOf = (name, commanders = []) => ({
  version: 1, name, text: '', savedAt: 1, skipped: 0, commander: commanders.map((_, n) => `id${n}`),
  cards: [...commanders.map((c, n) => ({ i: `id${n}`, n: c, qty: 1, section: 'commander' })), { i: 'x', n: 'Island', qty: 30, section: 'main' }],
});
let idCounter = 0;
const newId = () => `d${String(++idCounter).padStart(10, '0')}`;
const entry = (name, format, commanders, bracket) => {
  const r = addDeck(emptyLibrary(), deckOf(name, commanders), { format, bracket: bracket ?? null, newId });
  if (!r.ok) fail('building a test entry', r.error);
  return r.library.decks[0];
};

// a bracket the deck page guessed is sent as a guess
const guessed = (bracketGuess, bracket = 3) => { const r = addDeck(emptyLibrary(), deckOf('G', ['Krenko, Mob Boss']), { format: 'commander', bracket, bracketGuess, newId }); if (!r.ok) fail('building a guessed entry', r.error); return r.library.decks[0]; };
same('the deck picker says when a bracket is a guess', [deckChoiceLabel(guessed(true)), deckChoiceLabel(guessed(false))], ['G (Krenko, Mob Boss, bracket 3 (guess))', 'G (Krenko, Mob Boss, bracket 3)']);
same('a guessed bracket is sent with bracketGuess true', deckFieldsOf(guessed(true)), { commander: 'Krenko, Mob Boss', bracket: 3, bracketGuess: true, art: null });
same('...and a chosen one with false', deckFieldsOf(guessed(false)).bracketGuess, false);
same('a guess with no bracket is never sent as one', deckFieldsOf({ ...entry('H', 'commander', ['Krenko, Mob Boss']), bracketGuess: true }), { commander: 'Krenko, Mob Boss', bracket: null, bracketGuess: false, art: null });
same('a Standard deck never sends a guess', deckFieldsOf({ ...entry('S', 'standard', []), bracket: 3, bracketGuess: true }), { commander: '', bracket: null, bracketGuess: false, art: null });

// ---- deckFieldsOf ----
same('a Commander deck sends its commander and a bracket the player chose, not as a guess', deckFieldsOf(entry('A', 'commander', ['Krenko, Mob Boss'], 3)), { commander: 'Krenko, Mob Boss', bracket: 3, bracketGuess: false, art: null });
same('two commanders are joined with " & "', deckFieldsOf(entry('B', 'commander', ['Tymna the Weaver', 'Thrasios, Triton Hero'])).commander, 'Tymna the Weaver & Thrasios, Triton Hero');
same('a Commander deck with no bracket sends none', deckFieldsOf(entry('C', 'commander', ['Krenko, Mob Boss'])).bracket, null);
same('a Standard deck sends nothing about a commander or bracket', deckFieldsOf(entry('D', 'standard', [])), { commander: '', bracket: null, bracketGuess: false, art: null });
same('even a Standard deck that still lists a commander card sends none', deckFieldsOf(entry('E', 'standard', ['Krenko, Mob Boss'], 4)), { commander: '', bracket: null, bracketGuess: false, art: null });
same('a Commander deck with no commander card sends an empty commander', deckFieldsOf(entry('F', 'commander', [])).commander, '');
same('every bracket 1 to 5 is passed on', [1, 2, 3, 4, 5].map((n) => deckFieldsOf(entry(`G${n}`, 'commander', ['K'], n)).bracket), [1, 2, 3, 4, 5]);
{
  let threw = false;
  try { deckFieldsOf(entry('H', 'commander', ['A', 'B', 'C'])); } catch { threw = true; }
  checks++; if (!threw) fail('three commander cards', 'were accepted');
}

// ---- defaultDeckFor ----
{
  const lib = (...specs) => specs.reduce((library, [name, format]) => addDeck(library, deckOf(name), { format, newId }).library, emptyLibrary());
  const a = lib(['Std 1', 'standard'], ['Cmd 1', 'commander'], ['Std 2', 'standard']);
  same('the selected deck is offered when it is for the table\'s format', defaultDeckFor(a, 'standard').deck.name, 'Std 2');
  same('otherwise the first deck of the format', defaultDeckFor(a, 'commander').deck.name, 'Cmd 1');
  same('a format with no deck offers none', defaultDeckFor(lib(['Only', 'standard']), 'commander'), null);
  same('an empty library offers none', defaultDeckFor(emptyLibrary(), 'standard'), null);
  const selectedOther = { ...a, selected: a.decks[1].id };
  same('with a Commander deck selected, a Standard table offers the first Standard deck', defaultDeckFor(selectedOther, 'standard').deck.name, 'Std 1');
  same('an unknown format offers none', defaultDeckFor(a, 'modern'), null);
}

// ---- deckChoiceLabel ----
same('a Commander deck shows its commander and bracket', deckChoiceLabel(entry('My deck', 'commander', ['Krenko, Mob Boss'], 3)), 'My deck (Krenko, Mob Boss, bracket 3)');
same('a Commander deck with no bracket shows only the commander', deckChoiceLabel(entry('My deck', 'commander', ['Krenko, Mob Boss'])), 'My deck (Krenko, Mob Boss)');
same('a Standard deck shows only its name', deckChoiceLabel(entry('Burn', 'standard', [])), 'Burn');

// ---- isReady ----
same('ready for this match', isReady({ ready: 2 }, { match: 2 }), true);
same('a mark from an earlier match does not count', isReady({ ready: 1 }, { match: 2 }), false);
same('no mark is not ready', isReady({}, { match: 1 }), false);
same('a mark of true is not ready', isReady({ ready: true }, { match: 1 }), false);
same('a text mark is not ready', isReady({ ready: '1' }, { match: 1 }), false);
same('without the table\'s match number nobody is ready', [isReady({ ready: 1 }, {}), isReady({ ready: 1 }, null), isReady({ ready: undefined }, { match: undefined })], [false, false, false]);
same('no member is not ready', [isReady(null, { match: 1 }), isReady(undefined, { match: 1 })], [false, false]);

// ---- isMarkedDead (log entry 424) ----
same('marked dead this match', isMarkedDead({ dead: 2 }, { match: 2 }), true);
same('a mark from the last match is not dead now', isMarkedDead({ dead: 1 }, { match: 2 }), false);
same('no mark, no match: not dead', [isMarkedDead({}, { match: 2 }), isMarkedDead({ dead: 2 }, {})], [false, false]);

// ---- hasConceded ----
same('conceded this match', hasConceded({ conceded: 2 }, { match: 2 }), true);
same('a concession from an earlier match does not count', hasConceded({ conceded: 1 }, { match: 2 }), false);
same('no mark is not conceded', hasConceded({}, { match: 1 }), false);
same('a mark of true or text is not conceded', [hasConceded({ conceded: true }, { match: 1 }), hasConceded({ conceded: '1' }, { match: 1 })], [false, false]);
same('without the match number nobody has conceded (two undefined values must not match)', [hasConceded({ conceded: 1 }, {}), hasConceded({}, {}), hasConceded({ conceded: 1 }, null), hasConceded(null, { match: 1 })], [false, false, false, false]);

// ---- seatDeckText ----
same('a commander and a bracket', seatDeckText({ commander: 'Krenko, Mob Boss', bracket: 3 }), 'Krenko, Mob Boss, bracket 3');
same('a guessed bracket says so', seatDeckText({ commander: 'Krenko, Mob Boss', bracket: 3, bracketGuess: true }), 'Krenko, Mob Boss, bracket 3 (guess)');
same('a commander alone', seatDeckText({ commander: 'Krenko, Mob Boss' }), 'Krenko, Mob Boss');
same('a bracket alone', seatDeckText({ bracket: 2 }), 'bracket 2');
same('nothing told to the table is an empty text', seatDeckText({ name: 'Bob', seat: 2 }), '');
same('a guess flag without a bracket shows nothing', seatDeckText({ bracketGuess: true }), '');
same('a guess flag that is not true is ignored', seatDeckText({ bracket: 3, bracketGuess: 'yes' }), 'bracket 3');
same('values another browser could have written are not trusted', [
  seatDeckText({ commander: 5, bracket: 3 }), seatDeckText({ commander: ['x'] }), seatDeckText({ bracket: 9 }), seatDeckText({ bracket: '3' }),
  seatDeckText({ bracket: 2.5 }), seatDeckText({ bracket: 0 }), seatDeckText({ commander: null, bracket: null }), seatDeckText(null), seatDeckText(undefined),
], ['bracket 3', '', '', '', '', '', '', '', '']);
same('a commander that looks like markup is returned as is, for the page to show as text', seatDeckText({ commander: '<img src=x onerror=alert(1)>' }), '<img src=x onerror=alert(1)>');

// ---- the seat's commander and bracket apart, and the table's bracket limit (2026-11-20)
same('a seat gives its commander and its bracket apart (the bracket with whether it was guessed)', [seatCommander({ commander: 'Krenko, Mob Boss', bracket: 3, bracketGuess: true }), seatBracket({ bracket: 3, bracketGuess: true }), seatBracket({ bracket: 2 })], ['Krenko, Mob Boss', { number: 3, guess: true }, { number: 2, guess: false }]);
same('a seat with no deck, or a damaged one, has no commander and no bracket', [seatCommander({}), seatBracket({}), seatBracket({ bracket: 6 }), seatBracket({ bracket: '3' }), seatCommander({ commander: 5 })], ['', null, null, null, '']);
same('the limits are 1 to 5, and anything else is Any (null)', [BRACKET_LIMITS, bracketLimitOf({ bracketLimit: 3 }), bracketLimitOf({}), bracketLimitOf({ bracketLimit: 0 }), bracketLimitOf({ bracketLimit: 6 }), bracketLimitOf({ bracketLimit: '2' }), bracketLimitOf(null)], [[1, 2, 3, 4, 5], 3, null, null, null, null, null]);
const table = { format: 'commander', bracketLimit: 3 };
same('a deck above the limit is over it; at or below it is not', [overBracketLimit({ bracket: 4 }, table), overBracketLimit({ bracket: 5 }, table), overBracketLimit({ bracket: 3 }, table), overBracketLimit({ bracket: 1 }, table)], [true, true, false, false]);
same('with no limit (Any), with no bracket told, or on a Standard table, nobody is over', [overBracketLimit({ bracket: 5 }, { format: 'commander' }), overBracketLimit({}, table), overBracketLimit({ bracket: 5 }, { format: 'standard', bracketLimit: 2 }), overBracketLimit(null, table), overBracketLimit({ bracket: 5 }, null)], [false, false, false, false, false]);

// the commander's printing goes with the deck (Kevin, 2026-12-04: another player's Trostani showed the default art)
const trostani = (p) => ({ id: 'x', format: 'commander', deck: { cards: [{ i: 'id0', n: 'Trostani, Selesnya\'s Voice', qty: 1, section: 'commander', ...(p ? { p } : {}) }] } });
same('a commander with a printing sends that printing as its art', deckFieldsOf(trostani('2cc8a1e2-4b2a-4b1e-9c11-0123456789ab')).art, '2cc8a1e2-4b2a-4b1e-9c11-0123456789ab');
same('a commander with no printing sends no art', deckFieldsOf(trostani(null)).art, null);
same('a seat shows the art its player sent, and nothing that is not a printing id or has no commander', [seatArtId({ commander: 'Trostani', art: '2cc8a1e2-4b2a-4b1e-9c11-0123456789ab' }), seatArtId({ commander: 'Trostani', art: 'javascript:alert(1)' }), seatArtId({ art: '2cc8a1e2-4b2a-4b1e-9c11-0123456789ab' })], ['2cc8a1e2-4b2a-4b1e-9c11-0123456789ab', null, null]);

console.log(`All ${checks} lobby deck checks passed.`);
