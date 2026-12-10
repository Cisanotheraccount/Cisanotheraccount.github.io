(() => {
  const seekableRecording = source => window.MemoryVideoPreload.forPlayback(source);
  window.MemoryRecordingURL = seekableRecording;

  const mounted = new WeakMap();
  const clamp = value => Math.max(0, Math.min(1, value));
  const mix = (from, to, fraction) => from + (to - from) * fraction;
  function ease(start, end, progress) {
    const t = clamp((progress - start) / (end - start));
    return t * t * (3 - 2 * t);
  }

  function imagePlane(picture, file, print = false) {
    const img = document.createElement('img');
    img.className = print ? 'act-plane act-print' : 'act-plane';
    img.alt = '';
    img.decoding = 'async';
    img.loading = 'lazy';
    img.draggable = false;
    img.src = 'assets/' + file;
    picture.append(img);
    return img;
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function recordedPlane(picture, clips, recording, poster, print = false) {
    const node = document.createElement('div');
    node.className = 'act-plane act-recorded' + (print ? ' act-print' : '');
    const still = document.createElement('img');
    still.src = 'assets/' + poster;
    still.alt = '';
    still.loading = 'lazy';
    still.decoding = 'async';
    const film = document.createElement('video');
    film.preload = 'none';
    film.muted = true;
    film.playsInline = true;
    film.tabIndex = -1;
    film.disablePictureInPicture = true;
    node.append(still, film);
    picture.append(node);
    const act = picture.closest('.story-act');
    let requested = false;
    let revision = 0;
    film.addEventListener('playing', () => {
      if (requested && film.readyState >= 2) node.classList.add('has-film-frame');
    });
    film.addEventListener('error', () => node.classList.remove('has-film-frame'));

    function playWhen(inShot) {
      const active = inShot && !act?.hasAttribute('data-clip-paused') &&
        !reducedMotion.matches && !document.hidden;
      if (active === requested) return;
      requested = active;
      const request = ++revision;
      if (!active) {
        film.pause();
        return;
      }
      const url = film.hasAttribute('src') ? Promise.resolve(film.getAttribute('src'))
        : seekableRecording('assets/' + recording);
      url.then(src => {
        if (request !== revision || !requested) return;
        if (film.getAttribute('src') !== src) film.src = src;
        if (film.ended) film.currentTime = 0;
        return film.play();
      }).catch(() => {
        if (request === revision) node.classList.remove('has-film-frame');
      });
    }
    const clip = {
      node, playWhen,
      pause: () => playWhen(false),
      dispose: () => {
        playWhen(false);
        if (film.hasAttribute('src')) {
          film.removeAttribute('src');
          film.load();
        }
      }
    };
    clips.push(clip);
    return clip;
  }

  function pose(node, { x = 0, y = 0, scale = 1, angle = 0, alpha = 1 }) {
    node.style.visibility = alpha <= .001 ? 'hidden' : 'visible';
    node.style.opacity = alpha.toFixed(3);
    node.style.transform = 'translate(' + x.toFixed(3) + '%, ' + y.toFixed(3) +
      '%) scale(' + scale.toFixed(4) + ') rotate(' + angle.toFixed(3) + 'deg)';
  }

  function inset(node, left = 0, right = 0) {
    node.style.clipPath = 'inset(0 ' + right.toFixed(3) + '% 0 ' + left.toFixed(3) + '%)';
  }

  function label(caption, value) {
    if (caption.textContent !== value) caption.textContent = value;
  }

  function apartment(picture, caption, clips) {
    const room = recordedPlane(picture, clips, 'apartment-process.mp4', 'apartment-process-poster.webp');
    const photo = imagePlane(picture, 'apt-original.webp', true);
    const frame = recordedPlane(picture, clips, 'apt-original.mp4', 'apt-original-frame.webp', true);
    return progress => {
      const spread = ease(.04, .38, progress);
      const release = ease(.43, .7, progress);
      const open = ease(.55, .93, progress);
      frame.playWhen(progress >= .17 && progress < .58);
      room.playWhen(progress >= .58);
      pose(room.node, {scale: mix(1.09, 1, open), alpha: ease(.46, .62, progress)});
      inset(room.node, 42 * (1 - open), 42 * (1 - open));
      pose(photo, {
        x: -23 * spread - 57 * release, y: -3 * spread,
        scale: 1 - .23 * spread, angle: -3 * spread,
        alpha: 1 - release
      });
      pose(frame.node, {
        x: mix(75, 23, spread) * (1 - release), y: 8 * (1 - spread),
        scale: mix(.7, .80, spread) - .34 * release,
        angle: 2.5 * (1 - spread),
        alpha: ease(.09, .26, progress) * (1 - ease(.51, .70, progress))
      });
      label(caption, progress < .20 ? 'Original photograph · New York apartment'
        : progress < .53 ? 'Original photograph / six-second recording'
        : 'Inside Nighttime Workspace · apartment walkthrough');
    };
  }

  function columbia(picture, caption) {
    const model = imagePlane(picture, 'campus-1918-model.webp');
    const overlay = imagePlane(picture, 'campus-1918-overlay.webp');
    const today = imagePlane(picture, 'campus-2026.webp', true);
    const archive = imagePlane(picture, 'archive-1918.webp', true);
    return (progress, manual, weight) => {
      // The final stop mounts its own interactive photo comparison.
      if (progress >= 2 / 3) {
        pose(model, {alpha: 0});
        pose(overlay, {alpha: 0});
        pose(today, {alpha: 0});
        pose(archive, {alpha: 1});
        label(caption, 'Low Library · archival photograph');
        return;
      }
      const approach = progress * 1.5;
      const p = manual ? mix(approach, .52, weight) : approach;
      const archiveEnters = ease(.06, .28, p);
      const match = ease(.30, .49, p);
      const returnToArchive = ease(.68, .90, p);
      const inspect = match * (1 - ease(.72, .94, p));
      let blend = 1 - ease(.48, .64, p);
      if (manual) blend = mix(blend, manual === 'model' ? 0 : 1, weight);
      // These two images were exported at the same camera. Apply one transform to both.
      const registeredPose = {x: 0, scale: mix(.92, 1, match), alpha: inspect};
      pose(model, registeredPose);
      pose(overlay, registeredPose);
      inset(overlay, 0, 100 * (1 - blend));
      pose(today, {
        x: -30 * archiveEnters, y: -4 * archiveEnters,
        scale: 1 - .24 * archiveEnters, angle: -2.6 * archiveEnters,
        alpha: 1 - ease(.15, .35, p)
      });
      pose(archive, {
        x: 70 * (1 - archiveEnters), y: 10 * (1 - archiveEnters),
        scale: mix(.63, .94, archiveEnters) + .06 * returnToArchive,
        angle: mix(8, 0, archiveEnters),
        alpha: archiveEnters * (1 - match) + returnToArchive
      });
      const note = p < .13 ? 'Low Library · present-day photograph'
        : p < .37 ? 'Low Library · archival photograph'
        : p < .75 ? (blend < .03 ? 'Campus model · estimated historical viewpoint'
          : 'Archival photograph over the campus model · estimated viewpoint')
        : 'Low Library · archival photograph and present-day panorama';
      label(caption, note);
    };
  }

  function routeDrawing(picture) {
    const plan = document.querySelector('#remember .home-plan').cloneNode(true);
    plan.classList.add('act-route-art');
    picture.append(plan);
    return {plan, ahead: plan.querySelector('[data-plan-trace="ahead"]'), left: plan.querySelector('[data-plan-trace="left"]')};
  }

  function childhood(picture, caption) {
    const revised = imagePlane(picture, 'atlas-input-entry.webp');
    const draft = imagePlane(picture, 'home-entry-draft.webp');
    // Load the first entrance image as soon as the chapter itself enters the viewport.
    draft.loading = 'eager';
    const drawing = routeDrawing(picture);
    const shots = [
      {until: .315, rest: .18, caption: 'Floor plan from memory · approximate dimensions'},
      {until: .665, rest: .5, caption: 'First entrance candidate · room proportions under review'},
      {until: Infinity, rest: .735, caption: 'One of 18 generated views used in the Atlas model'}
    ];
    return progress => {
      const shot = shots.find(frame => progress < frame.until);
      const p = reducedMotion.matches ? shot.rest : progress;
      // Finish the route on a stationary plan. Leave the full entrance photograph
      // at rest on both sides of its text anchor, halfway through the chapter.
      const enter = ease(.25, .38, p);
      const correction = ease(.62, .71, p);
      pose(drawing.plan, {
        x: -65 * enter, scale: 1 - .16 * enter,
        alpha: 1 - enter
      });
      drawing.ahead.style.strokeDashoffset = reducedMotion.matches ? 0 : (1 - mix(.15, 1, ease(0, .065, p))).toFixed(3);
      drawing.left.style.strokeDashoffset = reducedMotion.matches ? 0 : (1 - ease(.065, .14, p)).toFixed(3);
      pose(draft, {
        x: 33 * (1 - enter), scale: mix(.68, 1, enter), angle: 3 * (1 - enter),
        alpha: enter * (1 - correction)
      });
      inset(draft, 0, 100 * correction);
      pose(revised, {alpha: ease(.62, .67, p)});
      label(caption, shot.caption);
    };
  }

  const chapters = {apartment, columbia, home: childhood};
  function mount(act) {
    if (mounted.has(act)) return;
    const makeScene = chapters[act.dataset.act];
    const screen = act.querySelector('.act-screen');
    if (!screen || !makeScene) return;
    const tableau = document.createElement('div');
    tableau.className = 'act-tableau';
    tableau.setAttribute('role', 'group');
    const picture = document.createElement('div');
    picture.className = 'act-picture';
    picture.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('p');
    caption.className = 'act-stage-caption';
    tableau.append(picture, caption);
    screen.append(tableau);
    const clips = [];
    const controls = [...act.querySelectorAll('[data-view]')];
    const state = {tableau, clips, controls, render: makeScene(picture, caption, clips), p: 0, manual: null, anchor: 0};
    state.choose = event => {
      if (document.hidden || document.body.classList.contains('is-presenting')) return;
      const control = event.target.closest('[data-view]');
      if (!control) return;
      clearTimeout(state.choiceTimer);
      tableau.classList.add('is-choosing');
      state.choiceTimer = setTimeout(() => tableau.classList.remove('is-choosing'), 520);
      state.manual = control.dataset.view;
      state.anchor = state.p;
      render(act, state.p);
    };
    act.addEventListener('click', state.choose);
    mounted.set(act, state);
    render(act, 0);
  }

  function render(act, progress) {
    const state = mounted.get(act);
    if (!state) return;
    state.p = clamp(progress);
    const weight = state.manual ? 1 - ease(.035, .18, Math.abs(state.p - state.anchor)) : 0;
    if (!weight) state.manual = null;
    state.render(state.p, state.manual, weight);
    for (const control of state.controls) {
      const pressed = String((control.dataset.view) === state.manual);
      if (control.getAttribute('aria-pressed') !== pressed) control.setAttribute('aria-pressed', pressed);
    }
  }

  function pause(act) {
    for (const clip of mounted.get(act)?.clips ?? []) clip.pause();
  }

  function destroy(act) {
    const state = mounted.get(act);
    if (!state) return;
    clearTimeout(state.choiceTimer);
    act.removeEventListener('click', state.choose);
    for (const clip of state.clips) clip.dispose();
    state.tableau.remove();
    mounted.delete(act);
  }

  window.MemoryActStage = {mount, render, pause, destroy};
})();
