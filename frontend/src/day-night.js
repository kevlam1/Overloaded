// Day and night on a page (Kevin, 2026-12-08; shared/day-night.mjs): the table's light, and the questions a page asks its own player. The table page and the solo page share it.
// note(token, myCards, match) is called after every redraw: `token` is the Day/Night token that counts ({ night } or null), `myCards` this player's battlefield, `match` what
// starts it over (the table's match number; the solo page's game). It lights the table at once on a first look (a refresh) and fades it when the token turns over, and asks:
//   "It is night: turn your 2 daybound cards to the night side?" when the light changes, or when a daybound card of mine comes in on the wrong side,
//   "It becomes day: place the Day/Night token?" when a daybound card of mine comes in and no token is out (once a match).
// Nothing happens without a yes: the game is casual. A question waits while another confirm box is open (opening one would close the other as a no).
import { dayNightLook, dayboundToTurn, lightOf, turnWords } from '../../shared/day-night.mjs';
import { faceName } from '../../shared/zones.mjs';
import { tableLight } from './vfx.js';
import { askConfirm } from './confirm-box.js';

// turn(uids, words): turns these cards of mine over (the page's apply, with words.done as the history line). place(): puts the token out on my battlefield.
export function dayNightWatcher({ turn, place }) {
  let seen; // { light, daybound } as this page saw it last (undefined: not looked yet)
  let key; // the match it belongs to
  let placeAsked = false;
  let pending = null; // a question not asked yet: { kind: 'turn', uids, light } or { kind: 'place' }
  let asking = false;
  let cards = [];

  async function ask() {
    if (!pending || asking || document.querySelector('.confirm-overlay')) return;
    const question = pending;
    pending = null;
    asking = true;
    try {
      if (question.kind === 'place') {
        if (await askConfirm({ title: 'It becomes day', message: 'A daybound card came in. Place the Day/Night token?', confirmLabel: 'Place it' })) place();
        return;
      }
      const first = cards.find((card) => card.uid === question.uids[0]);
      const words = turnWords(question.light, question.uids.length, first ? faceName(first) : '');
      if (!(await askConfirm({ title: words.title, message: words.message, confirmLabel: words.confirm }))) return;
      const still = dayboundToTurn(cards, question.light).filter((uid) => question.uids.includes(uid)); // (the ones that still need it: the board may have changed meanwhile)
      if (still.length) turn(still, turnWords(question.light, still.length));
    } finally {
      asking = false;
    }
  }

  return {
    note(token, myCards, match) {
      cards = Array.isArray(myCards) ? myCards : [];
      if (match !== key) { key = match; seen = undefined; placeAsked = false; pending = null; }
      const light = lightOf(token);
      tableLight(light, { fade: seen !== undefined });
      const look = dayNightLook(seen, light, cards);
      seen = { light: look.light, daybound: look.daybound };
      const uids = look.turn.length ? look.turn : look.entered;
      if (uids.length) pending = { kind: 'turn', uids, light };
      else if (look.place && !placeAsked) { placeAsked = true; pending = { kind: 'place' }; }
      if (pending?.kind === 'turn' && pending.light !== light) pending = null; // (a question about a light that has passed)
      queueMicrotask(ask);
    },
  };
}
