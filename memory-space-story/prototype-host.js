(() => {
  // Local file documents may report an opaque message origin in an offline copy.
  function localOrigin(origin) {
    return origin === location.origin || (location.protocol === 'file:' && origin === 'null');
  }
  const dialog = document.getElementById('tour-dialog');
  const close = dialog.querySelector('button');
  const projects = [...document.querySelectorAll('[data-inline-workspace]')].map(scene => ({
    scene, act:scene.closest('.story-act'), link:scene.querySelector('[data-enlarge-tour]'),
    show:scene.querySelector('[data-show-tour]'), proof:scene.querySelector('.comparison,.house-frame'),
    step:0, showProof:false
  }));
  let current, frame, openedCase, returnFocus, liveAlbum, resizeAlbum, readyTimer, expanded = false;
  const galleries = {
    beyond: [
      ['#beyond-simulator', 'Apartment playback · Build 28 simulator · 12 sec'],
      ['#beyond-headset', 'Opening Memory Space on Vision Pro · headset recording · 59 sec']
    ],
    cover: [
      ['.cover-film > img', 'Original photograph · New York apartment'],
      ['#original-film', 'Original six-second recording · New York apartment']
    ],
    entrance: [
      ['.house-frame > img:first-child', 'First entrance candidate · living room too small'],
      ['.revised-entrance', 'Revised entrance candidate · solid wall beside the front door'],
      ['workspace', 'Uncaptured · read-only workspace']
    ],
    model: [
      ['.angle-entry', 'Refined model · entrance and dining room'],
      ['.angle-left', 'Refined model · frosted-glass partition'],
      ['.angle-living', 'Refined model · balcony opening beyond the sofa'],
      ['.angle-tub', 'Refined model · bathtub color adjusted in the viewer'],
      ['#home-inspection', 'Refined model · 33-second camera inspection · layout unconfirmed']
    ],
    campus: [
      ['workspace', 'Columbia · spatial album'],
      ['.compare-archive', 'Archival photograph over the model · estimated camera position'],
      ['.compare-model', 'Campus model · same estimated camera position']
    ],
    later: [
      ['.date-pair figure:first-child img', 'Archival photograph'],
      ['.date-pair figure:last-child img', 'Present-day panorama']
    ]
  };
  let gallery = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function updateGalleryControls() {
    const {items, index, counter, previous, next} = gallery;
    counter.value = (index + 1) + ' / ' + items.length;
    counter.setAttribute('aria-label', 'View ' + (index + 1) + ' of ' + items.length + '. ' + items[index][1]);
    previous.disabled = index === 0;
    next.disabled = index === items.length - 1;
  }
  function setGalleryView(index, manual) {
    if (!gallery || !gallery.items[index]) return;
    const g = gallery;
    if (g.kind === 'later' && manual) {
      window.MemoryActReader.scrollToPhoto(index);
      return;
    }
    g.index = index;
    updateGalleryControls();
    if (g.kind === 'later') return;
    const [source, note] = g.items[index];
    const expand = g.nav.querySelector('.gallery-detail');
    if (expand && (g.kind === 'entrance' || g.kind === 'campus')) expand.hidden = source !== 'workspace';
    const film = g.surface.querySelector('video');
    if (film) {film.pause();film.removeAttribute('src');film.load();}
    // Release the iframe through its bridge before replacing the picture surface.
    if (frame && g.surface.contains(frame)) release();
    g.surface.replaceChildren();
    g.caption.textContent = note;
    const scrollStage = !manual && index === 0 && (g.kind === 'cover' || g.kind === 'entrance');
    g.display.hidden = scrollStage;
    g.panel.toggleAttribute('data-gallery-entrance', scrollStage && g.kind === 'entrance');
    if (current) current.showProof = source !== 'workspace';
    if (!scrollStage && source !== 'workspace') {
      const original = g.scene.querySelector(source);
      if (original instanceof HTMLVideoElement) {
        const v = document.createElement('video');
        v.controls = true;v.playsInline = true;v.muted = true;v.poster = original.poster;
        v.setAttribute('aria-label', original.getAttribute('aria-label'));
        g.surface.append(v);
        const recording = original.dataset.recording;
        Promise.resolve(window.MemoryRecordingURL?.(recording) || recording).then(url => {
          if (!v.isConnected || gallery !== g || g.index !== index) return;
          v.src = url;
          if (!document.hidden && !dialog.open && (manual || !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
            v.play().catch(() => {});
          }
        });
      } else {
        const img = new Image();
        img.alt = original.alt;img.src = original.currentSrc || original.src;
        g.surface.append(img);
      }
    }
    render();
    window.dispatchEvent(new Event('resize'));
  }
  function arrow(direction, name) {
    const button = document.createElement('button');
    button.type = 'button';button.className = 'gallery-arrow';
    button.setAttribute('aria-label', name);button.title = name;
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');icon.className = direction < 0 ? 'back' : 'forward';
    button.append(icon);
    button.addEventListener('click', () => {
      if (gallery.kind === 'model') {
        const last = gallery.items.length - 1;
        const target = Math.max(0, Math.min(last, (gallery.target ?? gallery.index) + direction));
        gallery.target = target;
        window.MemoryActReader.scrollToModelView(target / last);
      } else setGalleryView(gallery.index + direction, true);
    });
    return button;
  }
  function selectGallery(scene) {
    const kind = !isPresenting() && scene?.dataset.readingGallery;
    if (gallery && gallery.scene === scene && kind) return;
    if (gallery) {
      gallery.surface.querySelector('video')?.pause();
      if (gallery.surface.contains(frame)) release();
      gallery.nav.remove();gallery.display.remove();
      gallery.panel.removeAttribute('data-gallery-entrance');
      gallery.panel.removeAttribute('data-gallery-panel');
      gallery = null;
    }
    if (!kind) return;
    const items = galleries[kind], panel = scene.closest('.story-act').querySelector('.act-sticky');
    const display = document.createElement('div');display.className = 'reader-gallery-display';
    const surface = document.createElement('div');surface.className = 'reader-gallery-surface';
    const caption = document.createElement('p');caption.className = 'reader-gallery-caption';
    display.append(surface,caption);display.hidden = true;
    const nav = document.createElement('nav');nav.className = 'media-pagination';
    nav.setAttribute('aria-label', scene.querySelector('h1, h2').textContent + ' views');
    const previous = arrow(-1, 'Previous image'), next = arrow(1, 'Next image');
    const counter = document.createElement('output');counter.setAttribute('aria-live', 'polite');
    const pages = document.createElement('div');pages.className = 'media-page-buttons';
    pages.append(previous, counter, next);nav.append(pages);
    let action, trigger;
    if (kind === 'campus') {
      nav.append(scene.querySelector('.album-launch').cloneNode(true));
    } else if (kind === 'entrance') {
      trigger = scene.querySelector('[data-enlarge-tour]');
      action = 'Expand workspace';
    } else if (kind === 'model') {
      const local = document.body.classList.contains('is-classroom') && scene.querySelector('[data-prototype="housing-atlas"]');
      trigger = local;
      action = 'Walk model';
    }
    if (action && trigger) {
      const button = document.createElement('button');
      button.type = 'button';button.className = 'gallery-detail';button.textContent = action;
      button.addEventListener('click', () => {
        if (trigger.hasAttribute('data-enlarge-tour')) openGuide(current, null, button);
        else {
          trigger.click();
          document.getElementById('demo-dialog').addEventListener('close',()=>button.focus({preventScroll:true}),{once:true});
        }
      });nav.append(button);
    }
    panel.append(display,nav);panel.dataset.galleryPanel = kind;
    gallery = {kind, scene, items, panel, display, surface, caption, nav, counter, previous, next, index:0};
    if (kind === 'model') {
      // Keep the five media in place so the reader can reverse a transition mid-scroll.
      for (const [selector] of items) {
        const original = scene.querySelector(selector);
        const media = original.cloneNode(false);
        media.removeAttribute('id');
        media.removeAttribute('class');
        media.hidden = false;
        if (media.tagName === 'VIDEO') {
          media.removeAttribute('src');
          media.preload = 'none';
          media.muted = true;
        }
        surface.append(media);
      }
      display.hidden = false;
      gallery.index = -1;
      renderModelProgress(0);
    } else setGalleryView(0, false);
  }
  function clearModelTarget() {
    if (gallery?.kind === 'model') gallery.target = null;
  }
  for (const event of ['wheel', 'touchmove', 'scrollend']) {
    document.addEventListener(event, clearModelTarget, {passive:true});
  }
  function renderModelProgress(progress) {
    const g = gallery;
    if (g?.kind !== 'model') return;
    const last = g.items.length - 1;
    const position = progress * last;
    const index = Math.round(position);
    const reduced = reducedMotion.matches;
    if (g.target != null && Math.abs(position - g.target) < .01) g.target = null;
    if (position === g.position && reduced === g.reduced) return;
    g.position = position;
    g.reduced = reduced;
    const film = g.surface.lastElementChild;
    if (index !== g.index) {
      g.index = index;
      updateGalleryControls();
      g.caption.textContent = g.items[index][1];
      if (index === last) {
        const recording = film.dataset.recording;
        Promise.resolve(window.MemoryRecordingURL?.(recording) || recording).then(url => {
          if (gallery !== g || g.index !== last) return;
          if (film.getAttribute('src') !== url) film.src = url;
          if (!document.hidden && !reducedMotion.matches) film.play().catch(() => {});
        });
      } else film.pause();
    }
    // Hold each camera at rest, then glide across the middle of the interval.
    const whole = Math.floor(position);
    const t = Math.min(1, Math.max(0, (position - whole - .18) / .64));
    const blend = reduced ? index : whole + t * t * (3 - 2 * t);
    for (let i = 0; i <= last; i++) {
      const media = g.surface.children[i];
      const offset = i - blend;
      const visible = Math.abs(offset) < 1;
      media.style.visibility = visible ? 'visible' : 'hidden';
      media.style.opacity = String(visible ? 1 - Math.abs(offset) : 0);
      media.style.transform = visible && !reduced ? 'translateX(' + (offset * 9) + '%)' : 'none';
      media.inert = i !== index;
      media.setAttribute('aria-hidden', String(i !== index));
    }
  }
  window.MemoryReadingGallery = {
    modelProgress: renderModelProgress,
    photoProgress(p) {
      if (gallery?.kind !== 'later') return;
      const index = p >= .835 ? 1 : 0;
      if (gallery.index !== index) {gallery.index = index;updateGalleryControls();}
    }
  };
  function isPresenting(){return document.body.classList.contains('is-presenting')}
  function release() {
    clearTimeout(readyTimer);
    resizeAlbum?.disconnect();resizeAlbum = null;
    const previous = frame;
    const bridge = liveAlbum;
    frame = liveAlbum = null;
    if (!previous) return;
    if (!bridge) {previous.remove();return;}
    previous.hidden = true;
    previous.classList.remove('workspace-guide');
    bridge.dispose().finally(() => previous.remove());
  }
  function fitAlbum(host, f) {
    resizeAlbum?.disconnect();
    function fit() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      const scale = expanded ? 1 : Math.min(1, w / 920, h / 590);
      f.style.width = (w / scale) + 'px';f.style.height = (h / scale) + 'px';
      f.style.transform = 'scale(' + scale + ')';
    }
    // The modal heading occupies its own row. A native-size viewport fills the remaining row.
    if (expanded) {f.style.removeProperty('width');f.style.removeProperty('height');f.style.removeProperty('transform');return;}
    fit();
    resizeAlbum = new ResizeObserver(fit);resizeAlbum.observe(host);
  }
  async function loadAlbum(f, url) {
    function fallback() {
      if (f !== frame) return;
      const project = current;
      project.savedReplay = true;
      render();
    }
    try {
      const { MemorySpaceEmbed } = await import('./classroom-embed.mjs');
      if (f !== frame) return;
      liveAlbum = new MemorySpaceEmbed(f, {prototype:'columbia',src:url,onStatus(data) {
        if (f !== frame) return;
        if (data.error) fallback();
        else if (data.ready) clearTimeout(readyTimer);
      }});
      readyTimer = setTimeout(fallback, 30000);
      liveAlbum.setActive(!document.hidden);
    } catch { fallback(); }
  }
  function render() {
    if (!openedCase && (!current || (!expanded && current.showProof))) {release();return;}
    const host = expanded ? dialog : isPresenting() ? current.proof : (gallery?.surface || current.act.querySelector('.act-sticky'));
    const localModule = document.querySelector('script[data-classroom-module]');
    const albumUrl = !openedCase && !current.savedReplay && localModule && document.body.classList.contains('is-classroom') && location.protocol !== 'file:' &&
      current.scene.querySelector('[data-inline-album]')?.dataset.classroomUrl;
    if (!openedCase && current.scene.dataset.readingGallery === 'campus') {
      // The saved walkthrough already has native fullscreen and playback controls.
      current.link.hidden = true;
      if (gallery?.kind === 'campus') {
        const workspace = gallery.items[gallery.index][0] === 'workspace';
        if (workspace) gallery.caption.textContent = albumUrl ? 'Columbia · spatial album' : 'Columbia · recorded album walkthrough';
      }
      if (expanded && !albumUrl) dialog.querySelector('h2').textContent = 'Columbia · recorded album walkthrough';
    }
    const source = openedCase ? openedCase.href : current.link.href;
    if (frame?.dataset.source === (albumUrl || source)) {
      if (frame.parentNode !== host) {
        if (host.moveBefore) host.moveBefore(frame, null);else host.append(frame);
      }
      if (albumUrl) fitAlbum(host,frame);
      return;
    }
    release();
    const f = document.createElement('iframe');
    f.className = 'workspace-guide';
    f.dataset.source = albumUrl || source;
    f.title = openedCase ? 'Uncaptured read-only case' : current.scene.dataset.inlineWorkspace;
    f.allowFullscreen = true;
    if (!albumUrl) f.src = openedCase || current.link.hash ? source : source + '#' + current.step;
    host.append(f);frame = f;
    if (albumUrl) {
      f.classList.add('live-album');fitAlbum(host,f);void loadAlbum(f,albumUrl);
    }
  }
  function chooseProof(value) {
    if (!current) return;
    current.showProof = value;
    current.act.toggleAttribute('data-entrance-proof-held',value && current.scene.id === 'doorway');
    current.show.hidden = !value;
    render();
    window.dispatchEvent(new Event('resize'));
  }
  function openGuide(project, caseLink = null, trigger = null) {
    if (!project || dialog.open) return;
    current = project;expanded = true;openedCase = caseLink;
    returnFocus = trigger || caseLink || project.link;
    close.textContent = isPresenting() ? 'Return to presentation' : 'Return to story';
    dialog.dataset.project = document.querySelector('.scene.is-active')?.id || project.scene.id;
    dialog.querySelector('h2').textContent = caseLink
      ? (caseLink.hash === '#process' || caseLink.pathname.endsWith('uncaptured-demo.html') ? caseLink.textContent : 'Uncaptured · read-only workspace')
      : current.scene.dataset.inlineWorkspace;
    dialog.showModal(); render();close.focus();
  }
  function dismiss() {
    if (dialog.open) dialog.close();
  }
  close.addEventListener('click',dismiss);
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('close',() => {
    expanded = false;openedCase = null;
    select(document.querySelector('.scene.is-active'));
    returnFocus?.focus({preventScroll:true});
  });
  for (const project of projects) {
    const launch = project.scene.querySelector('.album-launch');
    const classroomUrl = project.scene.querySelector('[data-inline-album]')?.dataset.classroomUrl;
    if (launch && classroomUrl && document.body.classList.contains('is-classroom')) {
      const standalone = new URL(classroomUrl);
      standalone.searchParams.delete('classroom');
      launch.href = standalone.href;
    }
    project.link.addEventListener('click',e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      e.preventDefault();openGuide(project);
    });
    project.show.addEventListener('click',()=>chooseProof(false));
    project.scene.querySelectorAll('[data-view],[data-entrance-proof],[data-revised-proof]').forEach(button=>
      button.addEventListener('click',()=>chooseProof(true)));
  }
  for (const link of document.querySelectorAll('[data-open-case]')) {
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const scene = link.closest('.scene');
      openGuide(projects.find(p => p.act.contains(scene)), link);
    });
  }
  let lastMode;
  function select(scene) {
    if (dialog.open) return;
    const next = projects.find(p=>p.scene===scene);
    if (next!==current || lastMode!==isPresenting()) {
      lastMode = isPresenting();
      if(current) {current.show.hidden = true;current.act.removeAttribute('data-entrance-proof-held');}
      current=next;
      if(current){current.showProof=!isPresenting() || current.scene.id==='doorway';current.savedReplay=false;current.step=0;current.show.hidden=!current.showProof;}
    }
    selectGallery(scene);
    render();
  }
  document.getElementById('demo-dialog')?.addEventListener('toggle',e=>{
    if (e.newState === 'open') frame?.contentWindow?.postMessage({channel:'memory-space-tour',action:'pause'},location.origin);
  });
  document.addEventListener('visibilitychange',()=>liveAlbum?.setActive(!document.hidden));
  addEventListener('message',e=>{
    if (!frame || e.source!==frame.contentWindow || !localOrigin(e.origin) ||
        !e.data || e.data.channel!=='memory-space-tour') return;
    if(current && e.data.action==='step' && Number.isInteger(e.data.value) && e.data.value>=0)current.step=e.data.value;
    if(e.data.action==='leave') {
      if(expanded) dismiss();else (gallery?.nav.querySelector('button:not(:disabled)') || document.getElementById('next'))?.focus({preventScroll:true});
    }
  });
  document.addEventListener('memoryscene',e=>select(document.getElementById(e.detail.id)));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) gallery?.surface.querySelector('video')?.pause();
  });
  select(document.querySelector('.scene.is-active'));
})();
