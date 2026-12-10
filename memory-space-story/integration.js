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
  const chapters = document.getElementById('contents');
  chapters.addEventListener('click', event => {
    if (event.target.closest('a')) chapters.open = false;
  });
  document.addEventListener('click', event => {
    if (!chapters.contains(event.target)) chapters.open = false;
  });
})();
