(() => {
  // The public case carries editorial excerpts and two selected entrance views.
  // Layout and control names follow the original Uncaptured workspace.
  const views = {
    2: {
      image: 'assets/home-entry-draft.webp',
      alt: 'Earlier generated entrance with the dining table ahead and a relatively small opening into the living room.',
      imageNote: 'I found that the apartment looked too large and the living room too small.',
      sceneIntro: 'These relationships guided the early entrance candidate.',
      relations: ['The dining room is straight ahead of the front door.', 'The living room is to the left, with a sliding door to the parents’ bedroom.', 'The table’s position is remembered. Its appearance is uncertain.'],
      observations: [
        ['Different', 'Personal review', 'The overall apartment felt too large and the living room too small. I asked to correct the plan before generating another view.']
      ]
    },
    4: {
      image: 'assets/home-v4-entrance.webp',
      alt: 'Revised generated entrance with a solid wall where the incorrectly placed bathroom door had appeared.',
      imageNote: 'The revised image closed the misplaced bathroom doorway. The room proportions and routes still need checking in the model.',
      sceneIntro: 'I confirmed these spatial relationships in the third floor plan.',
      relations: ['The living room and parents’ bedroom have the same length and width. Both open to the side balcony.', 'The kitchen opens directly to the right of the short entrance passage.', 'To reach the bathroom, pass through the short hall, turn left for two steps, then turn left again.'],
      observations: [
        ['Different', 'Model inspection', 'The generated hall extends beyond the remembered entry, and additional doors appear as the camera turns.'],
        ['Uncertain', 'Model inspection', 'The recorded inspection has yet to establish the two left turns into the bathroom.']
      ]
    }
  };
  const find = selector => document.querySelector(selector);
  const panels = [...document.querySelectorAll('[data-view]')];
  const tabs = [...document.querySelectorAll('.step-nav [data-step]')];
  const dialog = find('#case-dialog');
  const content = find('#dialog-content');
  if (parent !== window) {
    const brand = find('.brand');
    brand.removeAttribute('href');
    brand.removeAttribute('aria-label');
  }
  const film = find('#inspection');
  const atlasSets = {
    input: {
      entry: ['Entrance', 'assets/atlas-input-entry.webp', 'From the narrow entrance, the table is ahead. Its shape and the furniture are interpretations.'],
      dining: ['Dining room', 'assets/atlas-input-dining.webp', 'Looking back from the bathroom side, the table runs along the room toward the rear exit.'],
      partition: ['Sliding door', 'assets/atlas-input-partition.webp', 'A frosted sliding door connects the living room and the parents’ bedroom. The bedding is a generated detail.'],
      tub: ['Bathtub', 'assets/atlas-input-tub.webp', 'The tub touches the wall, but its bright turquoise differs from the dark green I remember.']
    },
    model: {
      entry: ['Entrance', 'assets/atlas-refined-entry.webp', 'The camera looks from the entrance toward the dining table inside the rendered model.'],
      living: ['Living room', 'assets/atlas-refined-living.webp', 'Beyond the sofa, the balcony doorway reaches the floor. The sofa and bedding still blend together.'],
      partition: ['Sliding door', 'assets/atlas-refined-partition.webp', 'The camera faces the frosted partition between the living room and bedroom. The sliding-door hardware is still indistinct.'],
      tub: ['Bathtub', 'assets/atlas-refined-tub.webp', 'The viewer darkens the wall-side tub to match the recalled green. This display adjustment preserves the generated geometry.']
    }
  };
  const atlasFilm = find('#atlas-film');
  const processRecord = find('#process');
  const draftEvidence = find('#draft-evidence');
  const draftFilm = find('#draft-film');
  const media = window.MemorySubpageVideo;
  const warmTargets = new Map([
    [find('.atlas-evidence'), atlasFilm],
    [draftEvidence, draftFilm],
    [find('.step-nav'), film]
  ]);
  const nearby = new Set();
  function warmUpcoming() {
    const sources = [];
    for (const [target, video] of warmTargets) {
      if (!nearby.has(target) || target.closest('[hidden]')) continue;
      if (video === draftFilm && !processRecord.open) continue;
      if (video === film && (version !== 4 || !['scene', 'image', 'space'].includes(currentStep))) continue;
      sources.push(media.source(video));
    }
    window.MemoryVideoPreload?.schedule(sources);
  }
  let viewportObserver;
  function observeCase() {
    if (!window.IntersectionObserver) return;
    viewportObserver?.disconnect();
    nearby.clear();
    // IntersectionObserver percentage margins use width; use actual screen heights.
    viewportObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) nearby.add(entry.target); else nearby.delete(entry.target);
      }
      warmUpcoming();
    }, {rootMargin: innerHeight * 1.5 + 'px 0px'});
    for (const target of warmTargets.keys()) viewportObserver.observe(target);
  }
  const pause = () => {film.pause();atlasFilm.pause();draftFilm.pause()};
  let mode = 'input';
  let angle = 'entry';
  let version = 4;
  let currentStep = 'image';

  function study(active) {
    processRecord.open = false;
    draftFilm.pause();
    find('#atlas-study').hidden = !active;
    find('#archive-study').hidden = active;
    find('#history-button').hidden = active;
    for (const link of document.querySelectorAll('[data-study-link]')) {
      if ((link.dataset.studyLink === 'atlas') === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (active) film.pause();
    else atlasFilm.pause();
  }

  function renderAtlas(next, selection = angle, startPlayback = false) {
    study(true);
    mode = Object.hasOwn(atlasSets, next) || next === 'film' ? next : 'input';
    const isFilm = mode === 'film';
    for (const button of document.querySelectorAll('[data-atlas-mode]')) {
      button.disabled = false;
      button.setAttribute('aria-pressed', String(button.dataset.atlasMode === mode));
    }
    const img = find('#atlas-image');
    const caption = find('#atlas-caption');
    const angles = find('#atlas-angles');
    angles.hidden = isFilm;
    img.hidden = isFilm;
    atlasFilm.hidden = !isFilm;
    if (isFilm) {
      caption.textContent = 'Refined model · Automated camera inspection, 33 seconds. The viewer darkens the tub. The kitchen remains blurred. The route has no collision check and I have yet to confirm the layout.';
      media.prepare(atlasFilm, startPlayback);
      if (startPlayback) atlasFilm.play().catch(() => {});
      return;
    }
    atlasFilm.pause();
    const available = atlasSets[mode];
    angle = Object.hasOwn(available, selection) ? selection : 'entry';
    if (angles.dataset.set !== mode) {
      angles.replaceChildren(...Object.entries(available).map(([key, [name]]) => {
        const button = document.createElement('button');
        button.type = 'button';button.dataset.atlasAngle = key;button.textContent = name;
        return button;
      }));
      angles.dataset.set = mode;
    }
    for (const button of angles.children) button.setAttribute('aria-pressed', String(button.dataset.atlasAngle === angle));
    const [,src,description] = available[angle];
    const label = mode === 'input' ? 'Generated input' : 'Refined model render';
    img.src = src;
    img.alt = label + '. ' + description;
    caption.textContent = label + ' · ' + description;
  }

  function locationView() {
    const part = location.hash.slice(1);
    if (part === 'process') {
      renderAtlas('input', 'entry');
      processRecord.open = true;
      requestAnimationFrame(() => {
        if (processRecord.open && location.hash === '#process') {
          processRecord.querySelector('summary').focus({preventScroll:true});
          processRecord.scrollIntoView({block:'start'});
        }
      });
    } else if (!part || part.startsWith('atlas-')) {
      const [, next, selected] = part.split('-');
      renderAtlas(next || 'input', selected || 'entry');
    } else showStep(part);
  }

  function storeAtlasLocation() {
    const hash = '#atlas-' + mode + (mode === 'film' ? '' : '-' + angle);
    try {history.replaceState(null, '', hash)} catch {}
  }

  function showStep(step) {
    study(false);
    if (!tabs.some(tab => tab.dataset.step === step)) step = 'image';
    if (step !== 'space') film.pause();
    currentStep = step;
    for (const pane of panels) pane.hidden = pane.dataset.view !== step;
    if (step === 'space' && version === 4) media.prepare(film);
    warmUpcoming();
    for (const tab of tabs) {
      const current = tab.dataset.step === step;
      tab.classList.toggle('active', current);
      if (current) tab.setAttribute('aria-current', 'step');
      else tab.removeAttribute('aria-current');
    }
  }
  function renderVersion(next) {
    if (!Object.hasOwn(views, next)) return;
    version = Number(next);
    const view = views[version];
    find('#active-version').textContent = version;
    find('#entrance-image').src = view.image;
    find('#entrance-image').alt = view.alt;
    find('#image-caption').textContent = 'Version ' + version + ' · entrance candidate';
    find('#image-note').textContent = view.imageNote;
    find('#scene-intro').textContent = view.sceneIntro;
    find('#scene-relations').replaceChildren(...view.relations.map(relation => {
      const item = document.createElement('li');
      item.textContent = relation;
      return item;
    }));
    find('#space-intro').textContent = version === 4
      ? 'An automated camera turns through the generated draft. Watch the hall and the additional doorways.'
      : 'The shared recording shows the revised model from Version 4.';
    find('#v4-space').hidden = version !== 4;
    find('#v2-space').hidden = version !== 2;
    if (version !== 4) film.pause();
    else if (currentStep === 'space') media.prepare(film);
    warmUpcoming();
  }

  function comparisonColumn(label, initial) {
    const column = document.createElement('div');
    column.className = 'compare-column';
    column.innerHTML = '<label class="field"><span></span><select><option value="2">Version 2</option><option value="4">Version 4</option></select></label><img><div class="compare-labels"><span class="source-tag generated"><span></span>Generated</span></div><p></p>';
    column.querySelector('label span').textContent = label;
    const select = column.querySelector('select');
    function update() {
      const view = views[select.value];
      const image = column.querySelector('img');
      image.src = view.image;
      image.alt = view.alt;
      column.querySelector('p').textContent = view.imageNote;
    }
    select.value = initial;
    select.addEventListener('change', update);
    update();
    return column;
  }

  function openDialog(kind) {
    if (dialog.open) dialog.close();
    film.pause();
    dialog.classList.toggle('feedback-drawer', kind === 'observations');
    dialog.classList.toggle('case-comparison', kind === 'compare');
    content.replaceChildren();
    if (kind === 'compare') {
      find('#dialog-title').textContent = 'Compare versions';
      const grid = document.createElement('div');
      grid.className = 'comparison-grid';
      grid.append(comparisonColumn('Earlier view', '2'), comparisonColumn('Later view', '4'));
      content.append(grid);
    } else if (kind === 'history') {
      find('#dialog-title').textContent = 'Versions & original memory';
      content.innerHTML = '<p class="muted">Versions included in this case.</p><div class="memory-collection"><button type="button" data-version="2"><span><strong>Version 2</strong><small>Early entrance candidate</small></span></button><button type="button" data-version="4"><span><strong>Version 4</strong><small>Entrance after the floor-plan correction</small></span></button></div><div class="history-actions"><button type="button" class="text-button" data-dialog="compare">Compare</button><button type="button" class="text-button" data-step="memory">Original memory</button></div>';
      content.querySelector('[data-version="' + version + '"]').setAttribute('aria-current', 'true');
    } else {
      find('#dialog-title').textContent = 'What do you notice?';
      const notes = views[version].observations;
      content.innerHTML = '<div class="observations"><div class="mini-heading"><h3></h3></div><p class="muted">Selected review notes, paraphrased for this case.</p></div>';
      content.querySelector('h3').textContent = 'Version ' + version + ' observations';
      for (const [kind, source, text] of notes) {
        const item = document.createElement('div');
        item.className = 'observation';
        item.innerHTML = '<span class="observation-label"></span><p></p>';
        item.querySelector('span').textContent = kind + ' · ' + source;
        item.querySelector('span').classList.add(kind === 'Uncertain' ? 'unknown' : 'change');
        item.querySelector('p').textContent = text;
        content.firstElementChild.append(item);
      }
    }
    dialog.showModal();
  }

  document.addEventListener('click', event => {
    if (event.target.closest('#draft-evidence > summary') && !draftEvidence.open) media.prepare(draftFilm);
    const link = event.target.closest('[data-study-link]');
    if (link && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      if (link.dataset.studyLink === 'atlas') renderAtlas('input','entry');
      else showStep(link.hash.slice(1));
      try {history.pushState(null, '', link.hash)} catch {}
      return;
    }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.atlasMode) {
      renderAtlas(button.dataset.atlasMode, angle, button.dataset.atlasMode === 'film');
      storeAtlasLocation();
    } else if (button.dataset.atlasAngle) {
      renderAtlas(mode, button.dataset.atlasAngle);
      storeAtlasLocation();
    } else if (button.dataset.dialog) openDialog(button.dataset.dialog);
    else if (button.dataset.step) {
      if (dialog.open) dialog.close();
      showStep(button.dataset.step);
      try {history.replaceState(null, '', '#' + currentStep)} catch {}
    } else if (button.dataset.version) {
      renderVersion(button.dataset.version);
      dialog.close();
    } else if (button.dataset.spaceVersion) renderVersion(button.dataset.spaceVersion);
    else if (button.id === 'close-dialog') dialog.close();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.repeat || event.isComposing || dialog.open || parent === window) return;
    event.preventDefault();
    pause();
    const target = location.protocol === 'file:' ? '*' : location.origin;
    parent.postMessage({channel: 'memory-space-tour', action: 'leave'}, target);
  });
  processRecord.addEventListener('toggle', () => {
    warmUpcoming();
    if (!processRecord.open) {
      draftFilm.pause();
      if (location.hash === '#process') storeAtlasLocation();
    }
  });
  draftEvidence.addEventListener('toggle', () => {
    if (draftEvidence.open) media.prepare(draftFilm);
    else draftFilm.pause();
    warmUpcoming();
  });
  document.addEventListener('play', event => {
    if (!(event.target instanceof HTMLVideoElement)) return;
    for (const video of [film, atlasFilm, draftFilm]) {
      if (video !== event.target) video.pause();
    }
  }, true);
  window.addEventListener('hashchange', locationView);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => {if (document.hidden) pause()});
  window.addEventListener('message', event => {
    const samePage = event.origin === location.origin || (location.protocol === 'file:' && event.origin === 'null');
    if (event.source === parent && samePage && event.data?.channel === 'memory-space-tour' && event.data.action === 'pause') pause();
  });
  renderVersion(version);
  locationView();
  observeCase();
  window.addEventListener('resize', observeCase);
})();
