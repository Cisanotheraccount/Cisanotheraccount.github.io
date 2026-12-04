(() => {
  const exposures = Array.from(document.querySelectorAll('.exposure'));
  const frames = Array.from(document.querySelectorAll('.frame'));
  const announcer = document.querySelector('.announcer');
  let activeIndex = -1;

  function syncSelection() {
    const requested = exposures.findIndex(exposure => '#' + exposure.id === location.hash);
    const selected = requested < 0 ? 0 : requested;
    if (selected === activeIndex) return;

    exposures.forEach((exposure, index) => {
      exposure.toggleAttribute('data-selected', index === selected);
      if (index === selected) frames[index].setAttribute('aria-current', 'true');
      else frames[index].removeAttribute('aria-current');
    });
    if (activeIndex >= 0) {
      const place = exposures[selected].querySelector('h1').textContent;
      announcer.textContent = place + ', photograph ' + (selected + 1) + ' of ' + exposures.length;
    }
    activeIndex = selected;
  }

  function select(index) {
    const wrappedIndex = (index + exposures.length) % exposures.length;
    location.hash = exposures[wrappedIndex].id;
    syncSelection();
  }

  syncSelection();
  document.documentElement.classList.add('has-viewer');
  window.addEventListener('hashchange', syncSelection);
  frames.forEach((frame, index) => frame.addEventListener('click', event => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    select(index);
  }));
  document.querySelector('.previous').addEventListener('click', () => select(activeIndex - 1));
  document.querySelector('.next').addEventListener('click', () => select(activeIndex + 1));
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const destination = {
      ArrowLeft: activeIndex - 1,
      ArrowRight: activeIndex + 1,
      Home: 0,
      End: exposures.length - 1,
    }[event.key];
    if (destination === undefined) return;
    event.preventDefault();
    select(destination);
  });

  const stage = document.querySelector('.photographs');
  let startTouch = null;
  stage.addEventListener('touchstart', event => {
    startTouch = event.touches.length === 1 && !event.target.closest('a') ? event.touches[0] : null;
  }, { passive: true });
  stage.addEventListener('touchcancel', () => { startTouch = null; }, { passive: true });
  stage.addEventListener('touchend', event => {
    const first = startTouch;
    startTouch = null;
    const last = event.changedTouches[0];
    if (!first || !last || first.identifier !== last.identifier || event.touches.length) return;
    const dx = last.clientX - first.clientX;
    const dy = last.clientY - first.clientY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) select(activeIndex + (dx > 0 ? -1 : 1));
  }, { passive: true });

})();
