// Runs the library lines of shared/library-reveal.mjs on a page (solo and table, Kevin 2026-12-02): Cascade X (asked how many times), Reveal until a type (X times)
// and Get basic land. The page gives: getGame(), commit(game, message, logText) (saves and draws), anchor (the library pile), nodeOf(uid) (a battlefield card's
// element, for the pop out of the library), say(text, isError), play(sound).
import { revealUntil, cascadeHit, typeHit, castZone, finishReveal, getBasic } from '../../shared/library-reveal.mjs';
import { openRevealWindow } from './reveal-window.js';
import { reducedMotion } from './card-fly.js';

export async function runLibraryLine(id, amount, page) {
  if (id === 'cascade') { // (one box asks for both numbers: Kevin, 2026-12-02)
    const x = amount?.x;
    const times = amount?.times;
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(times)) return true;
    await repeatReveal(page, { times, test: cascadeHit(x), title: (i) => `Cascading CMC < ${x} (${i}/${times})`, cascade: true, x });
    return true;
  }
  if (id.startsWith('revealuntil:')) {
    const type = id.slice('revealuntil:'.length);
    await repeatReveal(page, { times: amount ?? 1, test: typeHit(type), title: (i) => `Reveal until ${type === 'nonland' ? 'a nonland' : `a${/^[aeiou]/.test(type) ? 'n' : ''} ${type}`} (${i}/${amount ?? 1})`, cascade: false, type });
    return true;
  }
  if (id.startsWith('basic:')) {
    const name = id.slice('basic:'.length);
    const game = page.getGame();
    const got = game && getBasic(game, name, 'battlefield');
    if (!got) { page.say(`No ${name} in your library.`, true); return true; }
    page.play('shuffle');
    page.commit(got.game, `Put ${got.card.n} onto the battlefield and shuffled.`, `fetched ${got.card.n} and shuffled`);
    page.shuffled?.();
    popOut(page.nodeOf(got.card.uid), page.anchor);
    return true;
  }
  return false;
}

async function repeatReveal(page, { times, test, title, cascade, x, type }) {
  for (let i = 1; i <= times; i++) {
    const game = page.getGame();
    if (!game || !game.zones.library.length) { page.say('Your library is empty.', true); return; }
    const { revealed, hit } = revealUntil(game.zones.library, test);
    const heading = title(i);
    page.notice?.(heading);
    const choices = cascade ? (hit ? [{ id: castZone(hit), label: '✓ Cast', yes: true, tip: castZone(hit) === 'battlefield' ? 'Cast it for free: it enters the battlefield.' : 'Cast it for free: it resolves and goes to your graveyard.' }] : []) : [{ id: 'hand', label: 'Hand', yes: true, tip: 'Put it into your hand.' }, { id: 'battlefield', label: 'Battlefield', tip: 'Put it onto the battlefield.' }, { id: 'graveyard', label: 'Graveyard', tip: 'Put it into your graveyard.' }];
    const { choice, rest } = await openRevealWindow({ title: heading, cards: revealed, hit, choices, rest: !cascade, library: page.anchor, board: page.board, targets: page.targets?.() ?? {}, host: page.host ?? null, inspect: page.inspect ?? null });
    const now = page.getGame();
    if (!now) return;
    let next;
    try { next = finishReveal(now, { uids: revealed.map((card) => card.uid), keep: hit && choice ? { uid: hit.uid, to: choice } : null, rest }); } catch (error) { page.say(error.message, true); return; }
    const others = revealed.length - (hit && choice ? 1 : 0);
    const kept = hit && choice ? (cascade ? `cast ${hit.n}` : `put ${hit.n} into ${choice === 'hand' ? 'their hand' : choice === 'battlefield' ? 'play' : 'the graveyard'}`) : `kept nothing${hit ? ` (${hit.n})` : ''}`;
    const word = cascade ? `cascaded CMC < ${x} (${i}/${times})` : `revealed until ${type} (${i}/${times})`;
    page.commit(next, `${heading}: ${kept}, ${others} to the ${rest === 'graveyard' ? 'graveyard' : 'bottom'}.`, `${word}: ${kept}`);
  }
}

// The card fetched from the library pops out of it on its way to the battlefield (nothing under reduced motion).
function popOut(node, from) {
  if (!node || !from || reducedMotion() || !node.animate) return;
  const a = from.getBoundingClientRect();
  const b = node.getBoundingClientRect();
  const dx = a.left - b.left - 12;
  const dy = a.top - b.top;
  node.animate([{ transform: `translate(${dx}px, ${dy}px) scale(0.9)`, opacity: 0.4 }, { transform: `translate(${dx - 60}px, ${dy - 20}px) scale(1.05)`, opacity: 1, offset: 0.35 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
}
