(() => {
  const root = document.documentElement;
  const shots = [...document.querySelectorAll('[data-motion]')];
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const linked = CSS.supports('animation-timeline: view(block)') &&
    CSS.supports('view-timeline-name: --route') &&
    CSS.supports('animation-range: entry 0% cover 38%');
  let observer;

  function configure() {
    observer?.disconnect();
    for (const shot of shots) shot.removeAttribute('data-arriving');
    delete root.dataset.readerMotion;
    if (preference.matches) return;
    if (linked) {
      root.dataset.readerMotion = 'scroll';
      return;
    }
    if (!('IntersectionObserver' in window)) return;
    root.dataset.readerMotion = 'entry';
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || document.body.classList.contains('is-presenting')) continue;
        const shot = entry.target;
        shot.setAttribute('data-arriving', '');
        observer.unobserve(shot);
      }
    });
    for (const shot of shots) {
      if (shot.dataset.motion !== 'window') observer.observe(shot);
    }
  }

  // A reader may press Play or switch the comparison before its scroll reveal finishes.
  const film = document.querySelector('[data-motion="surroundings"]');
  film.querySelector('video').addEventListener('play', () => film.setAttribute('data-settled', ''));
  const compare = document.querySelector('[data-compare]');
  compare.addEventListener('click', event => {
    if (event.target.closest('[data-view]')) {
      compare.querySelector('[data-motion="register"]').setAttribute('data-settled', '');
    }
  });

  function finishEntrance(event) {
    if (event.target.hasAttribute('data-arriving')) event.target.removeAttribute('data-arriving');
  }
  document.addEventListener('animationend', finishEntrance);
  document.addEventListener('animationcancel', finishEntrance);
  if (preference.addEventListener) preference.addEventListener('change', configure);
  else preference.addListener(configure);
  configure();
})();
