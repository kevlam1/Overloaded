// Drag a small floating window by its title (Kevin, 2026-12-05, log entry 412: "I can't drag the Modify popup despite others can"). The same drag the number box has always had
// (src/number-box.js), shared: a left-button press on the handle (not on a button or field in it) moves the box with the pointer, kept inside the page. The box gets data-moved="1",
// so a page that places the box itself (Modify, next to its card, on every redraw) can leave it where the player put it. The box must be position: fixed or absolute.
export function dragByTitle(box, handle) {
  handle.classList.add('drag-title');
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button, input, select, textarea, a')) return;
    event.preventDefault();
    event.stopPropagation(); // (the press is the window's: the table must not start a rectangle pick under it, which cleared the picked card and closed Modify)
    const at = box.getBoundingClientRect();
    const dx = event.clientX - at.left;
    const dy = event.clientY - at.top;
    handle.setPointerCapture?.(event.pointerId);
    const move = (e) => {
      const room = document.documentElement;
      const size = box.getBoundingClientRect();
      box.style.left = `${Math.max(8, Math.min(e.clientX - dx, room.clientWidth - size.width - 8))}px`;
      box.style.top = `${Math.max(8, Math.min(e.clientY - dy, room.clientHeight - size.height - 8))}px`;
      box.dataset.moved = '1';
    };
    const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
}
