// Draws the frame a card shows with no picture (shared/card-frame.mjs says what goes on it; Kevin, 2026-12-12, after Scryfall's picture server went down).
// cardFrame(look) returns a span.card-frame to put UNDER the card's picture in the same box: the picture covers it once it loads. Sizes come from the box's width
// (container units in style.css), so one frame serves the table, the hand and the bigger windows.
// It has NO <img>: page code finds a card's picture with querySelector('img') and styles `.card img`, so the symbols are background pictures on spans (Scryfall's symbol
// server); a symbol whose picture doesn't come shows nothing, and the cost is still read out from the card's label.
import { parseCost, SYMBOL_HOST } from '../../shared/mana-cost.mjs';

const make = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };

export function cardFrame(look) {
  const frame = make('span', 'card-frame');
  frame.setAttribute('aria-hidden', 'true'); // (the card's own label already names it)
  fillFrame(frame, look);
  return frame;
}

// Fills (or refills, when a card turns over or is flipped face down) a frame.
export function fillFrame(frame, look) {
  frame.className = `card-frame${look.back ? ' frame-back' : ` frame-${look.tint}`}`;
  if (look.back) { frame.replaceChildren(make('span', 'frame-art')); return; }
  const top = make('span', 'frame-top');
  top.append(make('span', 'frame-name', look.name));
  const symbols = parseCost(look.cost).flat().filter((symbol) => symbol.url);
  if (symbols.length) { const cost = make('span', 'frame-cost'); for (const symbol of symbols) { const pip = make('span', 'frame-pip'); pip.style.backgroundImage = `url("${symbol.url}")`; cost.append(pip); } top.append(cost); }
  const art = make('span', 'frame-art');
  if (look.mark) {
    const mark = make('span', 'frame-mark');
    mark.style.backgroundImage = `url("${SYMBOL_HOST}/${look.mark}.svg")`;
    art.append(mark);
  }
  const parts = [top, art];
  if (look.type || look.pt) {
    const bottom = make('span', 'frame-type');
    bottom.append(make('span', 'frame-type-text', look.type));
    if (look.pt) bottom.append(make('span', 'frame-pt', look.pt));
    parts.push(bottom);
  }
  frame.replaceChildren(...parts);
}
