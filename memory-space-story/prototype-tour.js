(() => {
  // Local file documents may report an opaque message origin in an offline copy.
  function localOrigin(origin) {
    return origin === location.origin || (location.protocol === 'file:' && origin === 'null');
  }
  const films = window.MemorySubpageVideo;
  const root = document.documentElement;
  const embedded = window.parent !== window;
  root.classList.toggle('embedded', embedded);
  const storyLink = document.querySelector('[data-standalone-return]');
  if (storyLink) storyLink.hidden = embedded;
  const slides = [...document.querySelectorAll('[data-tour-step]')];
  const buttons = [...document.querySelectorAll('[data-tour-select]')];
  if (!slides.length) return;
  const parentOrigin = location.protocol === 'file:' ? '*' : location.origin;
  function notify(action, value) {
    if (embedded) parent.postMessage({channel:'memory-space-tour',action,value}, parentOrigin);
  }
  function show(index) {
    if (!Number.isInteger(index) || !slides[index]) return;
    slides.forEach((slide,i) => {
      slide.hidden = i !== index;
      if (slide.hidden) slide.querySelectorAll('video').forEach(video => video.pause());
    });
    const nearby = [];
    const order = [index + 1, index + 2, index - 1];
    for (const step of order) {
      for (const video of slides[step]?.querySelectorAll('video') || []) nearby.push(films.source(video));
    }
    for (const video of slides[index].querySelectorAll('video')) {
      films.prepare(video);
      // The visible film waits for the visitor to press its native Play button.
      nearby.unshift(films.source(video));
    }
    window.MemoryVideoPreload?.schedule(nearby);
    buttons.forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.tourSelect) === index)));
    notify('step', index);
  }
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-tour-select], [data-tour-go]');
    if (!target) return;
    e.preventDefault();
    show(Number(target.dataset.tourSelect ?? target.dataset.tourGo));
    if (target.hasAttribute('data-tour-go')) buttons.find(b => b.getAttribute('aria-pressed') === 'true')?.focus({preventScroll:true});
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.fullscreenElement) {
      e.preventDefault();notify('leave');return;
    }
    const button = e.target.closest('[data-tour-select]');
    if (button && ['ArrowRight','ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      const next = Math.max(0,Math.min(slides.length-1,Number(button.dataset.tourSelect)+(e.key==='ArrowRight'?1:-1)));
      show(next);buttons.find(b=>Number(b.dataset.tourSelect)===next)?.focus({preventScroll:true});
    }
  });
  addEventListener('message',e=>{
    if (e.source===parent && localOrigin(e.origin) && e.data?.channel==='memory-space-tour' && e.data.action==='pause') {
      document.querySelectorAll('video').forEach(video=>video.pause());
    }
  });
  show(Number(location.hash.slice(1)) || 0);
})();
