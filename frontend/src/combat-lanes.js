// Combat lanes (Kevin, 2026-12-08: "Do combat lanes, curious how that would look."; the stored shape and the logic are in shared/combat.mjs). One SVG layer under the target
// arrows, drawn again every animation frame while anyone attacks, so a lane follows its cards when they move or the camera pans. A lane is a wide, faint ribbon in the attacker's
// colour (the same ribbon as the arrows, shared/ribbon.mjs, at twice the size) from the box round that player's attacking cards to what they attack: a player's life pill (or their
// Players row) or a planeswalker or battle. Attacking cards tilt forward with a ring in their player's colour (.attacking); a card whose Block arrow points at an attacker gets
// a dashed ring in its own player's colour (.blocking). Each target shows "Attacked by N power". The chevrons flow only when motion is allowed (the Effects switch and the
// system's reduced motion setting); the lanes stay, still.
// mountCombatLanes({ lanes, cardEl, playerEl, colorOf, powerOf, blocks }):
//   lanes()             [{ owner, target, text, cards }] as shared combatLanes gives them;
//   cardEl(owner, uid)  a card's element on the table, or null;  playerEl(owner)  the element that stands for a player, or null;
//   colorOf(owner)      a CSS colour;  powerOf(owner, uid)  a card's power now, or null;
//   blocks()            [{ owner, f, t }] every Block arrow aimed at an attacking card (f: the blocking card, t: the attacker blocked, 'owner:cN').
// Returns { sync }: the page calls it whenever anything stored changes.
import { ribbonPath, readTarget } from '../../shared/target-arrows.mjs';
import { powerAt, attackWords } from '../../shared/combat.mjs';
import { effectsMoving } from './vfx.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const element = document.createElementNS(NS, tag); for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value)); return element; };
const FLOW = 26;
const SIZE = 2;

