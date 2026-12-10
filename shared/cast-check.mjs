// "Can I cast this?" (Dec 9 pick; Kevin, 2026-12-09, log entry 508: "sure" to a basic version that counts what the table shows and reads only the plain "spells cost {N}
// more/less to cast" lines). Plain JavaScript with no browser or network code, so Node tests can load it (scripts/test-cast-check.mjs).
// What it knows: my untapped mana sources (lands, rocks, ready mana creatures: shared/land-mana.mjs manaSourceOf), my mana box, the card's mana cost and colors, the commander
// tax, and cost lines on any battlefield in the plain form below. What it can't know: conditions ("the first spell each turn", "as long as"), counts ("for each artifact"),
// locks (Rule of Law, Drannith Magistrate), what a land makes under Blood Moon, alternative costs (convoke, delve, Force of Will), timing, and X (counted as 0).

const COLORS = ['W', 'U', 'B', 'R', 'G'];
const COLOR_WORDS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

// A mana cost ("{2}{G}{G}", "{X}{R}", "{G/W}", "{2/U}", "{B/P}") as { generic, need: { W, U, B, R, G, C }, hybrid: [[option, option]], colors } or null when it has
// a symbol this does not know. A hybrid's options are letters or a number ("2" for {2/U}). Phyrexian mana is taken as paid with life; X is 0; snow {S} counts as generic.
export function parseCost(text) {
  const cost = { generic: 0, need: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, hybrid: [], colors: new Set() };
  const symbols = String(text ?? '').match(/\{[^}]*\}/g) ?? [];
  if (symbols.join('') !== String(text ?? '').replace(/\s+/g, '')) return null;
  for (const raw of symbols) {
    const symbol = raw.slice(1, -1);
    if (/^\d{1,2}$/.test(symbol)) cost.generic += Number(symbol);
    else if (symbol === 'X' || symbol === 'Y' || symbol === 'Z') continue;
    else if (symbol === 'S') cost.generic += 1;
    else if (/^[WUBRGC]$/.test(symbol)) { cost.need[symbol] += 1; if (symbol !== 'C') cost.colors.add(symbol); }
    else if (/^[WUBRG]\/P$/.test(symbol)) cost.colors.add(symbol[0]);
    else if (/^[WUBRG]\/[WUBRG]\/P$/.test(symbol)) { cost.colors.add(symbol[0]); cost.colors.add(symbol[2]); }
    else if (/^[WUBRG]\/[WUBRG]$/.test(symbol)) { cost.hybrid.push([symbol[0], symbol[2]]); cost.colors.add(symbol[0]); cost.colors.add(symbol[2]); }
    else if (/^2\/[WUBRG]$/.test(symbol)) { cost.hybrid.push(['2', symbol[2]]); cost.colors.add(symbol[2]); }
    else if (/^C\/[WUBRG]$/.test(symbol)) { cost.hybrid.push(['C', symbol[2]]); cost.colors.add(symbol[2]); }
    else return null;
  }
  return cost;
}

