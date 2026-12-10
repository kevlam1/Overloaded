// The kinds of counter a card can be given from its right-click menu: "Add counter" (Kevin, 2026-11-15). Plain data and plain functions with no browser code, so Node can test it (scripts/test-counter-catalog.mjs).
//
// Where the list comes from: the wiki page Kevin named (https://mtg.fandom.com/wiki/Counter_(marker)/Full_List) could not be read from here (HTTP 402), so the first names are the counters the cards themselves put on
// permanents, found in the rules text of every card in our own card data (shared/card-rules.mjs, the Oct 26 Oracle Cards file): every "<name> counter" phrase in 34,142 cards, counted by how many cards use it.
// COMMON is those with at least two cards, most common first, without the ones that are only for players (energy, poison, experience, rad, ticket, speed); the thirteen keyword counters of the Comprehensive Rules
// (rule 122.1b) come first. Then Kevin gave the wiki page as a PDF (2026-11-15) and RARE is every counter on it that was missing (read with pdftotext: 170 headings read cleanly and 31 more through the page's
// overlapping text, each checked against the rules text of our cards; the deprecated +X/+Y kinds and the player counters left out). Any other counter can be typed in ("Custom..."), so a card newer than this list is never stuck.
//
const RARE = ['aegis', 'awakening', 'bait', 'blessing', 'bloodline', 'bloodstain', 'book', 'brain', 'bribery', 'burden', 'carrion', 'component', 'contested', 'corruption', 'credit', 'croak', 'crystal', 'cube', 'currency', 'death', 'descent', 'despair', 'discovery', 'duty', 'ember', 'enlightened', 'eruption',
  'everything', 'eyeball', 'eyestalk', 'feeding', 'fellowship', 'fetch', 'filibuster', 'foreshadow', 'fury', 'gem', 'ghostform', 'glyph', 'hack', 'harmony', 'hatching', 'hoofprint', 'hope', 'hourglass', 'hunger', 'impostor', 'incarnation', 'incubation', 'influence', 'intel', 'intervention', 'invitation',
  'isolation', 'javelin', 'judgment', 'kick', 'knickknack', 'knowledge', 'loot', 'magnet', 'manabond', 'manifestation', 'mannequin', 'mask', 'matrix', 'midway', 'mine', 'mire', 'music', 'necrodermis', 'night', 'ore', 'pain', 'palliation', 'paralyzation', 'pause', 'petal', 'petrification', 'phylactery', 'phyresis',
  'plot', 'polyp', 'possession', 'pupa', 'rejection', 'reprieve', 'rev', 'revival', 'ribbon', 'ritual', 'rope', 'rust', 'scroll', 'shell', 'shred', 'silver', 'sleep', 'sleight', 'slumber', 'soot', 'spark', 'story', 'strife', 'supply', 'suspect', 'takeover', 'task', 'theft', 'tower', 'training', 'trap', 'treasure',
  'unity', 'unlock', 'valor', 'vitality', 'volatile', 'vow', 'voyage', 'wage', 'winch'];

