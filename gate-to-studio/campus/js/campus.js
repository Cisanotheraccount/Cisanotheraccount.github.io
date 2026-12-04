import * as maplibregl from 'maplibre-gl';

// One worker and one device pixel per CSS pixel keep this map light.
if (typeof maplibregl.setWorkerCount === 'function') maplibregl.setWorkerCount(1);
else maplibregl.workerCount = 1;
await import('../vendor/maplibre-yaml-0.10.2.js');

const $ = id => document.getElementById(id);
const host = $('campus-map');
const drawer = $('directory');
const search = $('search');
const results = $('results');
const detail = $('building-detail');
const status = $('status');
const campus = $('campus');
document.documentElement.classList.toggle('embedded', window.parent !== window);
const views = {
  Morningside: { center: [-73.9625, 40.8082], zoom: 15.5 },
  Manhattanville: { center: [-73.9565, 40.8183], zoom: 15.9 },
  CUIMC: { center: [-73.9415, 40.8418], zoom: 15.5 },
};
let map;
let buildings = [];
let spaces = [];
let byId = new Map();
let selectedFeature;
let placeMarker;

function showSelectedMarker(feature) {
  placeMarker?.remove();
  placeMarker = null;
  selectedFeature = feature;
  if (!feature || !map) return;
  const label = node('div', undefined, 'place-pin');
  label.setAttribute('aria-hidden', 'true');
  label.append(node('span', feature.properties.name));
  placeMarker = new maplibregl.Marker({ element: label, anchor: 'bottom', offset: [0, 5] })
    .setLngLat(feature.geometry.coordinates)
    .addTo(map);
}

function keepMapBesideDirectory() {
  if (!map) return;
  const next = { top: 0, left: 0, bottom: 0, right: 0 };
  if (!drawer.hidden) {
    const bounds = drawer.getBoundingClientRect();
    if (matchMedia('(max-width: 640px)').matches) next.bottom = Math.round(host.clientHeight - bounds.top);
    else next.left = Math.round(bounds.right);
  }
  const current = map.getPadding();
  if (current.bottom !== next.bottom || current.left !== next.left) map.setPadding(next);
}
const layoutObserver = new ResizeObserver(keepMapBesideDirectory);
layoutObserver.observe(drawer);
layoutObserver.observe(host);

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function setOpen(open, focusSearch = true) {
  drawer.hidden = !open;
  if (open) detail.scrollTop = 0;
  $('search-toggle').setAttribute('aria-expanded', String(open));
  if (open && focusSearch) search.focus({ preventScroll: true });
}
function sourceLink(url) {
  const a = node('a', 'Source');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function showBuilding(id, focus = true) {
  const f = byId.get(id);
  if (!f) return;
  const p = f.properties;
  setOpen(true, false);
  results.replaceChildren();
  detail.hidden = false;
  detail.replaceChildren();
  const back = node('button', '← Results', 'back');
  back.onclick = () => {
    renderResults();
    search.focus({ preventScroll: true });
  };
  detail.append(back, node('h2', p.name, 'detail-title'));
  detail.append(node('p', `${p.map_panel} · ${p.entity_type === 'institution_site' ? 'Institution reference' : 'Building reference'}`, 'detail-meta'));
  if (p.address) detail.append(node('p', p.address, 'detail-meta'));
  const list = spaces.filter(r => r.building_id === id);
  detail.append(node('p', list.length ? `${list.length} directory entries. Room positions are not mapped.` : 'No space directory linked in this index.', 'detail-meta'));
  const buildingSource = p.source_url || p.source_urls?.[0];
  if (buildingSource) detail.append(sourceLink(buildingSource));
  if (p.building_id === 'operations-avery-hall') {
    const scan = node('a', 'Walk upstairs to the studio ↗', 'explore entrance-link');
    scan.href = '../studio/index.html?tour=up';
    if (window.parent !== window) {
      scan.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.parent.postMessage({ type: 'open-avery-interior', buildingId: id }, location.origin);
      });
    }
    detail.append(scan);
  }
  if (window.parent !== window && p.building_id === 'operations-avery-hall') {
    const explore = node('button', 'Earlier basement study', 'explore');
    explore.onclick = () => window.parent.postMessage({ type: 'avery-explore', buildingId: p.building_id }, location.origin);
    detail.append(explore);
  }
  const ul = node('ul', undefined, 'space-list');
  for (const r of list.sort((a,b) => a.room_key.localeCompare(b.room_key, undefined, { numeric: true }))) {
    const li = node('li');
    li.append(node('strong', r.room_labels.join(' / ') || r.room_key));
    const floor = r.accepted_floor_values.length ? `Floor: ${r.accepted_floor_values.join(' / ')}` : r.floor_status.includes('conflict') ? 'Floor statement requires review' : 'Floor not confirmed';
    li.append(node('p', `${floor}${r.room_types.length ? ' · ' + r.room_types.join(' / ') : ''}`));
    if (r.source_urls[0]) li.append(sourceLink(r.source_urls[0]));
    ul.append(li);
  }
  detail.append(ul);
  drawer.scrollTop = 0;
  back.focus({ preventScroll: true });
  if (focus && map) map.jumpTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 17) });
  if (views[p.map_panel]) campus.value = p.map_panel;
  history.replaceState(null, '', `#building=${encodeURIComponent(id)}`);
  showSelectedMarker(f);
}
function resultButton(title, subtitle, onClick) {
  const button = node('button', undefined, 'result');
  button.append(node('strong', title), node('small', subtitle));
  button.onclick = onClick;
  return button;
}
function renderResults() {
  showSelectedMarker(null);
  detail.hidden = true;
  results.replaceChildren();
  const q = search.value.trim().toLowerCase();
  const candidates = buildings.filter(f => {
    const p = f.properties;
    if (!q) return p.map_panel === campus.value;
    return [p.name, ...(p.raw_names || []), ...(p.codes || [])].join(' ').toLowerCase().includes(q)
      || spaces.some(r => r.building_id === p.building_id && r.room_labels.join(' ').toLowerCase().includes(q));
  }).sort((a,b) => a.properties.name.localeCompare(b.properties.name));
  const unplaced = q ? spaces.filter(r => !byId.has(r.building_id) && [r.building_name, ...r.room_labels].join(' ').toLowerCase().includes(q)) : [];
  const count = node('p', `${candidates.length} mapped ${candidates.length === 1 ? 'place' : 'places'}${unplaced.length ? ` · ${unplaced.length} unplaced entries` : ''}`, 'result-count');
  count.setAttribute('role', 'status');
  results.append(count);
  for (const f of candidates) {
    const p = f.properties;
    const matching = q ? spaces.filter(r => r.building_id === p.building_id && r.room_labels.join(' ').toLowerCase().includes(q)) : [];
    const countText = p.directory_count ? `${p.directory_count} directory ${p.directory_count === 1 ? 'entry' : 'entries'}` : 'Map location only';
    const roomText = matching.length ? 'Room ' + matching.slice(0, 3).map(r => r.room_key).join(', ') : countText;
    const subtitle = q ? p.map_panel + ' · ' + roomText : countText;
    results.append(resultButton(p.name, subtitle, () => showBuilding(p.building_id)));
  }
  for (const r of unplaced) {
    const row = node('div', undefined, 'result');
    row.append(node('strong', `${r.building_name} / ${r.room_labels.join(' / ')}`), node('small', 'Building location unconfirmed.'));
    if (r.source_urls[0]) row.append(sourceLink(r.source_urls[0]));
    results.append(row);
  }
}

