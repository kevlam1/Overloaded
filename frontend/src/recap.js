// Game over and the end-of-game recap (Kevin, 2026-12-08), drawn: the banner when at most one player is left (the table page), and the recap window (the table page,
// and the lobby after End match). The numbers come from shared/match-recap.mjs. Names come from other people's browsers, so every one is put in as text.
// No effects module here (the lobby loads this file and has no use for anime.js): the table page plays the banner's burst itself (src/vfx.js winBurst).
// The life chart is one small line per player row, all on one scale (small multiples): players pick their own colors and several pairs of them can't be told apart
// as chart lines (checked with the dataviz palette check, 2026-12-08), so the row's name says whose line it is and the color only repeats it.
import { dragByTitle } from './drag-title.js';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attributes = {}) => { const element = document.createElementNS(SVG, tag); for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value)); return element; };
const MINUS = String.fromCharCode(0x2212);
const number = (value) => (value < 0 ? `${MINUS}${-value}` : String(value));
const NO_COLOR = '#9b9a96'; // (a player with no color kept: the muted ink)

// ---- the banner ----
let banner = null;
// Shows (or updates) the banner: { title, line, color, host, onRecap, onEnd, onHide }. Returns the banner when it was just made (the page may play its burst), else null.
export function showGameOver({ title, line, color = null, host = false, onRecap = () => {}, onEnd = () => {}, onHide = () => {} }) {
  const fresh = !banner?.isConnected;
  const key = JSON.stringify([title, line, color, host]);
  if (!fresh && banner.dataset.key === key) return null; // (the table redraws on every change: the same banner is left alone, so a focused button keeps its focus)
  if (fresh) {
    banner = make('div', 'game-over');
    banner.setAttribute('role', 'status');
    document.body.append(banner);
  }
  banner.dataset.key = key;
  banner.style.setProperty('--winner', color ?? 'var(--gold)');
  const words = make('div', 'game-over-words');
  words.append(make('strong', 'game-over-title', title), make('span', 'game-over-line', line));
  const actions = make('div', 'game-over-actions');
  const recap = make('button', 'game-over-recap', 'See the recap'); recap.type = 'button';
  recap.addEventListener('click', () => onRecap());
  actions.append(recap);
  if (host) { const end = make('button', 'game-over-end secondary', 'End the match'); end.type = 'button'; end.addEventListener('click', () => onEnd()); actions.append(end); }
  const hide = make('button', 'game-over-hide', String.fromCharCode(0x00d7)); hide.type = 'button'; hide.setAttribute('aria-label', 'Hide'); hide.title = 'Hide';
  hide.addEventListener('click', () => { hideGameOver(); onHide(); });
  banner.replaceChildren(words, actions, hide);
  return fresh ? banner : null;
}
export function hideGameOver() { banner?.remove(); banner = null; }

// ---- the recap window ----
let current = null;
const W = 168; // the chart's size in the row
const H = 34;
const PAD = 5;

