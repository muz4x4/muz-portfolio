/**
 * Loaded first by the service worker, which downloads each new version. Left alone, a download that stalls,
 * as one can when a device goes to sleep, would hold up every later version. So one that goes quiet is
 * dropped and tried again. Files that have arrived are kept, so another try only needs the rest.
 */
const QUIET_FOR = 15_000;
const TRIES = 3;

const browserFetch = self.fetch.bind(self);
let isInstalling = false;
self.addEventListener('install', () => { isInstalling = true; });
self.addEventListener('activate', () => { isInstalling = false; });

self.fetch = async (request, options) => {
  if (!isInstalling) return browserFetch(request, options);
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetchWhole(request, options);
    } catch (error) {
      if (attempt === TRIES) throw error;
    }
  }
};

/** Gives the file only once all of it is here. */
async function fetchWhole(request, options) {
  const stop = new AbortController();
  let timer;
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop.abort(), QUIET_FOR);
  };
  try {
    wait();
    const response = await browserFetch(request, { ...options, signal: stop.signal });
    const reader = response.clone().body?.getReader();
    while (reader && !(await reader.read()).done) wait();
    return response;
  } finally {
    clearTimeout(timer);
  }
}
