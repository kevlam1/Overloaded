// The tutorial's guide (Kevin, 2026-12-12: "for the guide prompts, consider an interactive bubbly animated pop up on the screen or guide lines pointing the players in the
// right direction. the sky's the limit"): a speech bubble beside the thing to click, a curved guide line from the bubble to it, and a pulsing ring around it.
//   mountGuide() returns { show({ text, target, chip, tone }), hide(), shake(), cheer() }
//     text    the words (a DOM node or a string)          target  the element to point at, or null for a bubble with no line (placed over the table's top)
//     chip    a small label in the bubble ("Step 2 of 4")   tone    'step' (gold), 'goal' (teal) or 'done' (green)
// The bubble and the line follow the target every frame while shown (a card moves, the hand rises, the window resizes), and pick the side with room: above,
// below, left, then right (left first for a target on the right), never covering the target. Nothing takes clicks except the bubble's close button, so the table works as before. Under reduced
// motion nothing bounces, flows or bursts; the bubble and the line just appear.
const SVG = 'http://www.w3.org/2000/svg';
const GAP = 46; // (from the target's edge to the bubble)
const MARGIN = 10; // (from the window's edge)

// The target's own outline on the screen: its middle, its width and height as drawn (the board's zoom included) and how far it is turned (a hand card fans out),
// so the ring hugs it instead of the upright box around it (Kevin, 2026-12-12, on a ring bigger than the Forest and off to one side: "i like the blinking glow, just
// needs some adjustments").
function outlineOf(element, box) {
  const width = element.offsetWidth; const height = element.offsetHeight;
  const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  if (!width || !height) return { ...middle, width: box.width, height: box.height, angle: 0 };
  let angle = 0;
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.transform && style.transform !== 'none') { const m = new DOMMatrixReadOnly(style.transform); angle += Math.atan2(m.b, m.a); }
    if (style.rotate && style.rotate !== 'none') angle += (Number.parseFloat(style.rotate) || 0) * (style.rotate.includes('rad') ? 1 : Math.PI / 180);
  }
  const cos = Math.abs(Math.cos(angle)); const sin = Math.abs(Math.sin(angle));
  const scale = box.width / (width * cos + height * sin || 1);
  return { ...middle, width: width * scale, height: height * scale, angle };
}

