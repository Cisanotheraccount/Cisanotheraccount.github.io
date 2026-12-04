(() => {
  const surfaces = [...document.querySelectorAll('[data-atlas-glass]')];
  if (typeof window.liquidGlass !== 'function' || !surfaces.length) return;

  const solid = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)');
  const effects = new Map();
  function update(surface) {
    const {offsetWidth: width, offsetHeight: height} = surface;
    // Keep the normal CSS material for large panels. Only refract compact controls.
    const eligible = !solid.matches && width > 0 && height > 0 && width <= 800 && height <= 800;
    if (eligible && !effects.has(surface)) {
      effects.set(surface, window.liquidGlass(surface, {
        scale: -62, chroma: 1.35, mapBlur: 6, blur: 1.5, saturate: 1.12, fallbackBlur: 5,
      }));
    } else if (!eligible && effects.has(surface)) {
      effects.get(surface).destroy();
      effects.delete(surface);
    }
  }

  const sizes = new ResizeObserver(entries => {
    for (const {target} of entries) update(target);
  });
  for (const surface of surfaces) sizes.observe(surface);
  solid.addEventListener('change', () => surfaces.forEach(update));
})();
