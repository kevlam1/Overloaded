// While an Aura, Equipment or Fortification is carried (Kevin, 2026-12-02), the cards it can go on glow softly, and the one under the pointer glows brighter and
// lifts a little; let go over it and the page attaches the card (shared/attach.mjs). It listens on the window in the capture phase, so it sees the pointer
// before the drag code (frontend/src/board-drag.js) acts on it.
import { canHost } from '../../shared/attach.mjs';

export const HOLD_TO_ATTACH_MS = 1500; // held this long over any other permanent (a land or an artifact that became a creature), it can take the card too (Kevin, 2026-12-02)

// board(): the battlefield element. kindOf(uid): the attach kind of one of my cards, or null. typeOf(uid): the type line of one of my battlefield cards.
// enabled(): false where attaching is off. Returns { take }: take() gives the uid of the card the carried card was let go on (once), or null.
export function mountAttachUi({ board, kindOf, typeOf, enabled = () => true }) {
  let carried = null; // { uid, kind } while an attachable card is carried
  let hover = null; // the card element under the pointer
  let dropped = null;
  let looked = false; // (whether this drag was already looked at)
  let waiting = null; // { element, timer }: a permanent that is not a target, waited on while the pointer stays over it
  let brackets = null; // the four corner marks round the card under the pointer (2026-12-02: they flash slowly while it is there)
  const showBrackets = (element) => {
    if (!element) { brackets?.remove(); brackets = null; return; }
    if (!brackets) { brackets = document.createElement('div'); brackets.className = 'attach-brackets'; brackets.setAttribute('aria-hidden', 'true'); for (const corner of ['tl', 'tr', 'bl', 'br']) { const mark = document.createElement('span'); mark.className = corner; brackets.append(mark); } document.body.append(brackets); }
    const box = element.getBoundingClientRect();
    Object.assign(brackets.style, { left: `${box.left - 7}px`, top: `${box.top - 7}px`, width: `${box.width + 14}px`, height: `${box.height + 14}px` });
  };

  const clear = () => {
    for (const element of document.querySelectorAll('.attach-target, .attach-hover')) element.classList.remove('attach-target', 'attach-hover');
    if (waiting) { clearTimeout(waiting.timer); waiting = null; }
    carried = null; hover = null; looked = false; showBrackets(null);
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
    const stack = document.elementsFromPoint(event.clientX, event.clientY);
    const under = stack.find((element) => element.classList?.contains('attach-target')) ?? null;
    const other = under ? null : stack.find((element) => element.classList?.contains('card') && element.parentElement === board() && !element.classList.contains('dragging') && element.dataset.uid !== carried.uid && !/\b(Instant|Sorcery)\b/.test(typeOf(element.dataset.uid) ?? '')) ?? null;
    if (other !== (waiting?.element ?? null)) {
      if (waiting) clearTimeout(waiting.timer);
      waiting = other ? { element: other, timer: setTimeout(() => { other.classList.add('attach-target'); waiting = null; if (!carried) return; hover?.classList.remove('attach-hover'); hover = other; other.classList.add('attach-hover'); showBrackets(other); }, HOLD_TO_ATTACH_MS) } : null;
    }
    showBrackets(under);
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
