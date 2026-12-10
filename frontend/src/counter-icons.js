// Small icons for the counters a player can have, drawn as inline SVG (24 by 24, one colour, so they follow the page's text colour in light and dark mode).
// Width, height and fill are set directly on every icon (a rule of this project: an inline SVG that depends only on a style sheet can come out invisible).
// The shapes in PATHS are plain shapes made for this site, not any publisher's symbols; since log entry 500 the Ring, energy, tickets and the dungeon use the game's own symbols from
// the Mana icons instead (MANA_KINDS).
import { manaIcon } from './mana-icon.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  poison: 'M12 2C7 2 4 5.5 4 10c0 2.6 1.2 4.6 3 5.8V19a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3.2c1.8-1.2 3-3.2 3-5.8C20 5.5 17 2 12 2Z M7 11a2 2 0 1 0 4 0a2 2 0 1 0-4 0Z M13 11a2 2 0 1 0 4 0a2 2 0 1 0-4 0Z M12 13.5l-1.1 2.2h2.2Z M10 17.6h1v2.4h-1Z M13 17.6h1v2.4h-1Z', // a skull (Kevin, 2026-11-26; it was a drop): eyes, nose and the gaps between the teeth are holes (evenodd)
  energy: 'M13 2L4 14h6l-1 8 9-12h-6z', // a bolt
  experience: 'M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z', // a star
  rad: 'M12 12L7.5 4.2A9 9 0 0 1 16.5 4.2Z M12 12L21 12A9 9 0 0 1 16.5 19.8Z M12 12L7.5 19.8A9 9 0 0 1 3 12Z', // three wedges
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z',
  speed: 'M4 5l8 7-8 7z M12 5l8 7-8 7z', // two chevrons
  ring: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  monarch: 'M3 18h18v2H3zM3 7l5 5 4-7 4 7 5-5-2 10H5z', // a crown
  initiative: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z', // a shield
  blessing: 'M3 22V12h5V4h5v18h2V9h6v13z', // a city skyline
  damage: 'M11 2h2l1 2v11h-4V4z M7 15h10v2H7z M11 17h2v3.5h-2z M9.5 20.5h5V22h-5z', // a sword, upright (bolder since log entry 500: the thin one was hard to read small)
  dungeon: 'M4 22V11a8 8 0 0 1 16 0v11h-5v-6a3 3 0 0 0-6 0v6z', // an arched doorway (2026-12-09)
};

// Kinds drawn with a Mana icon instead (log entry 500: Kevin, "find a new icon for the one ring instead of a circle ... find better icons if needed"): the game's own symbols where
// the Mana project has one. Their shapes in PATHS stay as the fallback.
const MANA_KINDS = { ring: 'ability-the-ring-tempts-you', energy: 'e', ticket: 'ticket', dungeon: 'ability-dungeon' }; // (not poison: Kevin chose the skull on 2026-11-26)

export const ICON_KINDS = [...new Set([...Object.keys(PATHS), ...Object.keys(MANA_KINDS)])];

// The icon for a counter kind (or 'damage' for commander damage) as an element (an SVG, or a Mana icon), or null for a kind that has none. size is in pixels.
export function counterIcon(kind, size = 16) {
  const named = Object.hasOwn(MANA_KINDS, kind) ? manaIcon(MANA_KINDS[kind], { className: 'player-icon' }) : null;
  if (named) { named.style.width = `${size}px`; named.style.height = `${size}px`; return named; }
  const d = PATHS[kind];
  if (!d) return null;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