// One plain cost line: "[kinds] spells [you cast | your opponents cast] cost {N} more|less to cast." Returns { who: 'you'|'opponents'|'all', amount (+ more, - less),
// groups } or null. groups: the kinds, joined by "and"/"or" ("Instant and sorcery spells": either), each a list of words that must all fit the card ("White creature").
// A kind this can't read ("Face-down", "with flying", a condition after the line) makes the whole line null.
const LINE = /^(.*?)\s*spells(?: you cast| your opponents cast)? cost \{(\d{1,2})\} (more|less) to cast\.?$/i;
const KIND_WORD = /^(?:non)?[a-z][a-z'-]*$/i;
export function readCostLine(sentence) {
  const text = String(sentence ?? '').trim();
  const found = LINE.exec(text);
  if (!found) return null;
  const who = / you cast /i.test(text) ? 'you' : / your opponents cast /i.test(text) ? 'opponents' : 'all';
  const amount = Number(found[2]) * (found[3].toLowerCase() === 'more' ? 1 : -1);
  const kinds = found[1].trim();
  if (!kinds) return { who, amount, groups: [[]] };
  const groups = kinds.split(/,\s*(?:and\s+|or\s+)?|\s+and\s+|\s+or\s+/).map((group) => group.trim().split(/\s+/).filter((word) => word && word.toLowerCase() !== 'spells')); // ("Elemental spells and Warrior spells")
  if (groups.some((words) => !words.length || words.some((word) => !KIND_WORD.test(word) || /^(?:the|first|second|each|this|that|a|an|with|without|face-down)$/i.test(word)))) return null;
  return { who, amount, groups };
}

// Every plain cost line in a card's rules text (one per sentence that reads).
export function costLinesOf(text) {
  const out = [];
  for (const line of String(text ?? '').replace(/\([^()]*\)/g, '').split('\n')) {
    for (const sentence of line.split(/(?<=\.)\s+/)) {
      const read = readCostLine(sentence);
      if (read) out.push(read);
    }
  }
  return out;
}

// Does a word of a cost line fit a card? type: its type line; colors: a Set of its color letters.
function wordFits(word, type, colors) {
  const lower = word.toLowerCase();
  if (COLOR_WORDS[lower]) return colors.has(COLOR_WORDS[lower]);
  if (lower === 'colorless') return colors.size === 0;
  if (lower === 'multicolored') return colors.size > 1;
  if (lower === 'monocolored') return colors.size === 1;
  const types = type.toLowerCase().split(/[\s—-]+/).filter(Boolean);
  const has = (name) => types.includes(name) || (name.endsWith('s') && types.includes(name.slice(0, -1)));
  if (lower.startsWith('non') && lower.length > 3) return !has(lower.slice(3).replace(/^-/, ''));
  return has(lower);
}
export function lineFits(line, type, colors) {
  return line.groups.some((words) => words.every((word) => wordFits(word, String(type ?? ''), colors)));
}

// The generic mana a cost line adds (or takes away, as a negative number) for a card I cast. lines: [{ line, mine }] (mine: the line is on my own permanent).
export function costChange(lines, type, colors) {
  let change = 0;
  for (const { line, mine } of lines ?? []) {
    if (line.who === 'you' && !mine) continue;
    if (line.who === 'opponents' && mine) continue;
    if (lineFits(line, type, colors)) change += line.amount;
  }
  return change;
}

// Can a cost be paid? cost: parseCost's answer; extra: generic to add (a tax, a cost line; a reduction is negative and only lowers generic mana); sources: one list of
// choices for each untapped source ("G", "GU", "CC"; the source makes one of them); pool: the mana box { W, U, B, R, G, C }.
export function canPay(cost, { extra = 0, sources = [], pool = {} } = {}) {
  if (!cost) return false;
  const options = cost.hybrid.reduce((all, pair) => all.flatMap((chosen) => pair.map((option) => [...chosen, option])), [[]]);
  return options.some((picked) => {
    const need = { ...cost.need };
    let generic = cost.generic;
    for (const option of picked) { if (/^\d$/.test(option)) generic += Number(option); else need[option] += 1; }
    generic = Math.max(0, generic + extra);
    return payable(need, generic, sources, pool);
  });
}

function payable(want, genericWanted, sources, pool) {
  const need = { ...want };
  let generic = genericWanted;
  let spare = 0;
  for (const letter of [...COLORS, 'C']) {
    const have = Number.isInteger(pool?.[letter]) && pool[letter] > 0 ? pool[letter] : 0;
    const used = Math.min(have, need[letter]);
    need[letter] -= used;
    spare += have - used;
  }
  generic = Math.max(0, generic - spare);
  const list = sources.map((choices) => (choices ?? []).filter((choice) => /^[WUBRGC]{1,6}$/.test(choice))).filter((choices) => choices.length);
  const most = list.map((choices) => Math.max(...choices.map((choice) => choice.length)));
  const after = most.map((_, at) => most.slice(at).reduce((sum, n) => sum + n, 0));
  const seen = new Set();
  const order = [...COLORS, 'C'];
  const search = (at, left, gen) => {
    const still = order.reduce((sum, letter) => sum + left[letter], 0) + gen;
    if (still === 0) return true;
    if (at >= list.length || after[at] < still) return false;
    const key = `${at}|${order.map((letter) => left[letter]).join(',')}|${gen}`;
    if (seen.has(key)) return false;
    seen.add(key);
    for (const choice of list[at]) {
      const next = { ...left };
      let nextGen = gen;
      for (const letter of choice) { if (next[letter] > 0) next[letter] -= 1; else if (nextGen > 0) nextGen -= 1; }
      if (search(at + 1, next, nextGen)) return true;
    }
    return search(at + 1, left, gen);
  };
  return search(0, need, generic);
}

// The colors of a card from its mana cost (devoid and color indicators are not known).
export const costColors = (text) => parseCost(text)?.colors ?? new Set();
