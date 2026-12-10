(() => {
  function connect(element, onUserChange) {
    const range = element.querySelector('input[type="range"]');
    function set(fraction, animate = false) {
      const value = Math.max(0, Math.min(100, fraction * 100));
      element.toggleAttribute('data-animate', animate);
      element.style.setProperty('--reveal', value.toFixed(2) + '%');
      range.value = String(Math.round(value));
      range.setAttribute('aria-valuetext', range.value + '% present-day photograph');
    }
    function change(fraction) {
      set(fraction);
      onUserChange(fraction);
    }
    range.addEventListener('input', () => change(range.valueAsNumber / 100));
    // Let vertical touch gestures scroll the page. A horizontal gesture moves the reveal.
    let pointer;
    function revealAt(clientX) {
      const bounds = element.getBoundingClientRect();
      if (bounds.width) change(Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width)));
    }
    element.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || event.target === range) return;
      pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, dragging: event.pointerType === 'mouse'};
      element.setPointerCapture(pointer.id);
      if (pointer.dragging) revealAt(event.clientX);
    });
    element.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer?.id) return;
      if (!pointer.dragging) {
        const dx = Math.abs(event.clientX - pointer.x), dy = Math.abs(event.clientY - pointer.y);
        if (dy > 5 && dy > dx) { pointer = null; return; }
        if (dx < 5) return;
        pointer.dragging = true;
      }
      revealAt(event.clientX);
    });
    element.addEventListener('pointerup', event => {
      if (event.pointerId === pointer?.id) revealAt(event.clientX);
      pointer = null;
    });
    element.addEventListener('lostpointercapture', () => { pointer = null; });
    element.addEventListener('pointercancel', () => { pointer = null; });
    set(range.valueAsNumber / 100);
    return {set};
  }
  window.MemoryPhotoWipe = {connect};
})();
