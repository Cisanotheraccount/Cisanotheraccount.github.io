(() => {
  const permitted = ['http:', 'https:'].includes(location.protocol);
  // The tour and case are same-origin documents. Reuse the story's downloads.
  let host;
  try { if (permitted && window !== parent) host = parent.MemoryVideoPreload; } catch {}
  if (host) {
    window.MemoryVideoPreload = host.forDocument(window);
    return;
  }

  const wanted = new Map();
  const ready = new Map();
  const probes = new Map();
  const skipped = new Set();
  const connection = navigator.connection;
  let active;

  function allowed() {
    return permitted && !document.hidden && !connection?.saveData &&
      !['slow-2g', '2g'].includes(connection?.effectiveType);
  }
  function candidates() {
    return Array.from(new Set([...wanted.values()].flat()));
  }
  function validWholeMovie(response) {
    if (!response.ok || /text\/html/i.test(response.headers.get('Content-Type') || '')) return false;
    if (response.status === 200) return true;
    const range = /^bytes 0-(\d+)\/(\d+)$/.exec(response.headers.get('Content-Range') || '');
    return response.status === 206 && range && Number(range[1]) + 1 === Number(range[2]);
  }
  function pump() {
    const list = candidates();
    if (active) {
      if (!active.needed && (!allowed() || !list.includes(active.url))) active.controller.abort();
      return;
    }
    if (!allowed()) return;
    const url = list.find(key => !ready.has(key) && !probes.has(key) && !skipped.has(key));
    if (!url) return;
    const job = {url, controller: new AbortController(), needed: false};
    active = job;
    // bytes=0- buffers actual video data. A one-byte capability probe cannot warm playback.
    job.response = fetch(url, {headers: {Range: 'bytes=0-'}, signal: job.controller.signal, priority: 'low'}).catch(() => null);
    job.done = job.response.then(async response => {
      if (!response || !validWholeMovie(response)) {
        await response?.body?.cancel();
        return;
      }
      const blob = await response.blob();
      if (blob.size && !job.controller.signal.aborted) ready.set(url, URL.createObjectURL(blob));
    }).catch(() => {}).finally(() => {
      if (!job.controller.signal.aborted && !ready.has(url)) skipped.add(url);
      active = null;
      pump();
    });
  }

  async function forPlayback(source, key) {
    if (!permitted || !key) return source;
    if (ready.has(key)) return ready.get(key);
    const job = active;
    if (job?.url === key && !job.controller.signal.aborted) {
      const response = await job.response;
      if (response?.status === 200 && !job.controller.signal.aborted) {
        // Servers without byte ranges need a complete blob for a working scrubber.
        job.needed = true;
        await job.done;
        if (ready.has(key)) return ready.get(key);
      } else if (response?.status === 206 && !job.controller.signal.aborted) {
        if (ready.has(key)) return ready.get(key);
        // The visitor arrived during a download. Give the native player the network now.
        skipped.add(key);
        job.controller.abort();
        return source;
      }
    }
    skipped.add(key);
    if (!probes.has(key)) {
      const probe = fetch(key, {headers: {Range: 'bytes=0-0'}}).then(async response => {
        if (response.status === 200 && validWholeMovie(response)) {
          const blob = await response.blob();
          if (blob.size) ready.set(key, URL.createObjectURL(blob));
        } else await response.body?.cancel();
      }).catch(() => {}).finally(() => probes.delete(key));
      probes.set(key, probe);
    }
    await probes.get(key);
    return ready.get(key) || source;
  }

  function forDocument(owner) {
    const token = {};
    const keyFor = source => {
      if (!permitted || !source) return null;
      const url = new URL(source, owner.document.baseURI);
      return url.origin === location.origin && url.pathname.endsWith('.mp4') ? url.href : null;
    };
    function release() { wanted.delete(token); pump(); }
    owner.addEventListener('pagehide', release);
    return {
      forDocument,
      schedule(sources) {
        wanted.set(token, [...new Set(sources.map(keyFor).filter(Boolean))]);
        // An interrupted visit or transient failure can be retried on the next visit.
        const now = candidates();
        for (const key of skipped) if (!now.includes(key)) skipped.delete(key);
        pump();
      },
      available(source) { return ready.get(keyFor(source)) || source; },
      forNativePlayback(source) {
        const key = keyFor(source);
        if (!key || ready.has(key)) return ready.get(key) || source;
        // A native Play gesture must not wait on an incomplete background transfer.
        skipped.add(key);
        if (active?.url === key && !active.needed) active.controller.abort();
        return source;
      },
      forPlayback(source) { return forPlayback(source, keyFor(source)); }
    };
  }
  window.MemoryVideoPreload = forDocument(window);
  document.addEventListener('visibilitychange', pump);
  window.addEventListener('pageshow', pump);
  connection?.addEventListener?.('change', pump);
})();