// A counter is stored on a card as a key of its counters (card.ct, shared/zones.mjs): the fixed kinds keep their one-letter keys (p, m, l, c, t) and every other counter is its slug (flying, first-strike, lore).
export const FIXED = { p: '+1/+1', m: '-1/-1', l: 'Loyalty', c: 'Charge', t: 'Time' };
const RESERVED = new Set(Object.getOwnPropertyNames(Object.prototype)); // (constructor, toString and the like: a counter with one of these names would read as something that is already on every object)
const SLUG = /^[a-z0-9][a-z0-9'-]{1,23}$/; // (at least two characters, so a name can never be mistaken for a one-letter fixed kind)

// Keyword counters (rule 122.1b): the creature has the ability while it has the counter.
export const KEYWORD_COUNTERS = ['flying', 'first-strike', 'double-strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'shadow', 'trample', 'vigilance'];

// The rest, most common first.
const COMMON = ['stun', 'shield', 'lore', 'oil', 'age', 'level', 'quest', 'finality', 'fade', 'spore', 'storage', 'verse', 'depletion', 'ki', 'plan', 'soul', 'page', 'ice', 'divinity', 'bounty', 'flood', 'fuse', 'doom', 'growth', 'blood',
  'study', 'defense', 'hour', 'corpse', 'wish', 'tide', 'brick', 'coin', 'feather', 'dream', 'stash', 'infection', 'pressure', 'hit', 'omen', 'slime', 'acorn', 'plague', 'hatchling', 'luck', 'cage', 'net', 'hone', 'healing', 'blaze', 'void',
  'velocity', 'eon', 'memory', 'delay', 'wind', 'blight', 'point', 'collection', 'aim', 'egg', 'fire', 'fungus', 'gold', 'scream', 'devotion', 'fate', 'ingenuity', 'arrow', 'mining', 'muster', 'echo', 'flame', 'paw', 'pin', 'skeleton', 'skull', 'vortex'];

// The Mana project's icon for a counter, where it has one (frontend/public/icons/mana, shared/mana-icons.mjs).
export const COUNTER_ICONS = {
  l: 'counter-loyalty', c: 'counter-charge', t: 'counter-time', lore: 'counter-lore', stun: 'counter-stun', shield: 'counter-shield', verse: 'counter-verse', ki: 'counter-ki', flood: 'counter-flood', doom: 'counter-doom', brick: 'counter-brick',
  slime: 'counter-slime', fungus: 'counter-fungus', gold: 'counter-gold', scream: 'counter-scream', devotion: 'counter-devotion', arrow: 'counter-arrow', mining: 'counter-mining', muster: 'counter-muster', echo: 'counter-echo', flame: 'counter-flame',
  paw: 'counter-paw', pin: 'counter-pin', skeleton: 'counter-skeleton', skull: 'counter-skull', vortex: 'counter-vortex', acorn: 'acorn',
  flying: 'ability-flying', 'first-strike': 'ability-firststrike', 'double-strike': 'ability-doublestrike', deathtouch: 'ability-deathtouch', haste: 'ability-haste', hexproof: 'ability-hexproof', indestructible: 'ability-indestructible', lifelink: 'ability-lifelink',
  menace: 'ability-menace', reach: 'ability-reach', trample: 'ability-trample', vigilance: 'ability-vigilance',
  // (log entry 500: icons drawn for this site, frontend/public/icons/site, for counters the Mana icons have none for)
  shadow: 'ability-shadow', oil: 'counter-oil', age: 'counter-age', level: 'counter-level', quest: 'counter-quest', finality: 'counter-finality', spore: 'counter-spore',
  ice: 'counter-ice', blood: 'counter-blood', egg: 'counter-egg', page: 'counter-page', bounty: 'counter-bounty',
};

// Counters that change power and toughness by one side only (2026-12-04 feedback): [power, toughness] each. Stored as slugs, so the published rules already take them.
export const PT_COUNTERS = { p10: [1, 0], p01: [0, 1], m10: [-1, 0], m01: [0, -1] };
const WORDS = { 'first-strike': 'First strike', 'double-strike': 'Double strike', p10: '+1/+0', p01: '+0/+1', m10: '-1/-0', m01: '-0/-1' };
// How a counter is written: "First strike", "Lore", "Plus-one". A key that is not in the lists (a typed name) is written from its slug.
export function counterLabel(key) {
  if (Object.hasOwn(FIXED, key)) return FIXED[key];
  if (Object.hasOwn(WORDS, key)) return WORDS[key];
  if (typeof key !== 'string' || key.length === 0) return '';
  const words = key.replace(/-/g, ' ');
  return words[0].toUpperCase() + words.slice(1);
}

// Is this key a kind of counter a card may hold: one of the fixed kinds or a slug.
export const isCounterKey = (key) => Object.hasOwn(FIXED, key) || (typeof key === 'string' && SLUG.test(key) && !RESERVED.has(key));
export const counterIcon = (key) => (Object.hasOwn(COUNTER_ICONS, key) ? COUNTER_ICONS[key] : null);

// A typed counter name as a key, or null when it cannot be one: letters, digits, spaces, hyphens and apostrophes, two to twenty-four characters once the spaces are hyphens. "Third-degree burn" is "third-degree-burn".
export function slugOf(text) {
  if (typeof text !== 'string') return null;
  const slug = text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’]/g, "'").trim().replace(/\s+/g, '-');
  return SLUG.test(slug) && !RESERVED.has(slug) && !slug.endsWith('-') && !slug.includes('--') ? slug : null;
}