// area() gives the box the bubble must stay in ({ left, top, right, bottom }; the whole window when it gives nothing): the tutorial keeps it off the side panel, so its
// close button can never sit on the panel's buttons.
// avoid() gives boxes the bubble must not cover (the life pills, 2026-12-19: "Solved!" beside the side panel hid your life; the cards on the table, 2026-12-21): it
// moves to the nearest place on the same side of its target that covers none of them, or stays where it was when there is none.
export function mountGuide({ root = document.body, onClose = () => {}, area = () => null, avoid = () => [] } = {}) {
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('div');
  layer.className = 'guide-layer';
  layer.setAttribute('aria-hidden', 'true'); // (the panel on the right says the same words to a screen reader)
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'guide-lines');
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%'); svg.setAttribute('fill', 'none');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('class', 'guide-path');
  path.setAttribute('fill', 'none');
  const tip = document.createElementNS(SVG, 'circle');
  tip.setAttribute('class', 'guide-tip'); tip.setAttribute('r', '4'); tip.setAttribute('fill', 'currentColor');
  svg.append(path, tip);
  const ring = document.createElement('div');
  ring.className = 'guide-ring';
  const bubble = document.createElement('div');
  bubble.className = 'guide-bubble';
  const chipEl = document.createElement('span'); chipEl.className = 'guide-chip';
  const textEl = document.createElement('div'); textEl.className = 'guide-text';
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'guide-close'; close.setAttribute('aria-label', 'Hide the guide'); close.textContent = '×';
  close.addEventListener('click', () => { hide(); onClose(); });
  bubble.append(chipEl, textEl, close);
  layer.append(svg, ring, bubble);
  root.append(layer);

  let current = null; // { target, key }
  let frame = 0;
  let last = '';

  function place() {
    frame = 0;
    if (!current) return;
    const target = current.target?.isConnected ? current.target : null;
    // (a hand card under the pointer is shown by a straight, lifted copy on top of it (src/hand-view.js): the ring follows the copy while there is one, or it sat below the card)
    const uid = target?.dataset?.uid;
    const shown = (uid && [...document.querySelectorAll('.hand-lift-layer > .card')].find((copy) => copy.dataset.copyOf === uid)) || target;
    const box = shown?.getBoundingClientRect();
    const seen = box && box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
    const b = bubble.getBoundingClientRect();
    const room0 = area() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let x; let y; let side = 'none';
    if (seen) {
      const room = { above: box.top - room0.top - GAP - b.height, below: room0.bottom - box.bottom - GAP - b.height, left: box.left - room0.left - GAP - b.width, right: room0.right - box.right - GAP - b.width };
      // (a target on the right, in the side panel: the bubble goes to its left first, so it never covers the panel's own words)
      const order = box.left + box.width / 2 > innerWidth * 0.65 ? ['left', 'above', 'below', 'right'] : ['above', 'below', 'left', 'right'];
      side = order.find((name) => room[name] >= MARGIN) ?? Object.entries(room).sort((p, q) => q[1] - p[1])[0][0];
      const cx = box.left + box.width / 2; const cy = box.top + box.height / 2;
      if (side === 'above') { x = cx - b.width / 2; y = box.top - GAP - b.height; }
      else if (side === 'below') { x = cx - b.width / 2; y = box.bottom + GAP; }
      else if (side === 'left') { x = box.left - GAP - b.width; y = cy - b.height / 2; }
      else { x = box.right + GAP; y = cy - b.height / 2; }
    } else { // (nothing to point at: over the middle of the table's top)
      const table = document.querySelector('#lesson .table-viewport, #lesson .plane-viewport, #battlefield')?.getBoundingClientRect();
      x = (table ? table.left + table.width / 2 : innerWidth / 2) - b.width / 2;
      y = (table ? table.top : 60) + 18;
    }
    x = Math.round(Math.max(room0.left + MARGIN, Math.min(room0.right - b.width - MARGIN, x)));
    y = Math.round(Math.max(room0.top + MARGIN, Math.min(room0.bottom - b.height - MARGIN, y)));
    if (seen) {
      // (a box that overlaps the target is the target itself, or a card on it: the line and ring are there anyway)
      const boxes = avoid().filter((r) => r.width && (r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom));
      const covers = (px, py) => boxes.some((r) => px < r.right && px + b.width > r.left && py < r.bottom && py + b.height > r.top);
      if (covers(x, y)) {
        // beside its target it moves up or down; above or below it, it slides sideways, so it stays on its side of the target (2026-12-21: the bubble above a Forest
        // hid the Bears that a lesson's step is about, and the one above your Library hid your life pill once the pill moved there). The nearest place that covers nothing wins.
        const places = boxes.flatMap((r) => (side === 'left' || side === 'right' ? [[x, r.top - 8 - b.height], [x, r.bottom + 8]] : [[r.left - 8 - b.width, y], [r.right + 8, y]]));
        const inside = ([px, py]) => px >= room0.left + MARGIN && px + b.width <= room0.right - MARGIN && py >= room0.top + MARGIN && py + b.height <= room0.bottom - MARGIN;
        const best = places.filter((place) => inside(place) && !covers(...place)).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0];
        if (best) { x = Math.round(best[0]); y = Math.round(best[1]); }
      }
    }
    const key = `${x},${y},${side},${seen ? [box.left, box.top, box.width, box.height].map(Math.round).join() : ''}`;
    if (key !== last) {
      last = key;
      bubble.style.left = `${x}px`; bubble.style.top = `${y}px`;
      bubble.dataset.side = side;
      ring.hidden = !seen; svg.style.display = seen ? '' : 'none';
      if (seen) {
        const pad = 4; // (just outside the target's own outline)
        const outline = outlineOf(shown, box);
        Object.assign(ring.style, { left: `${outline.x - outline.width / 2 - pad}px`, top: `${outline.y - outline.height / 2 - pad}px`, width: `${outline.width + pad * 2}px`, height: `${outline.height + pad * 2}px`, rotate: `${(outline.angle * 180 / Math.PI).toFixed(2)}deg` });
        // the line: from the bubble's edge that faces the target to the ring's edge, bowed a little to one side
        const from = side === 'above' ? [x + b.width / 2, y + b.height] : side === 'below' ? [x + b.width / 2, y] : side === 'left' ? [x + b.width, y + b.height / 2] : [x, y + b.height / 2];
        const cx = box.left + box.width / 2; const cy = box.top + box.height / 2;
        // the tip stops on the ring's outline, where the line from the target's middle toward the bubble leaves it, so it never covers the target's words
        // (Kevin, 2026-12-12, on "Next: Trample" and "Deal damage": "i like the arrows, dont remove them, just reposition it so it doesnt cover text")
        const dx = from[0] - cx; const dy = from[1] - cy;
        const halfW = box.width / 2 + pad + 3; const halfH = box.height / 2 + pad + 3;
        const scale = 1 / Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH, 1e-6);
        const to = [cx + dx * Math.min(scale, 1), cy + dy * Math.min(scale, 1)];
        const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
        const bow = Math.min(40, len * 0.25);
        const ctl = [mid[0] - ((to[1] - from[1]) / len) * bow, mid[1] + ((to[0] - from[0]) / len) * bow];
        path.setAttribute('d', `M ${from[0].toFixed(1)} ${from[1].toFixed(1)} Q ${ctl[0].toFixed(1)} ${ctl[1].toFixed(1)} ${to[0].toFixed(1)} ${to[1].toFixed(1)}`);
        tip.setAttribute('cx', to[0].toFixed(1)); tip.setAttribute('cy', to[1].toFixed(1));
      }
    }
    frame = requestAnimationFrame(place);
  }

  function show({ text, target = null, chip = '', tone = 'step' } = {}) {
    const words = typeof text === 'string' ? text : text?.textContent ?? '';
    const key = `${tone}|${chip}|${words}`;
    const fresh = !current || current.key !== key;
    current = { target, key };
    layer.hidden = false;
    layer.dataset.tone = tone;
    chipEl.textContent = chip; chipEl.hidden = !chip;
    if (fresh) {
      textEl.replaceChildren(typeof text === 'string' ? document.createTextNode(text) : text);
      last = '';
      if (!still()) { bubble.classList.remove('guide-pop'); void bubble.offsetWidth; bubble.classList.add('guide-pop'); } // (pops in again for each new step)
    }
    if (!frame) frame = requestAnimationFrame(place);
  }
  function hide() {
    current = null;
    layer.hidden = true;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function shake() {
    if (!current || still()) return;
    bubble.classList.remove('guide-shake'); void bubble.offsetWidth; bubble.classList.add('guide-shake');
  }
  // a small burst of confetti from the bubble (the lesson is done)
  function cheer() {
    if (still()) return;
    const b = bubble.getBoundingClientRect();
    const colors = ['var(--gold, #e3b341)', '#4fae6a', '#4f8fd6', '#e0604a', '#e9e2c8'];
    for (let n = 0; n < 26; n++) {
      const bit = document.createElement('span');
      bit.className = 'guide-confetti';
      const angle = Math.random() * Math.PI * 2; const reach = 60 + Math.random() * 110;
      bit.style.left = `${b.left + b.width / 2}px`; bit.style.top = `${b.top + b.height / 2}px`;
      bit.style.background = colors[n % colors.length];
      bit.style.setProperty('--dx', `${Math.round(Math.cos(angle) * reach)}px`);
      bit.style.setProperty('--dy', `${Math.round(Math.sin(angle) * reach - 40)}px`);
      bit.style.setProperty('--spin', `${Math.round(Math.random() * 720 - 360)}deg`);
      layer.append(bit);
      setTimeout(() => bit.remove(), 1100);
    }
  }
  hide();
  return { show, hide, shake, cheer, element: bubble };
}
