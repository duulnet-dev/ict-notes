/* 끌어서 순서 바꾸기 (마우스·손가락·펜 모두). 손잡이(.handle)를 잡고 끌면 됩니다.
   container 안의 [data-sort-id] 항목 순서가 바뀌면 onEnd(ids)를 부릅니다. */
(function () {
  function sortable(container, onEnd) {
    if (!container) return;
    container.addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('.handle');
      if (!handle || !container.contains(handle)) return;
      const item = handle.closest('[data-sort-id]');
      if (!item || item.parentElement !== container) return;
      e.preventDefault();
      const startOrder = ids();
      item.classList.add('dragging');
      handle.setPointerCapture && handle.setPointerCapture(e.pointerId);

      function ids() { return Array.from(container.children).filter((c) => c.dataset && c.dataset.sortId).map((c) => c.dataset.sortId); }
      function move(ev) {
        const items = Array.from(container.children).filter((c) => c.dataset && c.dataset.sortId && c !== item);
        let target = null; let before = true;
        for (const it of items) {
          const r = it.getBoundingClientRect();
          if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
            target = it;
            const grid = getComputedStyle(container).display === 'grid';
            before = grid ? ev.clientX < r.left + r.width / 2 : ev.clientY < r.top + r.height / 2;
            break;
          }
        }
        if (target) container.insertBefore(item, before ? target : target.nextSibling);
      }
      function up() {
        item.classList.remove('dragging');
        handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
        const now = ids();
        if (now.join() !== startOrder.join()) onEnd(now);
      }
      handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
    });
  }
  // 키보드로도 순서 변경: 손잡이에 초점을 두고 위/아래 화살표
  function keyboardSort(container, onEnd) {
    if (!container) return;
    container.addEventListener('keydown', (e) => {
      const handle = e.target.closest('.handle'); if (!handle) return;
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const item = handle.closest('[data-sort-id]'); e.preventDefault();
      const up = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
      const sib = up ? item.previousElementSibling : item.nextElementSibling;
      if (!sib || !sib.dataset.sortId) return;
      container.insertBefore(item, up ? sib : sib.nextSibling);
      handle.focus();
      onEnd(Array.from(container.children).filter((c) => c.dataset && c.dataset.sortId).map((c) => c.dataset.sortId));
    });
  }
  window.Sortable = (c, fn) => { sortable(c, fn); keyboardSort(c, fn); };
})();
