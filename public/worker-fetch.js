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
/** Whether the version stored before this one can't open. Known before this one stores anything. */
let isLastBroken = Promise.resolve(false);
self.addEventListener('install', (event) => {
  isInstalling = true;
  lastArrivalAt = Date.now();
  isLastBroken = isStoredPageBroken().catch(() => false);
  // This runs before Workbox adds its own work to the same event, so that work gets the time limit.
  const waitUntil = event.waitUntil.bind(event);
  event.waitUntil = (work) => waitUntil(endIfStalled(work).then(takeOverIfBroken));
});
self.addEventListener('activate', () => {
  isInstalling = false;
  // The event itself must not wait for this, because this waits for the event to end.
  void isLastBroken.then((isBroken) => (isBroken ? reopenBlankPages() : undefined));
});

/**
 * Only pages opened from the broken copy are found here, and those are blank. Opening one while this worker is still
 * taking over left both waiting for good in Safari's engine, so that has to be over first. There, a blank page that
 * was reloaded can keep it from ending. Such a page stays blank, and the app opens properly the next time.
 */
async function reopenBlankPages() {
  const isActive = () => self.registration.active?.state === 'activated';
  for (let tries = 0; !isActive() && tries < 100; tries += 1) await new Promise((resolve) => { setTimeout(resolve, 100); });
  if (!isActive()) return;
  for (const page of await self.clients.matchAll({ type: 'window' })) void page.navigate(page.url).catch(() => undefined);
}

/**
 * A blank page can't ask for the next version, and on an iPhone closing the app isn't always enough to let it in. So
 * the next version takes over by itself. A page that works is never touched, as it may hold something half done.
 */
async function takeOverIfBroken() {
  if (await isLastBroken) await self.skipWaiting();
}

/** True if the stored page asks for a script that isn't stored with it. */
async function isStoredPageBroken() {
  const page = await caches.match(new URL('index.html', self.registration.scope), { ignoreSearch: true });
  const script = page && /<script type="module"[^>]* src="([^"]+)"/.exec(await page.text())?.[1];
  return Boolean(script) && !(await caches.match(new URL(script, self.registration.scope), { ignoreSearch: true }));
}

self.fetch = async (request, options) => {
  if (!isInstalling) return browserFetch(request, options);
  await isLastBroken;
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

/**
 * Gives the file only once all of it is here, and only if it is the one this version was built with. Given the checksum,
 * the browser would hold back every piece until the end, and a file that is only slow would look like one gone quiet.
 */
async function fetchWhole(request, options) {
  const wanted = request.integrity;
  const stop = new AbortController();
  let timer;
  const wait = () => {
    lastArrivalAt = Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => stop.abort(), QUIET_FOR);
  };
  try {
    wait();
    const response = await browserFetch(wanted ? new Request(request, { integrity: '' }) : request, { ...options, signal: stop.signal });
    const reader = response.clone().body?.getReader();
    const pieces = [];
    for (let piece; reader && !(piece = await reader.read()).done; wait()) pieces.push(piece.value);
    if (response.ok && wanted && (await checksum(pieces)) !== wanted) throw new Error(`${request.url} is of another version`);
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function checksum(pieces) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-384', await new Blob(pieces).arrayBuffer()));
  return `sha384-${btoa(String.fromCharCode(...sum))}`;
}
