(() => {
  const root = document.documentElement;
  const shots = [...document.querySelectorAll('[data-motion]')];
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const closing = document.getElementById('again');
  const album = closing.querySelector('.album');
  const linked = CSS.supports('animation-timeline: view(block)') &&
    CSS.supports('view-timeline-name: --route') &&
    CSS.supports('animation-range: entry 0% cover 38%');
  let observer;
  let albumObserver;

  function showAlbumInReader() {
    if (!albumObserver || document.body.classList.contains('is-presenting')) return;
    const {top, height} = album.getBoundingClientRect();
    // Arm the stack below the fold. Once the reader reaches the photographs,
    // let the whole sequence finish even if they stop scrolling.
    if (top >= innerHeight) closing.dataset.albumState = 'stacked';
    else if (top <= innerHeight - height * .18) closing.dataset.albumState = 'opening';
  }

  function configureAlbum() {
    albumObserver?.disconnect();
    albumObserver = null;
    delete closing.dataset.albumState;
    if (preference.matches) return;
    if ('IntersectionObserver' in window) {
      albumObserver = new IntersectionObserver(showAlbumInReader, {threshold: [0, .18]});
      albumObserver.observe(album);
    }
    if (document.body.classList.contains('is-presenting')) {
      if (closing.classList.contains('is-active')) closing.dataset.albumState = 'opening';
    } else showAlbumInReader();
  }

  let wasPresenting = false;
  document.addEventListener('memoryscene', ({detail}) => {
    if (preference.matches) return;
    if (detail.presenting) {
      if (detail.id === closing.id) {
        // Entering Present from the closing page starts a fresh album reveal.
        delete closing.dataset.albumState;
        void album.offsetWidth;
        closing.dataset.albumState = 'opening';
      } else delete closing.dataset.albumState;
    } else if (wasPresenting) {
      delete closing.dataset.albumState;
      requestAnimationFrame(showAlbumInReader);
    }
    wasPresenting = detail.presenting;
  });

  function configure() {
    configureAlbum();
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
