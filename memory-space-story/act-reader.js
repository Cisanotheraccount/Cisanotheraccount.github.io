(() => {
  const stage = window.MemoryActStage;
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const story = document.getElementById('story');
  const tour = document.getElementById('tour-dialog');
  const chapters = [...story.querySelectorAll('.story-act')].map(act => ({
    act, panel: act.querySelector('.act-sticky'), pages: act.querySelector('.act-pages'), beats: [...act.querySelectorAll('.act-pages > .scene')],
    laterCopy: act.querySelector('#for-later .future-title'),
    link: header.querySelector('[data-chapter-link="' + act.dataset.act + '"]'),
    mounted: false
  }));
  if (!stage || chapters.length !== 3 || chapters.some(c => !c.link || !c.panel || !c.beats.length)) return;
  const home = chapters.find(chapter => chapter.act.dataset.act === 'home');
  const scenes = [...story.querySelectorAll('.scene[id]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let headerHeight = 0;
  let activeFilm = null;
  let scheduled = 0;
  let readingWidth = innerWidth;
  let readingPosition;

  function measureHeader() {
    const height = header.offsetHeight;
    if (height && height !== headerHeight) {
      headerHeight = height;
      root.style.setProperty('--reader-header', height + 'px');
    }
  }
  function inset(scene) {
    return parseFloat(getComputedStyle(scene).scrollMarginTop) || headerHeight + 8;
  }
  function readingSpan(scene) {
    const pinnedTitle = scene.querySelector('.future-title, .model-reading');
    return Math.max(1, scene.offsetHeight - (pinnedTitle?.offsetHeight || 0));
  }
  function readingStart(scene) {
    return scene === scenes[0] ? 0 : scrollY + scene.getBoundingClientRect().top - inset(scene);
  }
  function selectionStart(scene) {
    const offset = inset(scene);
    return scrollY + scene.getBoundingClientRect().top - offset - (innerHeight - offset) * .34;
  }
  function rememberPosition(scene) {
    readingPosition = {
      scene,
      fraction: (scrollY - readingStart(scene)) / readingSpan(scene),
      atEnd: Math.ceil(scrollY + innerHeight) >= root.scrollHeight - 1
    };
  }
  function restoreAfterReflow() {
    if (readingWidth === innerWidth) return;
    readingWidth = innerWidth;
    if (!readingPosition || document.body.classList.contains('is-presenting')) return;
    measureHeader();
    const {scene, fraction, atEnd} = readingPosition;
    const pos = scenes.indexOf(scene);
    let top = readingStart(scene) + fraction * readingSpan(scene);
    // The phone and wide layouts use different text heights and reading markers.
    // Stay within the same beat so its existing gallery or iframe remains mounted.
    if (pos > 0) top = Math.max(top, selectionStart(scene) + 1);
    if (pos < scenes.length - 1) top = Math.min(top, selectionStart(scenes[pos + 1]) - 1);
    window.scrollTo({top: atEnd ? root.scrollHeight : Math.max(0, top), behavior: 'instant'});
  }
  function index() {
    restoreAfterReflow();
    if (Math.ceil(scrollY + innerHeight) >= root.scrollHeight - 1) return scenes.length - 1;
    let current = 0;
    for (let n = 1; n < scenes.length; n++) {
      const offset = inset(scenes[n]);
      if (scenes[n].getBoundingClientRect().top > offset + (innerHeight - offset) * .34) break;
      current = n;
    }
    return current;
  }
  function scrollToBeat(scene) {
    readingWidth = innerWidth;
    measureHeader();
    window.scrollTo({top: Math.max(0, readingStart(scene)), behavior: 'instant'});
    rememberPosition(scene);
    schedule();
  }
  function chapterProgress({beats, laterCopy}) {
    const offset = inset(beats[0]);
    const tops = beats.map(scene => scene.getBoundingClientRect().top - offset);
    // The final Columbia beat has two photographs under the same heading.
    // Its last stop is where the sticky copy has exhausted its own scroll room.
    if (laterCopy) {
      const travel = beats.at(-1).offsetHeight - laterCopy.offsetHeight;
      tops.push(tops.at(-1) + Math.max(1, travel));
    }
    if (tops[0] >= 0) return 0;
    for (let i = 1; i < tops.length; i++) {
      if (tops[i] > 0) {
        const between = -tops[i - 1] / Math.max(1, tops[i] - tops[i - 1]);
        return (i - 1 + between) / (tops.length - 1);
      }
    }
    return 1;
  }
  function updateToggle(chapter) {
    const {toggle, panel, act} = chapter;
    if (!toggle) return;
    const paused = act.hasAttribute('data-clip-paused');
    const playing = [...panel.querySelectorAll('.act-recorded video')].some(v => !v.paused && !v.ended);
    toggle.hidden = reduced.matches || activeFilm?.chapter === chapter || !(paused || playing);
    toggle.textContent = paused ? 'Resume clip' : 'Pause clip';
  }
  function mount(chapter) {
    if (chapter.mounted) return;
    stage.mount(chapter.act);
    chapter.mounted = true;
    if (chapter.act.dataset.act === 'columbia') return;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'clip-toggle';
    toggle.hidden = true;
    chapter.toggle = toggle;
    toggle.addEventListener('click', () => {
      chapter.act.toggleAttribute('data-clip-paused');
      paint();
    });
    chapter.panel.append(toggle);
    for (const event of ['playing', 'pause', 'ended']) {
      chapter.panel.addEventListener(event, () => updateToggle(chapter), true);
    }
  }
  function paint() {
    scheduled = 0;
    const presenting = document.body.classList.contains('is-presenting');
    if (!presenting) measureHeader();
    const readingScene = presenting ? null : scenes[index()];
    if (readingScene) rememberPosition(readingScene);
    const active = readingScene?.closest('.story-act');
    const updates = chapters.map(chapter => {
      const bounds = chapter.act.getBoundingClientRect();
      const visible = !presenting && !document.hidden && bounds.bottom > headerHeight && bounds.top < innerHeight;
      const covered = visible && getComputedStyle(chapter.act).display === 'block'
        ? Math.max(0, chapter.panel.getBoundingClientRect().bottom - chapter.pages.getBoundingClientRect().top) : 0;
      return {chapter, visible, covered, progress: visible ? chapterProgress(chapter) : 0};
    });
    for (const {chapter, visible, covered, progress} of updates) {
      if (covered !== chapter.covered) {
        chapter.covered = covered;
        chapter.pages.style.setProperty('--covered-copy', covered + 'px');
      }
      if (!presenting) {
        chapter.link.toggleAttribute('data-current', active === chapter.act);
        if (active === chapter.act) {
          chapter.link.setAttribute('aria-current', 'location');
          chapter.link.style.setProperty('--read-fraction', .16 + .84 * progress);
        } else chapter.link.removeAttribute('aria-current');
      }
      if (!visible || tour.open || activeFilm?.chapter === chapter || chapter.panel.querySelector(':scope > iframe.workspace-guide, .reader-gallery-display:not([hidden])')) {
        if (chapter.mounted) stage.pause(chapter.act);
      } else {
        mount(chapter);
        const intervals = chapter.beats.length - 1 + Number(Boolean(chapter.laterCopy));
        let pose = progress;
        if (chapter === home && chapter.act.hasAttribute('data-entrance-proof-held')) pose = .5;
        else if (chapter.panel.hasAttribute('data-gallery-entrance')) pose = Math.min(.50, pose);
        else if (chapter !== home && reduced.matches) pose = Math.round(progress * intervals) / intervals;
        stage.render(chapter.act, pose);
      }
      if (visible && readingScene?.dataset.readingGallery === 'later' && chapter.laterCopy) {
        const fraction = (scrollY - readingStart(readingScene)) / readingSpan(readingScene);
        window.MemoryReadingGallery?.photoProgress(Math.max(0, Math.min(1, fraction)));
      }
      if (visible && chapter === home && readingScene?.dataset.readingGallery === 'model') {
        const progress = (scrollY - readingStart(readingScene)) / readingSpan(readingScene);
        window.MemoryReadingGallery?.modelProgress(Math.max(0, Math.min(1, progress)));
      }
      updateToggle(chapter);
    }
  }
  function schedule() {
    if (!scheduled) scheduled = requestAnimationFrame(paint);
  }

  const films = {
    original: ['assets/apt-original.mp4', 'assets/apt-original-frame.webp', 'Six-second apartment recording'],
    vision: ['assets/apartment-process.mp4', 'assets/apartment-process-poster.webp', 'Nighttime Workspace · apartment walkthrough'],
    inspection: ['assets/atlas-refined-walk.mp4', 'assets/atlas-refined-entry.webp', 'Refined Atlas model · camera inspection · tub color adjusted · layout unverified']
  };
  function closeFilm(restoreFocus = false) {
    if (!activeFilm) return;
    const {player, wrapper, trigger} = activeFilm;
    activeFilm = null;
    player.pause();
    player.removeAttribute('src');
    player.load();
    wrapper.remove();
    if (restoreFocus) trigger.focus({preventScroll: true});
    schedule();
  }
  function watch(trigger, key) {
    closeFilm();
    const chapter = chapters.find(c => c.act.contains(trigger));
    if (!chapter || !films[key]) return;
    mount(chapter);
    stage.pause(chapter.act);
    const [src, poster, title] = films[key];
    const wrapper = document.createElement('div');
    wrapper.className = 'reading-film';
    wrapper.setAttribute('role', 'group');
    wrapper.setAttribute('aria-label', title);
    const player = document.createElement('video');
    player.controls = true;
    player.playsInline = true;
    player.muted = true;
    player.poster = poster;
    player.setAttribute('aria-label', title);
    const footer = document.createElement('footer');
    const label = document.createElement('span');
    label.textContent = title;
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Return to story';
    back.addEventListener('click', () => closeFilm(true));
    footer.append(label, back);
    wrapper.append(player, footer);
    chapter.panel.append(wrapper);
    activeFilm = {chapter, player, wrapper, trigger};
    back.focus({preventScroll: true});
    Promise.resolve(window.MemoryRecordingURL?.(src) || src).then(url => {
      if (activeFilm?.player !== player) return;
      player.src = url;
      player.play().catch(() => {});
    });
    updateToggle(chapter);
  }
  story.addEventListener('click', event => {
    if (document.body.classList.contains('is-presenting')) return;
    const trigger = event.target.closest('#play-original, [data-act-film]');
    if (!trigger) return;
    event.preventDefault();
    event.stopPropagation();
    watch(trigger, trigger.dataset.actFilm || 'original');
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeFilm && !document.fullscreenElement) {
      event.preventDefault();
      closeFilm(true);
    }
  });
  document.addEventListener('memoryscene', event => {
    if (activeFilm && (event.detail.presenting || !activeFilm.chapter.beats.some(s => s.id === event.detail.id))) closeFilm();
    if (event.detail.presenting) chapters.forEach(c => stage.pause(c.act));
    schedule();
  });
  function scrollToPhoto(fraction, instant = false) {
    const scene = document.getElementById('for-later');
    const top = readingStart(scene) + fraction * readingSpan(scene);
    window.scrollTo({top, behavior: instant || reduced.matches ? 'instant' : 'smooth'});
    schedule();
  }
  function scrollToModelView(fraction) {
    const scene = home.beats.at(-1);
    const top = readingStart(scene) + fraction * readingSpan(scene);
    window.scrollTo({top, behavior: reduced.matches ? 'instant' : 'smooth'});
    schedule();
  }
  window.MemoryActReader = {index, scrollTo: scrollToBeat, scrollToPhoto, scrollToModelView};
  root.dataset.actReader = 'ready';
  measureHeader();
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('pagehide', () => {
    closeFilm();
    chapters.forEach(c => stage.pause(c.act));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) activeFilm?.player.pause();
    paint();
  });
  reduced.addEventListener('change', schedule);
  story.addEventListener('toggle', schedule, true);
  tour.addEventListener('toggle', () => {
    if (tour.open) activeFilm?.player.pause();
    schedule();
  });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(schedule);
    [header, ...chapters.map(c => c.act)].forEach(node => observer.observe(node));
  }
  if (home) {
    const observer = new MutationObserver(schedule);
    observer.observe(home.act, {attributes: true, attributeFilter: ['data-entrance-proof-held']});
    observer.observe(home.panel, {childList: true});
  }
  document.fonts?.ready.then(schedule);
  paint();
})();
