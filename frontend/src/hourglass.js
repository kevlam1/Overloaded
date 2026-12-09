// The hourglass that marks "until end of turn" (shared/end-of-turn.mjs): on a card's badge and in the card preview's notes. Our own plain drawing; the SVG has
// its width, height and fill set directly, and takes the text color.
const SVG_NS = 'http://www.w3.org/2000/svg';

export function hourglassIcon(size = 14, className = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [name, value] of [['width', String(size)], ['height', String(size)], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['aria-hidden', 'true'], ['focusable', 'false']]) svg.setAttribute(name, value);
  if (className) svg.setAttribute('class', className);
  const part = (tag, attributes) => { const element = document.createElementNS(SVG_NS, tag); for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value); svg.append(element); };
  part('path', { d: 'M6 3h12M6 21h12', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', fill: 'none' }); // the top and the bottom
  part('path', { d: 'M7.5 3c0 4.6 4.5 6 4.5 9s-4.5 4.4-4.5 9M16.5 3c0 4.6-4.5 6-4.5 9s4.5 4.4 4.5 9', stroke: 'currentColor', 'stroke-width': '1.8', fill: 'none' }); // the glass
  part('path', { d: 'M9 20.2c0-1.7 3-3.4 3-3.4s3 1.7 3 3.4z', fill: 'currentColor' }); // the sand that has run through
  return svg;
}
