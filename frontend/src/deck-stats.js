// Draws the numbers below a deck (shared/deck-stats.mjs works them out): the mana curve, how much of each color the costs ask for, the cards by type, and the averages. Also the
// one-line strip of facts at the top of the deck. Bars are plain elements with their numbers written beside them, so nothing depends on seeing the bar. Everything is text, never markup.
import { COLOR_KEYS, OPENING_HAND } from '../../shared/deck-stats.mjs';
import { CATEGORY_ORDER, CATEGORY_TITLES } from '../../shared/deck-view.mjs';
import { COLOR_NAMES } from '../../shared/deck-colors.mjs';
import { manaNode } from './mana-pips.js';

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}
const decimal = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const percent = (share) => `${Math.round(share * 100)}%`;
const COLOR_WORDS = { ...COLOR_NAMES, C: 'colorless' };

function panel(title, note) {
  const box = make('section', 'stat-panel');
  const head = make('div', 'stat-head');
  head.append(make('h3', '', title));
  if (note) head.append(make('span', 'stat-note', note));
  box.append(head);
  return box;
}

function curvePanel(stats) {
  const box = panel('Mana curve', `${stats.spells} ${stats.spells === 1 ? 'spell' : 'spells'}`);
  const bars = make('div', 'curve');
  bars.setAttribute('role', 'list');
  for (const column of stats.curve) {
    const count = column.permanents + column.spells;
    const item = make('div', 'curve-column');
    item.setAttribute('role', 'listitem');
    item.setAttribute('aria-label', `Mana value ${column.value === stats.curve.length - 1 ? `${column.value} or more` : column.value}: ${count} ${count === 1 ? 'card' : 'cards'}, ${column.permanents} permanents and ${column.spells} instants or sorceries`);
    item.title = `${count} ${count === 1 ? 'card' : 'cards'}: ${column.permanents} permanents, ${column.spells} instants and sorceries`;
    item.append(make('span', 'curve-count', count > 0 ? String(count) : ''));
    const track = make('span', 'curve-track');
    const scale = stats.curveMax > 0 ? 100 / stats.curveMax : 0;
    const spells = make('span', 'curve-spells');
    spells.style.height = `${column.spells * scale}%`;
    const permanents = make('span', 'curve-permanents');
    permanents.style.height = `${column.permanents * scale}%`;
    track.append(spells, permanents);
    item.append(track, make('span', 'curve-label', column.value === stats.curve.length - 1 ? `${column.value}+` : String(column.value)));
    bars.append(item);
  }
  const legend = make('p', 'curve-legend');
  legend.append(make('span', 'key permanents', 'Permanents'), make('span', 'key spells', 'Instants and sorceries'));
  box.append(bars, legend);
  return box;
}

// Colors (Kevin, 2026-12-09, log entry 499: "percentage for both the deck and how much your lands produce"): for each color, its share of the costs' mana symbols over its
// share of the land sources (a land counts once for each color it can make; shared/deck-stats.mjs landColors), each as a bar, so a color the lands under-serve shows at a glance.
function colorPanel(stats) {
  const box = panel('Colors', 'Costs and lands');
  const legend = make('p', 'color-legend');
  legend.append(make('span', 'legend-costs', 'Costs'), make('span', 'legend-lands', 'Lands'));
  const rows = make('div', 'color-rows');
  const colors = [...COLOR_KEYS, 'C'].filter((key) => stats.pips[key] > 0 || stats.sources[key] > 0);
  if (colors.length === 0) rows.append(make('p', 'stat-empty', 'No colored mana in this deck.'));
  for (const key of colors) {
    const row = make('div', 'color-row');
    const amount = Math.round(stats.pips[key] * 10) / 10;
    const lands = stats.sources[key];
    const label = `${COLOR_WORDS[key]}: ${decimal(amount)} ${amount === 1 ? 'symbol' : 'symbols'}, ${percent(stats.shares[key])} of the costs; ${lands} ${lands === 1 ? 'land makes' : 'lands make'} it, ${percent(stats.sourceShares[key])} of the land sources`;
    row.setAttribute('aria-label', label);
    row.title = label;
    const icon = manaNode(`{${key}}`);
    icon.classList.add('color-icon');
    const bars = make('span', 'color-bars');
    for (const [kind, share] of [['costs', stats.shares[key]], ['lands', stats.sourceShares[key]]]) {
      const bar = make('span', `color-bar color-bar-${kind}`);
      const fill = make('span', `color-fill color-${key}`);
      fill.style.width = `${share * 100}%`;
      bar.append(fill);
      bars.append(bar);
    }
    const value = make('span', 'color-value');
    value.append(make('span', 'value-costs', percent(stats.shares[key])), make('span', 'value-lands', `${percent(stats.sourceShares[key])} · ${lands}`));
    row.append(icon, bars, value);
    rows.append(row);
  }
  const notes = ['Hybrid symbols are split between their colors; generic mana is not counted.', 'A land counts for each color it makes.'];
  if (stats.unreadLands > 0) notes.push(`${stats.unreadLands} ${stats.unreadLands === 1 ? 'land makes' : 'lands make'} no mana by itself (such as a fetch land).`);
  box.append(legend, rows, make('p', 'stat-footnote', notes.join(' ')));
  return box;
}

