/**
 * Loaded first by the service worker, which downloads each new version. Left alone, a download that stalls,
 * as one can when a device goes to sleep, would hold up every later version. So one that goes quiet is
 * dropped and tried again. Files that have arrived are kept, so another try only needs the rest.
 *
 * Saving a file can hang too. So a download in which nothing arrives for longer than all the tries of one file
 * take counts as failed, which lets the app start a new one.
 */
const QUIET_FOR = 15_000;
const TRIES = 3;
const GIVE_UP_AFTER = 90_000;

const browserFetch = self.fetch.bind(self);
let isInstalling = false;
let lastArrivalAt = 0;
self.addEventListener('install', (event) => {
  isInstalling = true;
  lastArrivalAt = Date.now();
  // This runs before Workbox adds its own work to the same event, so that work gets the time limit.
  const waitUntil = event.waitUntil.bind(event);
  event.waitUntil = (work) => waitUntil(endIfStalled(work));
});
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

/** A page can lose touch with a new version that has arrived. The worker in use can still see it, so the page asks here. */
self.addEventListener('message', ({ data, ports }) => {
  const { waiting } = self.registration;
  if (data?.type === 'IS_ANY_WAITING') ports[0]?.postMessage(waiting !== null);
  if (data?.type === 'PASS_ON_SKIP_WAITING') waiting?.postMessage({ type: 'SKIP_WAITING' });
});

/** Passes on how the work ends, or fails once nothing has arrived for too long. */
function endIfStalled(work) {
  return new Promise((resolve, reject) => {
    const watching = setInterval(() => {
      if (Date.now() - lastArrivalAt >= GIVE_UP_AFTER) reject(new Error('The download stalled'));
    }, 5_000);
    Promise.resolve(work).then(resolve, reject).finally(() => clearInterval(watching));
  });
}

/** Gives the file only once all of it is here. */
async function fetchWhole(request, options) {
  const stop = new AbortController();
  let timer;
  const wait = () => {
    lastArrivalAt = Date.now();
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