export function mountCombatLanes({ lanes, cardEl, playerEl, colorOf, powerOf, blocks }) {
  const layer = svgEl('svg', { class: 'combat-lanes', width: window.innerWidth, height: window.innerHeight, fill: 'none', 'aria-hidden': 'true' });
  document.body.append(layer);
  window.addEventListener('resize', () => { layer.setAttribute('width', String(window.innerWidth)); layer.setAttribute('height', String(window.innerHeight)); });
  const drawn = new Map(); // owner>target -> { g, body, marks, lane }
  const tags = new Map(); // target text -> { element, target }
  let marked = new Map(); // element -> 'attacking' | 'blocking'
  let current = [];
  let blockers = [];
  let frameId = 0;

  const boxOf = (element) => { if (!element?.isConnected) return null; const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  // the box round every card of a lane that can be seen (a card hidden in a closed panel is left out)
  function unionBox(owner, cards) {
    const boxes = cards.map((uid) => boxOf(cardEl(owner, uid))).filter(Boolean);
    if (!boxes.length) return null;
    const left = Math.min(...boxes.map((b) => b.left)); const top = Math.min(...boxes.map((b) => b.top));
    const right = Math.max(...boxes.map((b) => b.right)); const bottom = Math.max(...boxes.map((b) => b.bottom));
    return { left, top, width: right - left, height: bottom - top, right, bottom };
  }
  const targetEl = (target) => (target.card ? cardEl(target.owner, target.card) : playerEl(target.owner));
  const targetBox = (target) => boxOf(targetEl(target));

  // the rings on the cards: put on the elements of the cards now, taken off any element that no longer needs one (a redraw can make new elements, so this runs every frame)
  function ring() {
    const next = new Map();
    for (const lane of current) for (const uid of lane.cards) { const element = cardEl(lane.owner, uid); if (element) { next.set(element, 'attacking'); element.style.setProperty('--atk-color', colorOf(lane.owner)); } }
    for (const block of blockers) { const element = cardEl(block.owner, block.f); if (element && !next.has(element)) { next.set(element, 'blocking'); element.style.setProperty('--block-color', colorOf(block.owner)); } }
    for (const [element, kind] of marked) if (next.get(element) !== kind) { element.classList.remove(kind); if (kind === 'attacking') element.style.removeProperty('--atk-color'); else element.style.removeProperty('--block-color'); }
    for (const [element, kind] of next) if (!element.classList.contains(kind)) element.classList.add(kind);
    marked = next;
  }
  function placeTag({ element, target }) {
    const box = targetBox(target);
    element.hidden = !box;
    if (!box) return;
    // (a row of the Players list has another row just above it: the words sit on its top edge, over the gap, so they hide no name)
    const onRow = Boolean(targetEl(target)?.closest?.('#players-panel'));
    const below = !onRow && box.top < 34; // (a pill at the very top of the screen: the words go under it)
    element.classList.toggle('below', below);
    element.classList.toggle('on-row', onRow);
    element.style.left = `${Math.round(box.left + box.width / 2)}px`;
    element.style.top = `${Math.round(below ? box.bottom + 4 : onRow ? box.top : box.top - 4)}px`;
  }
  function frame(now) {
    frameId = 0;
    const moving = effectsMoving();
    document.body.classList.toggle('lanes-still', current.length > 0 && !moving);
    const phase = moving ? (now / 1000) * FLOW : 0;
    for (const entry of drawn.values()) {
      const path = ribbonPath(unionBox(entry.lane.owner, entry.lane.cards), targetBox(entry.lane.target), { kind: 't', phase, bend: 0.1, size: SIZE });
      entry.g.classList.toggle('lane-gone', !path);
      if (path) { entry.body.setAttribute('d', path.body); entry.marks.setAttribute('d', path.marks); }
    }
    for (const tag of tags.values()) placeTag(tag);
    ring();
    if (current.length) frameId = requestAnimationFrame(frame);
  }
  const schedule = () => { if (!frameId) frameId = requestAnimationFrame(frame); };

  // Draws the lanes as they are stored now.
  function sync() {
    current = lanes();
    blockers = current.length ? blocks() : [];
    const wanted = new Map(current.map((lane) => [`${lane.owner}>${lane.text}`, lane]));
    for (const [key, entry] of drawn) if (!wanted.has(key) || entry.color !== colorOf(entry.lane.owner)) { entry.g.remove(); drawn.delete(key); }
    for (const [key, lane] of wanted) {
      const old = drawn.get(key);
      if (old) { old.lane = lane; continue; }
      const g = svgEl('g', { class: 'combat-lane' });
      g.style.color = colorOf(lane.owner);
      g.dataset.owner = lane.owner; g.dataset.target = lane.text;
      const body = svgEl('path', { class: 'combat-lane-body', fill: 'currentColor' });
      const marks = svgEl('path', { class: 'combat-lane-marks', fill: '#ffffff' });
      g.append(body, marks);
      layer.append(g);
      drawn.set(key, { g, body, marks, lane, color: colorOf(lane.owner) });
    }
    // the words at each target: the power of every lane that comes to it
    const totals = powerAt(current, powerOf, new Set(blockers.map((block) => block.t))); // (a blocked attacker deals nothing to the player)
    for (const [text, tag] of tags) if (!totals.has(text)) { tag.element.remove(); tags.delete(text); }
    for (const [text, entry] of totals) {
      if (!tags.has(text)) {
        const element = document.createElement('div');
        element.className = 'attack-tag';
        element.setAttribute('role', 'status');
        document.body.append(element);
        tags.set(text, { element, target: readTarget(text) });
      }
      const tag = tags.get(text);
      const words = attackWords(entry);
      if (tag.element.textContent !== words) tag.element.textContent = words;
      tag.element.dataset.target = text;
      placeTag(tag);
    }
    if (!current.length) { ring(); document.body.classList.remove('lanes-still'); }
    schedule();
  }
  return { sync };
}
