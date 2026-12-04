(() => {
  const requested = new URLSearchParams(location.search);
  const rootEntry = location.pathname.endsWith('/') || location.pathname.endsWith('/index.html');
  if (rootEntry && (requested.has('from') || requested.has('to'))) {
    location.replace('./walk.html' + location.search + location.hash);
    return;
  }
  const sections = Array.from(document.querySelectorAll('main > section'));
  const chapterLinks = Array.from(document.querySelectorAll('.chapter-index a'));
  const campusTabs = Array.from(document.querySelectorAll('.campus-switch button'));
  const directory = document.getElementById('directory');

  function showChapter() {
    const chapter = sections.find(section => '#' + section.id === location.hash) || document.getElementById('journey');
    const onJourney = chapter.id === 'journey';
    document.body.classList.toggle('on-journey', onJourney);
    for (const tab of document.querySelectorAll('.site-nav [data-tab]')) {
      if (tab.dataset.tab === (onJourney ? 'journey' : 'plates')) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    for (const section of sections) {
      section.toggleAttribute('data-active', section === chapter);
    }
    for (const link of chapterLinks) {
      if (link.hash === '#' + chapter.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function showCampus(activeTab) {
    for (const tab of campusTabs) {
      const selected = tab === activeTab;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      panel.toggleAttribute('data-current', selected);
      if (!selected) continue;
      directory.dataset.campus = panel.id;
      document.getElementById('campus-name').textContent = panel.dataset.name;
      document.getElementById('campus-description').textContent = panel.dataset.description;
      document.getElementById('campus-count').textContent = panel.dataset.count;
      document.getElementById('campus-directory').hash = 'campus=' + panel.dataset.name;
    }
  }

  for (const [index, tab] of campusTabs.entries()) {
    tab.addEventListener('click', () => showCampus(tab));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % campusTabs.length;
      else if (event.key === 'ArrowLeft') next = (index + campusTabs.length - 1) % campusTabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = campusTabs.length - 1;
      else return;
      event.preventDefault();
      showCampus(campusTabs[next]);
      campusTabs[next].focus();
    });
  }

  showChapter();
  showCampus(campusTabs[0]);
  document.documentElement.classList.add('atlas-ready');

  for (const link of [...chapterLinks, ...document.querySelectorAll('.site-nav [data-tab]')]) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      showChapter();
      window.scrollTo(0, 0);
    });
  }
  window.addEventListener('hashchange', showChapter);
  window.addEventListener('popstate', showChapter);

  const disclosureState = new Map();
  window.addEventListener('beforeprint', () => {
    for (const item of document.querySelectorAll('details')) {
      disclosureState.set(item, item.open);
      item.open = true;
    }
  });
  window.addEventListener('afterprint', () => {
    for (const [item, wasOpen] of disclosureState) item.open = wasOpen;
    disclosureState.clear();
  });

})();
