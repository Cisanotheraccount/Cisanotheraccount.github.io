(() => {
  const original = document.getElementById('original-film');
  const playOriginal = document.getElementById('play-original');
  const still = original.previousElementSibling;
  function restoreOriginal() {
    original.pause();
    original.hidden = true;
    still.hidden = false;
    playOriginal.hidden = false;
  }
  playOriginal.addEventListener('click', () => {
    original.hidden = false;
    still.hidden = true;
    playOriginal.hidden = true;
    const url = window.MemoryVideoPreload.forNativePlayback(original.dataset.recording);
    if (url.startsWith('blob:') && original.getAttribute('src') !== url) original.src = url;
    original.currentTime = 0;
    original.play().catch(() => { original.controls = true; });
  });
  original.addEventListener('ended', restoreOriginal);
  document.addEventListener('memoryscene', event => {
    if (event.detail.id !== 'first-apartment') restoreOriginal();
  });
  const seekableRecording = window.MemoryRecordingURL;
  const housingNotes = document.querySelector('.house-method');
  const inspection = housingNotes.querySelector('.housing-evidence video');
  housingNotes.addEventListener('toggle', async () => {
    if (!housingNotes.open || inspection.src.startsWith('blob:')) return;
    const url = await seekableRecording(inspection.getAttribute('src'));
    if (!url.startsWith('blob:') || inspection.src === url) return;
    const time = inspection.currentTime;
    const resume = !inspection.paused && !inspection.ended;
    inspection.addEventListener('loadedmetadata', () => {
      inspection.currentTime = time;
      if (resume && housingNotes.open) inspection.play().catch(() => {});
    }, { once: true });
    inspection.src = url;
    inspection.load();
  });
  const turn = document.querySelector('[data-turn]');
  const modelFilm = turn.querySelector('#home-inspection');
  const inspectButton = turn.querySelector('.inspection-toggle');
  let request = 0;

  function showViews() {
    ++request;
    modelFilm.pause();
    modelFilm.hidden = true;
    turn.removeAttribute('data-inspecting');
    inspectButton.textContent = inspectionLabel;
    inspectButton.setAttribute('aria-expanded', 'false');
  }

  const inspectionLabel = inspectButton.textContent;
  inspectButton.addEventListener('click', async () => {
    if (!modelFilm.hidden) {
      showViews();
      return;
    }
    const pending = ++request;
    turn.setAttribute('data-inspecting', '');
    modelFilm.hidden = false;
    inspectButton.textContent = 'Return to views';
    inspectButton.setAttribute('aria-expanded', 'true');
    const url = await seekableRecording(modelFilm.dataset.recording);
    if (pending !== request || document.hidden) return;
    if (modelFilm.getAttribute('src') !== url) modelFilm.src = url;
    modelFilm.currentTime = 0;
    modelFilm.play().catch(() => {}); // Native controls also support manual playback.
  });

  for (const button of turn.querySelectorAll('[data-angle]')) {
    button.addEventListener('click', showViews);
  }
  turn.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modelFilm.hidden && document.fullscreenElement !== modelFilm) {
      event.preventDefault();
      event.stopPropagation();
      showViews();
      inspectButton.focus({ preventScroll: true });
    }
  });
  document.addEventListener('memoryscene', event => {
    if (event.detail.id !== 'turn-left' || !event.detail.presenting) showViews();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) showViews();
  });
  window.addEventListener('pagehide', showViews);
  const chapters = document.getElementById('contents');
  chapters.addEventListener('click', event => {
    if (event.target.closest('a')) chapters.open = false;
  });
  document.addEventListener('click', event => {
    if (!chapters.contains(event.target)) chapters.open = false;
  });
})();