$('search-toggle').onclick = () => {
  const opening = drawer.hidden;
  if (opening) renderResults();
  setOpen(opening);
};
function closeDirectory() {
  showSelectedMarker(null);
  setOpen(false);
  $('search-toggle').focus({ preventScroll: true });
}
$('close-directory').onclick = closeDirectory;
$('about-toggle').onclick = () => $('about').showModal();
$('close-about').onclick = () => $('about').close();
$('about').addEventListener('click', e => { if (e.target === $('about')) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('about').close(); } });
search.addEventListener('input', renderResults);
campus.addEventListener('change', () => { map?.jumpTo(views[campus.value]); search.value=''; if (!drawer.hidden) renderResults(); history.replaceState(null, '', '#campus='+campus.value); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('about').open && !drawer.hidden) closeDirectory();
});
host.addEventListener('ml-map:error', e => { status.textContent = e.detail.fatal ? 'Map unavailable. Check the connection and reload.' : 'Some map content could not load. Directory remains available.'; });

try {
  const response = await Promise.all([fetch('data/buildings.geojson'), fetch('data/spaces.json')]);
  if (response.some(r => !r.ok)) throw new Error('Directory download failed');
  const [geojson, directory] = await Promise.all(response.map(r => r.json()));
  buildings = geojson.features;
  spaces = directory;
  byId = new Map(buildings.map(f => [f.properties.building_id, f]));
  renderResults();
  const initial = new URLSearchParams(location.hash.slice(1));
  if (byId.has(initial.get('building'))) showBuilding(initial.get('building'), false);
  else if (views[initial.get('campus')]) { campus.value = initial.get('campus'); renderResults(); }
  map = await host.mapReady();
  keepMapBesideDirectory();
  showSelectedMarker(selectedFeature);
  map.setPixelRatio?.(1);
  map.dragRotate.disable();
  map.touchZoomRotate.disableRotation();
  status.textContent = '';
  // Coincident source references remain at their original coordinates.
  // A click lists every distinct building at the point rather than hiding one.
  map.on('click', e => {
    const found = map.queryRenderedFeatures([[e.point.x-5,e.point.y-5],[e.point.x+5,e.point.y+5]], { layers: ['teaching-buildings','institution-reference'] });
    const ids = [...new Set(found.map(f => f.properties.building_id))];
    if (ids.length === 1) showBuilding(ids[0], false);
    else if (ids.length > 1) {
      showSelectedMarker(null);
      setOpen(true); detail.hidden = true; results.replaceChildren(node('p', 'More than one building shares this reference point.', 'muted'));
      for (const id of ids) { const p = byId.get(id)?.properties; if (p) results.append(resultButton(p.name, `${p.directory_count} directory entries`, () => showBuilding(id, false))); }
    }
  });
  const hash = new URLSearchParams(location.hash.slice(1));
  if (byId.has(hash.get('building'))) map.jumpTo({center: byId.get(hash.get('building')).geometry.coordinates, zoom: 17});
  else if (views[hash.get('campus')]) { campus.value = hash.get('campus'); map.jumpTo(views[campus.value]); }
  window.campusReview = { map, buildings, spaces, showBuilding };
} catch (error) {
  status.textContent = byId.size ? 'Basemap unavailable. The building directory is available.' : 'Directory unavailable. Reload to try again.';
  console.error(error);
}
