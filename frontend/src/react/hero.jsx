// The first React island (Kevin, 2026-11-26: React and Tailwind as islands so KokonutUI components can be used). Two KokonutUI components on the home page's hero,
// drawn into their own empty elements, so the page's own markup, ids and script (pages/lobby/lobby.js) are untouched:
// - (DotField was the background until 2026-12-03, when Kevin did not like its dots jiggling away from the pointer: the hero's background is now plain CSS,
//   .hero-dots in styles/pages.css, a slow aurora in your color over still dots)
// - CardFlip beside it: a random commander from the top 1,000 (/data/commanders.json, shared/top-commanders.mjs) face up, which turns over to the real card back
//   (Kevin, 2026-11-26: he asked for both, so the home page now loads a Scryfall picture on arrival, and its check allows that one host). Until the list
//   arrives, or if it cannot load, there is no card (Kevin, 2026-11-28: no Krenko by default). A two-sided commander turns over to its own back face, and to the
//   Magic card back if that picture cannot load (Kevin, 2026-12-03).
// Both stop moving under prefers-reduced-motion (the components check it themselves). Pictures come from Scryfall like every card on the site.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CardFlip from '@/components/kokonutui/card-flip';
import { imageUrl, cardBackUrl } from '../../../shared/card-image.mjs';
import { pickCommander } from '../../../shared/top-commanders.mjs';

// A face: the picture over a plain frame with the card's name (style.css .card-frame; Kevin, 2026-12-12, when Scryfall's picture server was down the hero was a broken
// picture). The frame shows while the picture loads or if it can't; a picture that fails is hidden (no broken-picture icon over the frame). The list of commanders has
// only the id and the name, so the frame is a neutral one with the name, and the card back's frame is a plain back.
const picture = (src, alt, fallback, name = '') => (
  <>
    <span className={`card-frame ${name ? 'frame-C' : 'frame-back'}`} aria-hidden="true">{name ? <><span className="frame-top"><span className="frame-name">{name}</span></span><span className="frame-art" /></> : <span className="frame-art" />}</span>
    <img src={src} alt={alt} draggable={false} onError={(event) => { const image = event.currentTarget; if (fallback && image.src !== fallback) image.src = fallback; else image.style.visibility = 'hidden'; }} className="relative z-[1] block h-full w-full rounded-[4.8%/3.4%] object-cover" />
  </>
);

function HeroCard() {
  const [commander, setCommander] = useState(null); // [id, name] once the list has arrived
  useEffect(() => {
    let live = true;
    fetch('/data/commanders.json').then((response) => (response.ok ? response.json() : null)).then((rows) => { if (live) setCommander(pickCommander(rows)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!commander) return null;
  const [id, name, twoSided] = commander;
  return (
    <CardFlip
      label={`${name}. Drag or press to turn it over.`}
      className="!w-[250px]"
      faceClassName="hero-face rounded-[4.8%/3.4%] overflow-hidden"
      front={picture(imageUrl(id, 'large'), name, null, name)}
      back={twoSided ? picture(imageUrl(id, 'large', 'back'), `${name}, back face`, cardBackUrl('large'), name) : picture(cardBackUrl('large'), 'The back of a card')}
    />
  );
}

const card = document.getElementById('hero-card');
if (card) createRoot(card).render(<StrictMode><HeroCard /></StrictMode>);
