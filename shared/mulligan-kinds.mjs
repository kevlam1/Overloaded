// The kinds of mulligan the host can pick (Kevin, 2026-12-01), with a short tip for each. Kept apart from shared/mulligans.mjs so the lobby does not load the game logic.
export const MULLIGAN_KEY = 'overloaded.soloMulligan'; // the solo table's choice, kept in the browser
export const MULLIGANS = [
  { id: 'commander', label: 'Commander', tip: 'First one is free (a new 7). After that, London.' },
  { id: 'london', label: 'London', tip: 'New 7 each time, then put 1 card on the bottom per mulligan.' },
  { id: 'paris', label: 'Paris', tip: 'Each new hand is 1 card smaller. Nothing goes to the bottom.' },
  { id: 'drawthree', label: 'Draw 3', tip: 'Once: keep your hand, draw 3, then 3 random cards go to the bottom.' },
  { id: 'unlimited', label: 'Unlimited', tip: 'A new 7 as often as you like. Nothing goes to the bottom.' },
];
export const MULLIGAN_IDS = MULLIGANS.map((m) => m.id);
export const DEFAULT_MULLIGAN = 'commander';
export const readMulligan = (value) => (MULLIGAN_IDS.includes(value) ? value : DEFAULT_MULLIGAN);
export const mulliganLabel = (value) => MULLIGANS.find((m) => m.id === readMulligan(value)).label;
