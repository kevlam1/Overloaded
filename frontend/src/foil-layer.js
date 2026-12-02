// Drawing a foil (Kevin, 2026-11-18). The look of a foil is the value of `data-foil` on an element (traditional, see shared/foil-looks.mjs); the style sheet does the rest.
// A small card (battlefield, hand, deck tiles) gets a light sheen from its own `.foil` class. The big picture (Alt over a card, the details window) gets a FOIL LAYER: a box laid over the
// picture. Foil never moves because of the pointer (Kevin, 2026-11-18): the layer holds still.
export const setFoilLook = (element, group) => {
  if (!element) return;
  if (group) element.dataset.foil = group;
  else delete element.dataset.foil;
};

// A layer to put over a picture (a span, sized and placed by the caller). Empty when there is no look.
export function makeFoilLayer(group) {
  const layer = document.createElement('span');
  layer.className = 'foil-full';
  layer.setAttribute('aria-hidden', 'true');
  setFoilLook(layer, group);
  return layer;
}

// Every foil on the page shares ONE clock (Kevin, 2026-12-02): the pass of light (style.css, foil-pass) is started at time 0 of the page's timeline whenever a card's element is made
// or moved, so a foil carried from the hand to the battlefield, or into a pile and back, carries on where it was instead of starting again, and all foils pass together.
// (A CSS animation restarts whenever its element is put somewhere else in the page; setting its start time is the browser's own way to give it one shared start.)
if (typeof document !== 'undefined' && !globalThis.__foilClock) {
  globalThis.__foilClock = true;
  document.addEventListener('animationstart', (event) => {
    if (event.animationName !== 'foil-pass' || !(event.target instanceof Element)) return;
    for (const animation of event.target.getAnimations?.({ subtree: true }) ?? []) if (animation.animationName === 'foil-pass' && animation.startTime !== 0) animation.startTime = 0;
  }, true);
}
