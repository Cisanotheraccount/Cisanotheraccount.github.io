(() => {
  const body = document.body;
  const video = document.querySelector('video');
  const picture = document.querySelector('.picture');
  const status = document.getElementById('status');
  const replay = document.getElementById('replay');
  const retry = document.getElementById('retry');
  const offline = location.protocol === 'file:';
  const recordingText = offline ? 'Recorded album walkthrough' : status.textContent;
  const embedded = parent !== window;
  document.getElementById('story-link').hidden = embedded;

  let album;
  let ready = false;
  let failed = false;
  let waitTimer = 0;
  let finished = false;

  function tellStory(action, value) {
    if (embedded) parent.postMessage({channel:'memory-space-tour', action, value}, offline ? '*' : location.origin);
  }
  function phase(name, label) {
    body.dataset.phase = name;
    status.textContent = label;
    replay.hidden = name === 'recording' || !!video.error;
    retry.hidden = name !== 'unavailable' || offline;
    tellStory('album-state', name === 'preparing' ? 'recording' : name);
  }
  function discardAlbum() {
    clearTimeout(waitTimer);
    album?.remove();
    album = null;
    ready = false;
  }
  function unavailable() {
    failed = true;
    discardAlbum();
    if (finished) {
      body.setAttribute('data-held', '');
      phase('unavailable', offline ? 'Offline walkthrough' : 'The live album could not load.');
    }
  }
  function takeOver() {
    if (!finished || !ready || !album || document.hidden || body.dataset.phase === 'live') return;
    clearTimeout(waitTimer);
    const focusPlayer = document.hasFocus() && (document.activeElement === video || document.activeElement === replay || document.activeElement === retry);
    album.inert = false;
    album.removeAttribute('aria-hidden');
    if (document.fullscreenElement === video) document.exitFullscreen().catch(() => {});
    else if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen?.();
    phase('live', 'Live album · Drag to explore');
    body.removeAttribute('data-held');
    if (focusPlayer) album.focus({preventScroll:true});
  }
  function prepareAlbum() {
    if (offline || failed || album) return;
    album = document.createElement('iframe');
    album.className = 'live-album-frame';
    album.title = 'Interactive Columbia spatial album';
    album.inert = true;
    album.setAttribute('aria-hidden', 'true');
    album.allowFullscreen = true;
    album.src = 'columbia-album/?handoff=1';
    album.addEventListener('error', unavailable, {once:true});
    picture.prepend(album);
  }
  function endWalkthrough() {
    finished = true;
    video.controls = false;
    body.setAttribute('data-held', '');
    if (failed || offline) { unavailable(); return; }
    prepareAlbum();
    if (ready) { takeOver(); return; }
    phase('preparing', 'Opening live album…');
    clearTimeout(waitTimer);
    waitTimer = setTimeout(unavailable, 30000);
  }
  function startWalkthrough() {
    if (finished) {
      discardAlbum();
      finished = failed = false;
      body.removeAttribute('data-held');
      video.controls = true;
      phase('recording', recordingText);
    }
    prepareAlbum();
  }

  addEventListener('message', event => {
    if (!offline && album && event.origin === location.origin && event.source === album.contentWindow && event.data?.channel === 'columbia-album') {
      switch (event.data.type) {
        case 'ready': ready = true; takeOver(); break;
        case 'error': unavailable(); break;
        case 'leave': case 'present':
          if (body.dataset.phase === 'live') tellStory(event.data.type);
          break;
      }
    } else if (event.source === parent && (event.origin === location.origin || (offline && event.origin === 'null')) && event.data?.channel === 'memory-space-tour' && event.data.action === 'pause') {
      video.pause();
    }
  });
  video.addEventListener('playing', startWalkthrough);
  video.addEventListener('ended', endWalkthrough);
  video.addEventListener('error', endWalkthrough);
  replay.addEventListener('click', () => {
    startWalkthrough();
    video.currentTime = 0;
    video.focus({preventScroll:true});
    video.play().catch(() => {});
  });
  retry.addEventListener('click', () => {
    failed = false;
    endWalkthrough();
  });
  addEventListener('keydown', e => {
    if (embedded && e.key === 'Escape' && !document.fullscreenElement) {
      e.preventDefault(); tellStory('leave');
    }
  });
  addEventListener('pagehide', () => video.pause());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause(); else takeOver();
  });
  phase('recording', recordingText);
  if (video.error) endWalkthrough();
  else {
    const autoplay = !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.MemorySubpageVideo.prepare(video, autoplay);
    if (autoplay) video.play().catch(() => {});
  }
})();