// The recap window: view from recapView (shared/match-recap.mjs). Close, Escape or a click outside closes it.
export function showRecap(view, { onClose = () => {} } = {}) {
  current?.close();
  const winnerRow = view.rows.find((row) => row.uid === view.winner) ?? null;
  const title = winnerRow ? `${winnerRow.name || 'A player'} wins` : 'Match recap';
  const layer = make('div', 'recap-layer');
  const box = make('div', 'recap-window');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title);
  const head = make('div', 'recap-head');
  const close = make('button', 'recap-close', 'Close'); close.type = 'button';
  const heading = make('div', 'recap-heading');
  heading.append(make('h2', 'recap-title', title), make('p', 'recap-sub', `${view.turns} ${view.turns === 1 ? 'turn' : 'turns'} ${String.fromCharCode(0x00b7)} ${view.minutes < 1 ? 'under a minute' : `${view.minutes} min`}${winnerRow ? '' : ' ' + String.fromCharCode(0x00b7) + ' no winner'}`));
  head.append(heading, close);
  dragByTitle(box, head);

  const table = make('table', 'recap-table');
  const headRow = make('tr');
  for (const label of ['Player', 'Life over the turns', 'Life', 'Biggest hit', 'Commander damage', 'Cards played', 'Result']) headRow.append(make('th', '', label));
  const thead = make('thead'); thead.append(headRow);
  const tbody = make('tbody');
  const { minLife, maxLife, maxTurn } = view.chart;
  const x = (turn) => (maxTurn <= 1 ? W / 2 : PAD + ((turn - 1) * (W - 2 * PAD)) / (maxTurn - 1));
  const y = (life) => (maxLife === minLife ? H / 2 : PAD + ((maxLife - life) * (H - 2 * PAD)) / (maxLife - minLife));
  const crosses = [];
  for (const row of view.rows) {
    const color = row.color ?? NO_COLOR;
    const tr = make('tr');
    const who = make('td', 'recap-who');
    const dot = make('span', 'recap-dot'); dot.style.background = color;
    const name = make('span', 'recap-name', row.name || 'A player'); name.title = row.name || 'A player'; // (a long name is cut short with an ellipsis: the whole of it on hover)
    who.append(dot, name);
    // the chart: a 2-pixel line through the life at the end of each turn, a hairline at 0 life, a dot on the last value
    const chart = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, fill: 'none', class: 'recap-chart', tabindex: 0, role: 'img' });
    const known = row.byTurn.map((life, index) => [index + 1, life]).filter(([, life]) => life !== null);
    chart.setAttribute('aria-label', known.length ? `${row.name || 'A player'}: ${number(known[0][1])} to ${number(known.at(-1)[1])} life over ${maxTurn} ${maxTurn === 1 ? 'turn' : 'turns'}. Arrow keys read each turn.` : `${row.name || 'A player'}: no life changes seen.`);
    if (minLife <= 0 && maxLife > 0) chart.append(svg('line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'recap-zero', fill: 'none' }));
    if (known.length > 1) chart.append(svg('path', { d: known.map(([turn, life], index) => `${index ? 'L' : 'M'}${x(turn).toFixed(1)} ${y(life).toFixed(1)}`).join(' '), stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', fill: 'none' }));
    if (known.length) { const [turn, life] = known.at(-1); chart.append(svg('circle', { cx: x(turn), cy: y(life), r: 3.5, fill: color, class: 'recap-end' })); }
    const cross = svg('line', { y1: 0, y2: H, class: 'recap-cross', fill: 'none', visibility: 'hidden' });
    chart.append(cross);
    crosses.push(cross);
    const chartCell = make('td', 'recap-chart-cell'); chartCell.append(chart);
    const hit = row.hit ? `${MINUS}${row.hit.amount} (turn ${row.hit.turn})` : String.fromCharCode(0x2014);
    const result = row.uid === view.winner ? 'Winner' : row.out ? `${row.out.how === 'dead' ? 'Died' : 'Conceded'}, turn ${row.out.turn}` : '';
    tr.append(who, chartCell, make('td', 'recap-num', row.life === null ? String.fromCharCode(0x2014) : number(row.life)), make('td', 'recap-num', hit), make('td', 'recap-num', String(row.cd ?? 0)), make('td', 'recap-num', String(row.played ?? 0)), make('td', 'recap-result', result));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  // one readout for every player at the turn the pointer (or the arrow keys) picked
  const tip = make('div', 'recap-tip');
  tip.hidden = true;
  const showTurn = (turn, chart) => {
    for (const cross of crosses) { cross.setAttribute('x1', x(turn)); cross.setAttribute('x2', x(turn)); cross.setAttribute('visibility', 'visible'); }
    tip.replaceChildren(make('div', 'recap-tip-head', `Turn ${turn}`));
    for (const row of view.rows) {
      const line = make('div', 'recap-tip-row');
      const key = make('span', 'recap-tip-key'); key.style.background = row.color ?? NO_COLOR;
      const life = row.byTurn[turn - 1];
      line.append(key, make('strong', '', life === null || life === undefined ? String.fromCharCode(0x2014) : number(life)), make('span', 'recap-tip-name', row.name || 'A player'));
      tip.append(line);
    }
    tip.hidden = false;
    const area = box.getBoundingClientRect();
    const at = chart.getBoundingClientRect();
    const left = at.left - area.left + x(turn) + 14;
    tip.style.left = `${Math.min(left, area.width - tip.offsetWidth - 8)}px`;
    tip.style.top = `${at.top - area.top}px`;
  };
  const hideTurn = () => { tip.hidden = true; for (const cross of crosses) cross.setAttribute('visibility', 'hidden'); };
  const turnAt = (chart, clientX) => { const at = chart.getBoundingClientRect(); const fraction = Math.max(0, Math.min(1, (clientX - at.left - PAD) / Math.max(1, at.width - 2 * PAD))); return Math.max(1, Math.min(maxTurn, Math.round(1 + fraction * (maxTurn - 1)))); };
  let turn = maxTurn; // one turn for the whole window (the readout shows every player): the last one pointed at, or the last turn of the match
  for (const chart of tbody.querySelectorAll('.recap-chart')) {
    chart.addEventListener('pointermove', (event) => { turn = turnAt(chart, event.clientX); showTurn(turn, chart); });
    chart.addEventListener('pointerleave', hideTurn);
    chart.addEventListener('focus', () => { showTurn(turn, chart); });
    chart.addEventListener('blur', hideTurn);
    chart.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turn = Math.max(1, Math.min(maxTurn, turn + (event.key === 'ArrowLeft' ? -1 : 1)));
      showTurn(turn, chart);
    });
  }
  const scroll = make('div', 'recap-body');
  scroll.append(table);
  box.append(head, scroll, tip);
  layer.append(box);
  document.body.append(layer);
  const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(); } };
  function finish() {
    if (current?.layer !== layer) return;
    current = null;
    document.removeEventListener('keydown', onKey, true);
    layer.remove();
    onClose();
  }
  close.addEventListener('click', finish);
  layer.addEventListener('pointerdown', (event) => { if (event.target === layer) finish(); });
  document.addEventListener('keydown', onKey, true);
  current = { layer, close: finish };
  close.focus({ preventScroll: true });
  return { close: finish };
}