// The lines of the "Add counter" menu (Kevin, 2026-11-29: the most used at the top, then the rest A to Z, with a line between): Custom... first, then MOST_USED, then every other
// counter by its name. { id: 'counteradd:<key>', label, group: 'most' | 'rest' }.
// +1/+1 and -1/-1 have an icon in the menu only: on a card their chip keeps its words, which read faster (2026-11-29)
const MENU_ONLY_ICONS = { p: 'counter-plus', m: 'counter-minus', p10: 'counter-p10', p01: 'counter-p01', m10: 'counter-m10', m01: 'counter-m01' }; // (the last four drawn for the site: log entry 503)
// The icon of a counter in the menu and in the notes beside the larger picture (its chip's icon, or the menu-only one).
export const counterMenuIcon = (key) => counterIcon(key) ?? (Object.hasOwn(MENU_ONLY_ICONS, key) ? MENU_ONLY_ICONS[key] : null);
export const MOST_USED = ['p', 'm', 'l', 'p10', 'p01', 'm10', 'm01', 'shield', 'stun', 'c', 'lore', 'oil', 't', 'flying', 'first-strike', 'double-strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance']; // (haste, hexproof, menace and reach since 2026-12-03, Kevin)
// The headings of the groups in the menu (Custom... has none: it stays first, above them).
export const COUNTER_GROUPS = { most: 'Most used', rest: 'All counters' };
// The Add counter menu (Kevin, 2026-12-03): Custom..., the most used, and More... at the bottom, which opens a window of every counter (src/counter-picker.js).
export function counterMenuItems() {
  return [...allCounterItems().filter((item) => item.group !== 'rest'), { id: 'counteradd:more', label: 'More...', group: 'more' }];
}
// Every line: Custom... first, then MOST_USED, then every other counter by its name (the "More..." window).
export function allCounterItems() {
  const menuIcon = counterMenuIcon;
  const line = (key, group) => ({ id: `counteradd:${key}`, label: counterLabel(key), group, ...(menuIcon(key) ? { icon: menuIcon(key) } : {}) });
  const items = [{ id: 'counteradd:custom', label: 'Custom...', group: 'custom' }]; // (Custom... first: in a list this long the last line is far away)
  for (const key of MOST_USED) items.push(line(key, 'most'));
  const rest = [...KEYWORD_COUNTERS, 'l', 'c', 't', ...COMMON, ...RARE].filter((key, i, all) => !MOST_USED.includes(key) && all.indexOf(key) === i);
  for (const key of rest.sort((a, b) => counterLabel(a).localeCompare(counterLabel(b)))) items.push(line(key, 'rest'));
  return items;
}
export const COUNTER_CATALOG_SIZE = 2 + Object.keys(PT_COUNTERS).length + KEYWORD_COUNTERS.length + 3 + COMMON.length + RARE.length;
export const ALL_COUNTER_KEYS = [...KEYWORD_COUNTERS, ...Object.keys(FIXED), ...Object.keys(PT_COUNTERS), ...COMMON, ...RARE];
