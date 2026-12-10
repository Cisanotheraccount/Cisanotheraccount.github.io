(() => {
  function initialize() {
    const scenes = [...document.querySelectorAll('.scene[id]')];
    if (!scenes.length) return;

    const root = document.documentElement;
    const body = document.body;
    const present = document.getElementById('present');
    const previous = document.getElementById('prev');
    const next = document.getElementById('next');
    const exit = document.getElementById('exit');
    const notesToggle = document.getElementById('notesToggle');
    const notes = document.getElementById('presentNotes');
    const indicators = document.querySelectorAll('.indicator');
    const jumps = [...document.querySelectorAll('[data-jump]')];
    const params = new URLSearchParams(location.search);
    const classroom = false;

    body.classList.toggle('is-classroom', classroom);
    for (const element of document.querySelectorAll('.classroom-only')) {
      element.hidden = !classroom;
    }
    for (const link of document.querySelectorAll('[data-local-href]')) {
      if (classroom) link.setAttribute('href', link.dataset.localHref);
      else link.removeAttribute('href');
    }

    let index = -1;
    let presenting = false;
    let showNotes = false;
    let ownsFullscreen = false;
    let requestedFullscreen = false;
    let scrollFrame = 0;
    let mediaRevision = 0;
    let openingFragment = false;

    function indexOfHash(hash) {
      try {
        const id = decodeURIComponent(hash.replace(/^#/, ''));
        return scenes.findIndex(scene => scene.id === id);
      } catch {
        return -1;
      }
    }

    function jumpTarget(link) {
      return indexOfHash(link.dataset.jump || link.hash || '');
    }

    function readingIndex() {
      if (window.MemoryActReader) return window.MemoryActReader.index();
      const marker = Math.min(innerHeight * 0.35, 320);
      let current = 0;
      for (let i = 1; i < scenes.length; i++) {
        if (scenes[i].getBoundingClientRect().top > marker) break;
        current = i;
      }
      if (Math.ceil(scrollY + innerHeight) >= root.scrollHeight - 1) return scenes.length - 1;
      return current;
    }

    function recordLocation() {
      const url = new URL(location.href);
      // A fragment on the cover makes browsers scroll past the site header after loading.
      url.hash = index === 0 && !presenting ? '' : scenes[index].id;
      if (presenting) url.searchParams.set('present', '1');
      else url.searchParams.delete('present');
      if (url.href !== location.href) history.replaceState(history.state, '', url);
    }

    function syncNotes() {
      notesToggle?.setAttribute('aria-pressed', String(showNotes));
      if (!notes) return;
      const cue = scenes[index]?.querySelector('template.cue');
      notes.replaceChildren();
      if (cue) notes.append(cue.content.cloneNode(true));
      notes.hidden = !(presenting && showNotes && cue);
    }

    function prepareVideo(video) {
      let changed = false;
      for (const source of [video, ...video.querySelectorAll('source[data-src]')]) {
        if (!source.dataset.src || source.getAttribute('src')) continue;
        source.setAttribute('src', source.dataset.src);
        changed = true;
      }
      if (changed) video.load();
      video.playsInline = true;
      video.controls = true;
    }

    function syncMedia() {
      const revision = ++mediaRevision;
      const scene = scenes[index];
      for (const video of document.querySelectorAll('.scene video')) {
        if (!scene.contains(video) || video.closest('[hidden]')) {
          video.pause();
          continue;
        }
        if (!presenting && window.MemoryActReader) {
          if (video.closest('.wide-film, .house-switch')) video.pause();
          continue;
        }
        // The presenter selects and prepares only the active Beyond the frame clip.
        if (presenting && scene.id === 'beyond' && window.MemoryPresentMedia) continue;
        prepareVideo(video);
        if (!presenting || !video.hasAttribute('data-autoplay')) {
          video.pause();
          continue;
        }
        void playSceneFilm(video, revision);
      }
    }

    async function playSceneFilm(video, revision) {
      const recording = video.dataset.recording;
      if (recording) {
        const url = await window.MemoryVideoPreload.forPlayback(recording);
        if (revision !== mediaRevision || !presenting) return;
        if (url !== recording && video.getAttribute('src') !== url) video.src = url;
      }
      if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      video.muted = true;
      video.currentTime = 0;
      video.play().catch(() => {}); // Native controls also allow manual playback.
    }

    function preloadNearbyFilms() {
      const recordings = [];
      for (const scene of scenes.slice(index, index + 3)) {
        if (scene.dataset.tourRecording) recordings.push(scene.dataset.tourRecording);
        for (const video of scene.querySelectorAll('video')) {
          const src = video.dataset.recording || video.getAttribute('src');
          if (src && !src.startsWith('blob:')) recordings.push(src);
        }
      }
      window.MemoryVideoPreload.schedule(recordings);
    }

    function selectScene(target, force = false) {
      if (target < 0 || target >= scenes.length || (!force && target === index)) return;
      index = target;
      const active = scenes[index];
      scenes.forEach(scene => scene.classList.toggle('is-active', scene === active));
      for (const link of jumps) {
        if (jumpTarget(link) === index) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      }
      const pad = value => String(value).padStart(2, '0');
      for (const indicator of indicators) indicator.textContent = pad(index + 1) + ' / ' + pad(scenes.length);
      if (previous) previous.disabled = index === 0;
      if (next) next.disabled = index === scenes.length - 1;
      syncNotes();
      recordLocation();
      syncMedia();
      preloadNearbyFilms();
      document.dispatchEvent(new CustomEvent('memoryscene', {
        bubbles: true, detail: { id: active.id, index, presenting }
      }));
    }

    function scrollToScene(target) {
      if (window.MemoryActReader) return window.MemoryActReader.scrollTo(scenes[target]);
      if (target === 0) window.scrollTo({ top: 0, behavior: 'instant' });
      else scenes[target].scrollIntoView({ behavior: 'instant', block: 'start' });
    }

    function jumpTo(target) {
      if (target < 0 || target >= scenes.length) return;
      selectScene(target);
      if (!presenting) scrollToScene(target);
    }

    function move(direction) {
      if (presenting && window.MemoryPresentMedia?.advance(direction)) return;
      jumpTo(index + direction);
    }

    function enter(requestFullscreen) {
      if (presenting) return;
      const target = index < 0 ? 0 : index;
      presenting = true;
      body.classList.add('is-presenting');
      for (const control of document.querySelectorAll('[data-view]')) {
        const choice = control.closest('[data-state]');
        control.setAttribute('aria-pressed', String(choice?.dataset.state === control.dataset.view));
      }
      selectScene(target, true);
      if (requestFullscreen) {
        if (!scenes[target].hasAttribute('tabindex')) scenes[target].tabIndex = -1;
        scenes[target].focus({ preventScroll: true });
      }
      if (!requestFullscreen || !root.requestFullscreen || document.fullscreenElement) return;
      requestedFullscreen = true;
      root.requestFullscreen().then(() => {
        if (presenting) ownsFullscreen = document.fullscreenElement === root;
        else if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
      }).catch(() => {}).finally(() => { requestedFullscreen = false; });
    }

    function leave() {
      if (!presenting) return;
      presenting = false;
      body.classList.remove('is-presenting');
      showNotes = false;
      const exitBrowserFullscreen = ownsFullscreen && document.fullscreenElement === root;
      ownsFullscreen = false;
      if (exitBrowserFullscreen) document.exitFullscreen().catch(() => {});
      const current = index;
      selectScene(current, true);
      scrollToScene(current);
      present?.focus({ preventScroll: true });
    }

    // Opening the album can end native fullscreen in Safari. Keep the current slide
    // available when the presenter returns from the new tab.
    document.addEventListener('click', event => {
      if (presenting && ownsFullscreen && event.target.closest?.('a.album-launch')) {
        ownsFullscreen = false;
        if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
      }
    });

    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === root && requestedFullscreen && presenting) ownsFullscreen = true;
      if (!document.fullscreenElement && ownsFullscreen) leave();
    });

    present?.addEventListener('click', () => enter(true));
    previous?.addEventListener('click', () => move(-1));
    next?.addEventListener('click', () => move(1));
    exit?.addEventListener('click', leave);
    notesToggle?.addEventListener('click', () => { showNotes = !showNotes; syncNotes(); });
    for (const link of jumps) {
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = jumpTarget(link);
        if (target < 0) return;
        event.preventDefault();
        if (!presenting && target !== index) {
          const destination = new URL(location.href);
          destination.hash = target === 0 ? '' : scenes[target].id;
          history.pushState(null, '', destination);
        }
        // A tap can beat WebKit's first native fragment scroll on a slow load.
        if (!presenting && document.readyState !== 'complete') openReadingFragment(target);
        else jumpTo(target);
        if (link.classList.contains('skip')) scenes[target].focus({preventScroll:true});
      });
    }

    for (const container of document.querySelectorAll('[data-compare]')) {
      const buttons = [...container.querySelectorAll('button[data-view]')];
      if (!buttons.length) continue;
      function choose(value) {
        container.dataset.state = value;
        for (const button of buttons) {
          const selected = button.dataset.view === value;
          button.setAttribute('aria-pressed', String(selected));
          container.querySelector('.compare-' + button.dataset.view)?.setAttribute('aria-hidden', String(!selected));
        }
      }
      const initial = container.dataset.state || buttons.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.view;
      choose(buttons.some(b => b.dataset.view === initial) ? initial : 'archive');
      for (const button of buttons) button.addEventListener('click', () => choose(button.dataset.view));
    }

    window.addEventListener('hashchange', () => {
      const target = location.hash ? indexOfHash(location.hash) : 0;
      if (target < 0) return;
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
      jumpTo(target);
    });
    function followScroll() {
      if (presenting || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        if (!presenting && !openingFragment) selectScene(readingIndex());
      });
    }
    window.addEventListener('scroll', followScroll, { passive: true });
    window.addEventListener('resize', followScroll);

    function startFromShortcut(event) {
      if (presenting || event.defaultPrevented || event.repeat || event.isComposing ||
          !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
          event.key.toLowerCase() !== 'p') return;
      const origin = event.target;
      if (origin?.isContentEditable || origin?.closest?.('input, textarea, select, [role="textbox"], dialog[open]') ||
          document.querySelector('dialog[open]') || document.fullscreenElement) return;
      event.preventDefault();
      enter(true);
    }
    document.addEventListener('keydown', startFromShortcut);
    // Key events stay inside the document that has focus, including an inline gallery.
    document.addEventListener('load', event => {
      const frame = event.target;
      if (!frame.matches?.('iframe.workspace-guide') || location.protocol === 'file:' ||
          new URL(frame.src, location.href).origin !== location.origin) return;
      frame.contentDocument?.addEventListener('keydown', startFromShortcut);
    }, true);
    document.addEventListener('keydown', event => {
      if (!presenting || event.defaultPrevented || event.isComposing ||
          event.ctrlKey || event.metaKey || event.altKey) return;
      const origin = event.target instanceof Element ? event.target : null;
      if (origin?.isContentEditable || origin?.closest('input, textarea, select, iframe, video, [role="textbox"]')) return;
      if (document.fullscreenElement && document.fullscreenElement !== root) return;
      if (event.key === 'Escape') { event.preventDefault(); leave(); return; }
      if ((event.key === ' ' || event.code === 'Space') && origin?.closest('button, a[href]') &&
          origin.getClientRects().length) return;
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        const target = event.key === 'Home' ? 0 : scenes.length - 1;
        if (target === index) window.MemoryPresentMedia?.firstView();
        else jumpTo(target);
        return;
      }
      const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1,
        ' ': event.shiftKey ? -1 : 1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      move(direction);
    });

    function openReadingFragment(target) {
      // Native anchor scrolling and font layout can both finish after the first jump.
      // Keep the requested chapter until that first layout settles or the reader acts.
      const controller = new AbortController();
      function release() {
        openingFragment = false;
        controller.abort();
      }
      openingFragment = true;
      for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'click', 'hashchange', 'popstate', 'pagehide']) {
        window.addEventListener(event, release, {capture: true, passive: true, signal: controller.signal});
      }
      jumpTo(target);
      const shown = document.readyState === 'complete' ? Promise.resolve() :
        new Promise(resolve => window.addEventListener('pageshow', resolve, {once: true}));
      Promise.all([shown, document.fonts?.ready]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (controller.signal.aborted) return;
        scrollToScene(target);
        release();
      })));
    }
    window.addEventListener('pageshow', () => { if (index >= 0) preloadNearbyFilms(); });
    const deepLink = indexOfHash(location.hash);
    if (params.get('present') === '1') {
      index = deepLink < 0 ? 0 : deepLink;
      enter(false);
    } else {
      if (deepLink >= 0) openReadingFragment(deepLink);
      else selectScene(readingIndex());
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
})();
