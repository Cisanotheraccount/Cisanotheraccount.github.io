(() => {
  const scenes = [...document.querySelectorAll('.scene[id]')];
  const previous = document.getElementById('prev');
  const next = document.getElementById('next');
  const indicator = document.querySelector('.present-controls .indicator');
  if (!previous || !next || !indicator) return;

  const views = {
    'first-apartment': ['Photograph', 'Original film'],
    beyond: ['Apartment walkthrough', 'Headset recording'],
    'for-later': ['Archival photograph', 'Current photograph'],
    remember: ['Spoken memory', 'Remembered plan'],
    doorway: ['First entrance', 'Revised entrance', 'Workspace'],
    'turn-left': ['Entrance', 'Partition', 'Balcony', 'Bathtub', 'Camera recording']
  };
  const angles = ['entry', 'left', 'living', 'tub'];
  const coverFilm = document.getElementById('original-film');
  const playCover = document.getElementById('play-original');
  const turn = document.querySelector('[data-turn]');
  const beyondFilms = [...document.querySelectorAll('#beyond > .wide-film video')];
  let filmSelection = 0;
  let scene = null;
  let view = 0;
  let steppingBack = false;
  let photoWipe;
  let wipeFraction = 0;

  function setPhotoWipe(fraction, animate) {
    const element = scene.querySelector('.date-pair > .photo-wipe');
    if (!photoWipe && element && window.MemoryPhotoWipe) {
      photoWipe = window.MemoryPhotoWipe.connect(element, value => {
        if (scene?.id !== 'for-later') return;
        wipeFraction = value;
        view = value >= 1 ? 1 : 0;
        updateControls();
      });
    }
    wipeFraction = fraction;
    photoWipe?.set(fraction, animate);
  }

  function updateControls() {
    if (!scene) return;
    const position = scenes.indexOf(scene);
    const names = views[scene.id] || [];
    const comparing = scene.id === 'for-later' && wipeFraction > 0 && wipeFraction < 1;
    const hasPreviousView = comparing || view > 0;
    const hasNextView = comparing || view + 1 < names.length;
    scene.dataset.presentView = String(view);
    previous.disabled = !hasPreviousView && position === 0;
    next.disabled = !hasNextView && position === scenes.length - 1;
    previous.textContent = '←';
    previous.setAttribute('aria-label', hasPreviousView ? 'Previous view' : 'Previous scene');
    previous.title = previous.getAttribute('aria-label');
    next.textContent = hasNextView ? 'Next view' : 'Next scene';
    next.setAttribute('aria-label', hasNextView ? 'Next view · ' + names[view + 1] : 'Next scene');
    next.title = next.getAttribute('aria-label');
    const sceneLabel = 'Scene ' + (position + 1) + '/' + scenes.length;
    indicator.replaceChildren(document.createTextNode(sceneLabel));
    const label = names[view];
    if (label) {
      const detail = document.createElement('small');
      detail.textContent = comparing ? 'Then and now' : (view + 1) + '/' + names.length + ' · ' + label;
      indicator.append(detail);
    }
    indicator.setAttribute('aria-label', comparing ? sceneLabel + ', comparing the two photographs' :
      label ? sceneLabel + ', view ' + (view + 1) + ' of ' + names.length + ', ' + label : sceneLabel);
  }

  function showCoverFilm(show) {
    if (show && coverFilm.hidden) playCover.click();
    if (!show) {
      coverFilm.pause();
      coverFilm.hidden = true;
      coverFilm.previousElementSibling.hidden = false;
      playCover.hidden = false;
    }
  }

  async function selectBeyondFilm(index, withinScene) {
    const selection = ++filmSelection;
    const film = beyondFilms[index];
    beyondFilms.forEach(other => {
      other.closest('figure').hidden = other !== film;
      other.pause();
    });
    const recording = film.dataset.recording;
    const url = await (window.MemoryRecordingURL?.(recording) || recording);
    if (selection !== filmSelection || scene?.id !== 'beyond' || view !== index) return;
    // A range-capable host streams the existing source. A full-file response
    // needs the same seekable blob used by the reading gallery.
    if (url !== recording && film.getAttribute('src') !== url) film.src = url;
    film.currentTime = 0;
    if (!document.hidden && (withinScene || !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      film.play().catch(() => {});
    }
  }

  function showView(target, withinScene = false) {
    if (!scene) return;
    view = target;
    if (scene.id === 'for-later') setPhotoWipe(view, withinScene);
    if (scene.id === 'first-apartment') showCoverFilm(view === 1);
    if (scene.id === 'beyond') void selectBeyondFilm(view, withinScene);
    if (scene.id === 'doorway') {
      const choices = ['[data-entrance-proof]', '[data-revised-proof]', '[data-show-tour]'];
      const revised = scene.querySelector('.revised-entrance');
      revised.hidden = view !== 1;
      scene.querySelector('.house-frame > img:first-child').hidden = view === 1;
      scene.querySelector('[data-house-caption]').textContent = view === 1
        ? 'Revised entrance candidate · solid wall beside the front door' : 'First entrance candidate · living room too small';
      scene.querySelector(choices[view])?.click();
    }
    if (scene.id === 'turn-left') {
      if (view < angles.length) turn.querySelector('[data-angle="' + angles[view] + '"]')?.click();
      else if (!turn.hasAttribute('data-inspecting')) turn.querySelector('.inspection-toggle')?.click();
    }
    updateControls();
  }

  function select(active) {
    const old = scene;
    if (old === active && active) return;
    scene = active;
    if (old?.id === 'first-apartment' && old !== active) showCoverFilm(false);
    if (old?.id === 'beyond') {
      for (const film of beyondFilms) {film.pause();film.closest('figure').hidden = false;}
    }
    if (active) {
      const finalView = (views[active.id]?.length || 1) - 1;
      showView(steppingBack ? finalView : 0);
    } else {
      // The reading controls keep their own state after exiting the projector.
      for (const el of scenes) delete el.dataset.presentView;
      indicator.setAttribute('aria-label', 'Scene');
    }
    steppingBack = false;
  }

  window.MemoryPresentMedia = {
    advance(direction) {
      if (!scene) return false;
      if (scene.id === 'for-later' && wipeFraction > 0 && wipeFraction < 1) {
        showView(direction > 0 ? 1 : 0, true);
        return true;
      }
      const target = view + direction;
      if (target >= 0 && target < (views[scene.id]?.length || 1)) {
        showView(target, true);
        return true;
      }
      steppingBack = direction < 0 && scenes.indexOf(scene) > 0;
      return false;
    },
    firstView() { showView(0); }
  };

  // A local control and a presenter arrow select the same evidence.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('button');
    if (!scene || !button || !scene.contains(button)) return;
    if (button === playCover) view = 1;
    else if (button.hasAttribute('data-entrance-proof')) view = 0;
    else if (button.hasAttribute('data-revised-proof')) view = 1;
    else if (button.hasAttribute('data-show-tour') && scene.id === 'doorway') view = 2;
    else return;
    updateControls();
  });
  if (turn) new MutationObserver(() => {
    if (scene?.id !== 'turn-left') return;
    const at = turn.hasAttribute('data-inspecting') ? angles.length : angles.indexOf(turn.dataset.state);
    if (at >= 0 && view !== at) { view = at; updateControls(); }
  }).observe(turn, {attributes: true, attributeFilter: ['data-state', 'data-inspecting']});

  // Hold the natural last frame until the speaker advances. Replay remains a native control.
  coverFilm?.addEventListener('ended', () => {
    if (scene?.id !== 'first-apartment' || view !== 1) return;
    coverFilm.hidden = false;
    coverFilm.previousElementSibling.hidden = true;
    playCover.hidden = true;
  });
  document.addEventListener('memoryscene', ({ detail }) => {
    select(detail.presenting ? document.getElementById(detail.id) : null);
  });
  // Let a focused slider keep its arrow keys. Escape still leaves the deck.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey || scene?.id !== 'for-later' ||
        !event.target.matches?.('.photo-wipe input[type="range"]')) return;
    const exit = document.getElementById('exit');
    if (exit) {
      event.preventDefault();
      exit.click();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && scene?.id === 'beyond') beyondFilms.forEach(film => film.pause());
  });
  if (document.body.classList.contains('is-presenting')) select(document.querySelector('.scene.is-active'));
})();
