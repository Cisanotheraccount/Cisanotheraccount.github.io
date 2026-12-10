(() => {
  const originals = new WeakMap();
  const started = new WeakSet();

  function source(video) {
    if (!originals.has(video)) originals.set(video, video.src);
    return originals.get(video);
  }

  function prepare(video, startingPlayback = false) {
    if (started.has(video) || !video.paused || video.currentTime !== 0) return;
    const original = source(video);
    const manager = window.MemoryVideoPreload;
    const preferred = startingPlayback && manager?.forNativePlayback
      ? manager.forNativePlayback(original) : manager?.available(original);
    if (preferred && preferred !== original && video.src !== preferred) video.src = preferred;
  }

  for (const video of document.querySelectorAll('video')) {
    source(video);
    // Choose the ready URL before the native control consumes the user's gesture.
    video.addEventListener('pointerdown', () => prepare(video, true), true);
    video.addEventListener('keydown', () => prepare(video, true), true);
    video.addEventListener('play', () => {
      if (!video.src.startsWith('blob:')) window.MemoryVideoPreload?.forNativePlayback?.(source(video));
      started.add(video);
    }, {once: true});
  }

  window.MemorySubpageVideo = {source, prepare};
})();
