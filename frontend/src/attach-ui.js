// While an Aura, Equipment or Fortification is carried (Kevin, 2026-12-02), the cards it can go on glow softly, and the one under the pointer glows brighter and
// lifts a little; let go over it and the page attaches the card (shared/attach.mjs). It listens on the window in the capture phase, so it sees the pointer
// before the drag code (frontend/src/board-drag.js) acts on it.
import { canHost } from '../../shared/attach.mjs';

// board(): the battlefield element. kindOf(uid): the attach kind of one of my cards, or null. typeOf(uid): the type line of one of my battlefield cards.
// enabled(): false where attaching is off. Returns { take }: take() gives the uid of the card the carried card was let go on (once), or null.
export function mountAttachUi({ board, kindOf, typeOf, enabled = () => true }) {
  let carried = null; // { uid, kind } while an attachable card is carried
  let hover = null; // the card element under the pointer
  let dropped = null;
  let looked = false; // (whether this drag was already looked at)

  const clear = () => {
    for (const element of document.querySelectorAll('.attach-target, .attach-hover')) element.classList.remove('attach-target', 'attach-hover');
    carried = null; hover = null; looked = false;
  };
  window.addEventListener('pointerdown', () => { dropped = null; clear(); }, true);
  window.addEventListener('pointermove', (event) => {
    if (!document.body.classList.contains('dragging-card')) return;
    if (!looked) {
      looked = true;
      const element = document.querySelector('.card.dragging');
      const uid = element?.dataset.uid;
      const kind = uid && enabled() ? kindOf(uid) : null;
      if (!kind) return;
      carried = { uid, kind };
      for (const card of board()?.querySelectorAll(':scope > .card:not(.dragging)') ?? []) if (card.dataset.uid !== uid && canHost(kind, typeOf(card.dataset.uid))) card.classList.add('attach-target');
    }
    if (!carried) return;
    const under = document.elementsFromPoint(event.clientX, event.clientY).find((element) => element.classList?.contains('attach-target')) ?? null;
    if (under === hover) return;
    hover?.classList.remove('attach-hover');
    hover = under;
    hover?.classList.add('attach-hover');
  }, true);
  window.addEventListener('pointerup', () => {
    dropped = carried && hover ? hover.dataset.uid : null;
    requestAnimationFrame(clear);
  }, true);
  window.addEventListener('pointercancel', () => { dropped = null; clear(); }, true);
  return { take: () => { const uid = dropped; dropped = null; return uid; } };
}
