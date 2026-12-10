(() => {
  if (!Element.prototype.animate) return;
  const story = document.getElementById('story');
  if (!story) return;
  const scenes = [...story.querySelectorAll('.scene[id]')];
  if (!scenes.length) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.22,.68,.28,1)';
  const dissolve = 'cubic-bezier(.18,.52,.32,1)';
  document.documentElement.classList.add('deck-flow-ready');

  let previous = document.body.classList.contains('is-presenting')
    ? scenes.find(scene => scene.classList.contains('is-active')) : null;
  let running;

  function finish(cut) {
    if (!cut || running !== cut) return;
    running = null;
    for (const animation of cut.animations) animation.cancel();
    story.removeAttribute('data-deck-ground');
    cut.oldScene.removeAttribute('data-deck-leaving');
    cut.oldScene.inert = cut.wasInert;
  }

  function changeScene(from, to) {
    finish(running);
    const delta = scenes.indexOf(to) - scenes.indexOf(from);
    const adjacent = Math.abs(delta) === 1;
    const back = adjacent && delta < 0;
    const later = back ? from : to;
    const earlier = back ? to : from;
    const cut = { oldScene: from, wasInert: from.inert, animations: [] };
    running = cut;
    from.inert = true;
    from.dataset.deckLeaving = back ? 'front' : 'back';

    // All frames use the original DOM elements, including the real movie and aligned photo pair.
    // A reverse cue peels away the later composition to uncover the previous one underneath it.
    function animate(element, frames, duration, delay = 0, easing = ease, reverse = back) {
      if (!element) return;
      const animation = element.animate(frames, {
        duration, delay, easing, fill: 'both', direction: reverse ? 'reverse' : 'normal'
      });
      cut.animations.push(animation);
    }

    function arrive(selector, transform, duration, delay = 0) {
      animate(later.querySelector(selector), [
        { opacity: 0, transform }, { opacity: 1, transform: 'none' }
      ], duration, delay);
    }

    const beat = adjacent || to.id === 'again' ? later.id : '';
    const chapterBreak = beat === 'while-here' || beat === 'remember';
    // The opaque moving edge separates two different views. A change of place
    // dissolves through its own color field, so two headlines never double-expose.
    const apertures = {
      'beyond': 'inset(0 48% 0 52%)',
      'columbia-1918': 'inset(0 100% 0 0)',
      'for-later': 'inset(100% 0 0 0)',
      'doorway': 'inset(45% 50% 55% 50%)',
      'turn-left': 'inset(0 0 0 100%)'
    };
    if (apertures[beat]) {
      animate(later, [{ clipPath: apertures[beat] }, { clipPath: 'inset(0)' }], 550);
      const earlierCopy = earlier.querySelectorAll('.cover-copy, .section-head, .prose, .future-title, .quote-top, blockquote, .quote-base');
      for (const copy of earlierCopy) animate(copy, [{ opacity: 1 }, { opacity: 0 }], 155);
    } else {
      story.dataset.deckGround = to.matches('.media-chapter, .museum, .hero') ? 'night' :
        to.matches('.quote-scene') ? 'recollection' : 'daylight';
      animate(from, [{ opacity: 1 }, { opacity: 0 }], 155, 0, ease, false);
      animate(to, [{ opacity: 0 }, { opacity: 1 }], chapterBreak ? 395 : 280, 80, dissolve, false);
    }

    switch (beat) {
      case 'beyond':
        // Open the recorded room outwards around the original monitor.
        animate(earlier.querySelector('.cover-film > img'), [
          { transform: 'none' }, { transform: 'scale(1.09)' }
        ], 540);
        animate(later.querySelector('.wide-film'), [
          { clipPath: 'inset(5% 30% 3% 20%)' }, { clipPath: 'inset(0)' }
        ], 710);
        break;
      case 'while-here':
        // Leave the projected room. The present-day plaza gets a complete new frame.
        animate(earlier.querySelector('.wide-film'), [
          { opacity: 1, transform: 'none' }, { opacity: .2, transform: 'scale(.94)' }
        ], 480);
        arrive('.editorial-photo', 'translateY(8%) scale(.98)', 730, 45);
        break;
      case 'columbia-1918':
        // Register the archive across the same saved camera. The two layers never move separately.
        animate(later.querySelector('.image-stack'), [
          { clipPath: 'inset(0 84% 0 0)' }, { clipPath: 'inset(0)' }
        ], 740, 30);
        arrive('.compare-side', 'translateX(8%)', 480, 135);
        break;
      case 'for-later':
        // Today's view fills the screen and hands the story to the date.
        animate(later.querySelector('.date-pair figure:last-child img'), [
          { transform: 'scale(1.095)' }, { transform: 'none' }
        ], 770);
        arrive('.date-pair figure:last-child figcaption', 'translateY(17%)', 530, 160);
        break;
      case 'remember':
        // Let the campus photograph withdraw before delivering the remembered sentence.
        animate(earlier.querySelector('.date-pair figure:last-child img'), [
          { transform: 'none', opacity: 1 }, { transform: 'scale(.96)', opacity: .35 }
        ], 590);
        arrive('blockquote', 'translateY(10%)', 690, 120);
        break;
      case 'doorway':
        // Enlarge the entrance as a single picture. The diagram has already established the route.
        animate(later.querySelector('.house-frame'), [
          { clipPath: 'inset(8% 17%)', transform: 'scale(.94)' },
          { clipPath: 'inset(0)', transform: 'none' }
        ], 710, 40);
        break;
      case 'turn-left':
        // Return from the generated picture to the drawing, from the remembered left-hand side.
        animate(later.querySelector('.house-switch'), [
          { clipPath: 'inset(0 65% 0 0)', transform: 'translateX(-4%)' },
          { clipPath: 'inset(0)', transform: 'none' }
        ], 640);
        break;
      case 'again':
        // The three places gather into one album. The research question gets the final beat.
        const cards = later.querySelectorAll('.album figure');
        const poses = ['translate(-6%,12%) rotate(-2deg)', 'translateY(16%)', 'translate(6%,12%) rotate(2deg)'];
        cards.forEach((card, i) => animate(card, [
          { opacity: 0, transform: poses[i] }, { opacity: 1, transform: 'none' }
        ], 585, 65 + i * 85));
        arrive('.closing-line', 'translateY(13%)', 490, 260);
        break;
    }

    // Only the heading's glyphs move; controls, evidence labels and projector notes stay anchored.
    const headingDelay = apertures[beat] ? 260 : chapterBreak ? 100 : 35;
    arrive('h2, h1', 'translateY(12%)', chapterBreak ? 565 : 360, headingDelay);
    Promise.allSettled(cut.animations.map(animation => animation.finished)).then(() => finish(cut));
  }

  document.addEventListener('memoryscene', ({ detail }) => {
    const next = detail.presenting ? document.getElementById(detail.id) : null;
    if (next && previous && next !== previous && !reduced.matches && !document.hidden) {
      changeScene(previous, next);
    } else {
      finish(running);
    }
    previous = next;
  });
  const stop = () => finish(running);
  if (reduced.addEventListener) reduced.addEventListener('change', stop);
  else reduced.addListener(stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
})();