function typePanel(stats) {
  const box = panel('Card types', `${stats.total} cards`);
  const rows = make('div', 'type-rows');
  const most = Math.max(1, ...CATEGORY_ORDER.map((key) => stats.types[key]));
  for (const key of CATEGORY_ORDER) {
    if (stats.types[key] === 0) continue;
    const row = make('div', 'type-row');
    const bar = make('span', 'type-bar');
    const fill = make('span', 'type-fill');
    fill.style.width = `${(stats.types[key] / most) * 100}%`;
    bar.append(fill);
    row.append(make('span', 'type-name', CATEGORY_TITLES[key]), bar, make('span', 'type-count', String(stats.types[key])));
    rows.append(row);
  }
  const averages = make('p', 'stat-footnote');
  averages.textContent = `Average mana value ${decimal(Math.round(stats.averageWithoutLands * 100) / 100)} without lands, ${decimal(Math.round(stats.averageWithLands * 100) / 100)} with. Median ${decimal(stats.medianWithoutLands)} without lands, ${decimal(stats.medianWithLands)} with.`;
  box.append(rows, averages);
  return box;
}

// The opening hand's lands (log entry 484): the chance of each number of lands in the first 7 cards (OPENING_HAND), as columns like the curve's, and the chance of 2 to 4 above them.
// Modal cards with a land back count as lands; a small raised (?) beside the chance says how many and what it is without them.
const share = (odds, from, till) => odds.slice(from, till + 1).reduce((sum, p) => sum + p, 0);
function handPanel(stats) {
  const box = panel('Opening hand', `Lands in ${OPENING_HAND} cards`);
  const main = make('p', 'odds-main');
  main.append(make('span', '', `2 to 4 lands: ${percent(share(stats.landOdds, 2, 4))}`));
  if (stats.modalLands > 0) {
    const words = `Counts ${stats.modalLands} modal ${stats.modalLands === 1 ? 'card' : 'cards'} with a land back. Without ${stats.modalLands === 1 ? 'it' : 'them'}: ${percent(share(stats.landOddsPlain, 2, 4))}.`;
    const help = make('sup', 'odds-help', '?');
    help.tabIndex = 0;
    help.title = words;
    help.setAttribute('aria-label', words);
    main.append(help);
  }
  const bars = make('div', 'curve odds');
  bars.setAttribute('role', 'list');
  const most = Math.max(...stats.landOdds);
  stats.landOdds.forEach((chance, lands) => {
    const item = make('div', 'curve-column');
    item.setAttribute('role', 'listitem');
    item.setAttribute('aria-label', `${lands} ${lands === 1 ? 'land' : 'lands'}: ${percent(chance)}`);
    item.title = item.getAttribute('aria-label');
    item.append(make('span', 'curve-count', percent(chance)));
    const track = make('span', 'curve-track');
    const fill = make('span', 'curve-permanents');
    fill.style.height = `${most > 0 ? (chance / most) * 100 : 0}%`;
    track.append(fill);
    item.append(track, make('span', 'curve-label', String(lands)));
    bars.append(item);
  });
  box.append(main, bars);
  return box;
}

// The three panels, in container (the section below the deck). Empty for a deck with no cards.
export function renderDeckInfo(container, stats) {
  container.replaceChildren();
  container.hidden = stats.total === 0;
  if (stats.total === 0) return;
  container.append(make('h2', '', 'About this deck'), (() => { const grid = make('div', 'stat-grid'); grid.append(curvePanel(stats), colorPanel(stats), typePanel(stats), ...(stats.landOdds.length ? [handPanel(stats)] : [])); return grid; })());
}

// The strip of facts at the top of the deck: cards, lands, the average mana value, the colors the costs use.
export function renderDeckFacts(container, stats) {
  container.replaceChildren();
  container.hidden = stats.total === 0;
  if (stats.total === 0) return;
  const fact = (label, value) => { const item = make('span', 'fact'); item.append(make('span', 'fact-label', label), typeof value === 'string' ? make('strong', '', value) : value); return item; };
  container.append(
    fact('Cards', String(stats.total)),
    fact('Lands', String(stats.lands)),
    fact('Avg mana value', decimal(Math.round(stats.averageWithoutLands * 100) / 100)),
  );
  const used = COLOR_KEYS.filter((key) => stats.pips[key] > 0);
  const colors = used.length ? manaNode(used.map((key) => `{${key}}`).join('')) : make('strong', '', stats.pipTotal > 0 ? 'Colorless' : 'None');
  colors.classList.add('fact-colors');
  container.append(fact('Colors', colors));
}
