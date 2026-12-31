import { createQuietMoment } from './quietMoment';
import { createStore, type Store } from './store';

const CHECK_EVERY = 30 * 60_000;
/** Longer than this and the app opens on the version it has. */
const SWITCH_WITHIN = 3_000;
/** How often a download is looked at. A device that slept can miss the event that says it finished. */
const LOOK_EVERY = 5_000;
const SLOW_AFTER = 60_000;
const OVERDUE_AFTER = 60_000;
/** Waits this long after each failed download. After the last, it waits for the next check. */
const RETRY_AFTER = [10_000, 60_000, 5 * 60_000];
/**
 * When a newer version is out but the browser finds nothing, it looks again 1, 5 and 10 minutes after the first time. For up to
 * 10 minutes after a release GitHub can give the new number with the old files, and that needs only a later look.
 */
const LOOK_AGAIN_AFTER = [60_000, 4 * 60_000, 5 * 60_000];
const ANSWER_WITHIN = 10_000;
const ASK_WITHIN = 2_000;
/** Reopening by itself doesn't always help, so it waits this long before doing it again. */
const REOPEN_AGAIN_AFTER = 10 * 60_000;
/** Long enough for a slow connection, so that a page on its way isn't cut off. */
const STILL_HERE_AFTER = 10_000;
const MORE_TRIES = 3;
const REOPENED_KEY = 'muz-portfolio:reopened-at';
const REOPENED_FROM_KEY = 'muz-portfolio:reopened-from';
const REOPENED_TO_SWITCH_KEY = 'muz-portfolio:reopened-to-switch';

/**
 * `hasReopened` means the app has already opened itself afresh to get the new version, and that didn't help.
 * `isOverdue` means that too, or that the new version has been ready for a while without taking over.
 */
export type UpdateState =
  | { stage: 'current' }
  | { stage: 'downloading'; isSlow: boolean; hasReopened: boolean }
  | { stage: 'ready'; version: string | null; isOverdue: boolean };

/** `failed` covers no answer from the app's address, and a version that is there but couldn't be fetched. */
export type CheckResult = 'found' | 'newest' | 'failed';

export interface Updates {
  version: string;
  state: Store<UpdateState>;
  check(): Promise<CheckResult>;
  /** Reopens the app on the new version. Saved data stays. */
  switchNow(): void;
  /** Whether nobody has touched the app for a while, or the user has only just come back to it. */
  isQuiet(): boolean;
  /** Opens the app afresh, for a download that is going nowhere. Saved data stays. */
  reopen(): void;
}

/**
 * Opens the page afresh, and tries again while this page is still here. In Muz Core, Safari's engine once took on a new version and
 * then never opened the page again, which left "Updating…" up for good (seen once in several hundred runs, 31 December 2026).
 */
export function reopenForSure(reload = () => location.reload()): void {
  reload();
  let triesLeft = MORE_TRIES;
  const again = setInterval(() => {
    reload();
    triesLeft -= 1;
    if (triesLeft === 0) clearInterval(again);
  }, STILL_HERE_AFTER);
}

/**
 * Moves to a version that has already downloaded, before the app shows anything. True if the page is about to reopen.
 * Left alone when Google has just sent the user back, because its answer is in the address and works only once.
 */
export async function switchBeforeStart(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller || /[#&]state=/.test(location.hash)) return false;
  const waiting = (await within(SWITCH_WITHIN, navigator.serviceWorker.getRegistration()))?.waiting;
  if (!waiting) return false;
  const hasSwitched = await new Promise<boolean>((resolve) => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), { once: true });
    setTimeout(() => resolve(false), SWITCH_WITHIN);
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  if (hasSwitched) reopenForSure();
  return hasSwitched;
}

/**
 * New versions download by themselves in the background, and the app switches at the first quiet moment
 * when `mayReopen` says nothing is half done. The user can also switch at once.
 *
 * An iPhone that put the app to sleep seems able to cut it off from its downloads. It then hears nothing more: a
 * download looks endless, or a new version never takes over. Closing the app fixed it, so the app opens itself afresh.
 *
 * An iPad was cut off earlier still: its browser found nothing, or never answered, though a new version was out
 * (29 December 2026). So each check also reads the published version number and trusts that over the browser.
 *
 * A download that never ends outlives opening afresh, and holds up every later version and even letting go of the
 * version held (seen in Chromium, 31 December 2026). `worker-fetch.js` ends one it can. For the rest only closing the
 * app fully is known to help, so the user is told that as soon as opening afresh hasn't.
 */
export function createUpdates(version: string, mayReopen: () => boolean, reopen: () => void = reopenForSure): Updates {
  const state = createStore<UpdateState>({ stage: 'current' });
  let registration: ServiceWorkerRegistration | undefined;
  let isSwitching = false;
  let watching: ReturnType<typeof setInterval> | undefined;
  let takingOver: ReturnType<typeof setTimeout> | undefined;
  let waitingLong: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let looks = 0;
  let lookingAgain: ReturnType<typeof setTimeout> | undefined;
  /** A newer version is out, but the browser hasn't brought it. The app then says it is ready, and gets it by reopening. */
  let isCutOff = false;
  /** The new version has arrived, but only the worker in use can see it. This page has lost touch with it. */
  let isOutOfTouch = false;

  /** Opening afresh can be what brought the new version here. Letting it take over is then a step not tried yet. */
  const isNewStep = () => Boolean(registration?.waiting) && !isCutOff && !wasReopenedToSwitch();

  const quietMoment = createQuietMoment({
    isWanted: () => !isSwitching && (state.get().stage === 'ready' || isStuck()) && (isNewStep() || !hasJustReopenedFrom(version)) && !(isCutOff && hasReopenedFrom(version)),
    isAllowed: () => !document.hidden && mayReopen(),
    run: () => (isStuck() ? reopenStuck() : switchNow()),
  });

  function isStuck(): boolean {
    const now = state.get();
    return now.stage === 'downloading' && now.isSlow;
  }

  function reopenStuck(): void {
    isSwitching = true;
    noteReopening(version, registration?.waiting != null || isOutOfTouch);
    reopen();
  }

  /**
   * Opening afresh is the gentlest, so it comes first. If this version has already tried that, the browser lets go of
   * the version it holds and loads the app from its address. Saved data is kept apart from that, so it stays.
   */
  async function switchCutOff(): Promise<void> {
    if (hasReopenedFrom(version)) {
      // Without its stored copy the app needs the internet to open, so make sure that all of it is there.
      if ((await publishedVersion()) === null || !(await isWholeOnline())) {
        isSwitching = false;
        isCutOff = false;
        return state.set({ stage: 'current' });
      }
      await within(ANSWER_WITHIN, registration?.unregister());
    }
    reopenStuck();
  }

  function switchNow(): void {
    isSwitching = true;
    if (registration?.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else if (isOutOfTouch) navigator.serviceWorker.controller?.postMessage({ type: 'PASS_ON_SKIP_WAITING' });
    else return isCutOff ? void switchCutOff() : reopenStuck();
    // The new version should take over at once. If not, opening afresh gives it another chance to.
    takingOver = setTimeout(reopenStuck, SWITCH_WITHIN);
  }

  /** Whatever keeps it from taking over, known or not, Home says so once it is overdue. */
  function sayReady(published: string | null): void {
    clearTimeout(waitingLong);
    state.set({ stage: 'ready', version: published, isOverdue: hasReopenedFrom(version) && !isNewStep() });
    waitingLong = setTimeout(() => {
      const now = state.get();
      if (now.stage === 'ready') state.set({ ...now, isOverdue: true });
    }, OVERDUE_AFTER);
  }

  /** Ready at once. The number is only for show, so nothing waits for it. */
  function announce(): void {
    clearInterval(watching);
    failures = 0;
    isCutOff = false;
    sayReady(null);
    void publishedVersion().then((published) => {
      const now = state.get();
      if (published && now.stage === 'ready') state.set({ ...now, version: published });
    });
  }

  /**
   * False while the first version ever is being stored, because there is nothing to update from. After that, a page can
   * still have no controller: a new copy of the app has none until it is opened a second time (seen on an iPhone with
   * Muz Core, 31 December 2026).
   */
  const isStored = () => navigator.serviceWorker.controller !== null || Boolean(registration?.active);

  function follow(worker: ServiceWorker | null | undefined, isHeldOver = false): void {
    if (!worker) return;
    clearInterval(watching);
    isCutOff = false;
    isOutOfTouch = false;
    const startedAt = Date.now();
    const hasReopened = hasReopenedFrom(version);
    // Still going after opening afresh, so it was slow already. Another silent minute would look stuck.
    state.set({ stage: 'downloading', isSlow: isHeldOver, hasReopened });

    const look = () => {
      if (state.get().stage !== 'downloading') return;
      if (registration?.waiting) return announce();
      if (worker.state === 'redundant') return retryLater();
      if (worker.state !== 'installing') return announce();
      // Asked only until the app has opened itself again. After that, what helps is closing it, and Home says so.
      if (!hasReopened) void isWaitingUnseen().then((isWaiting) => {
        if (!isWaiting || state.get().stage !== 'downloading') return;
        announce();
        isOutOfTouch = true;
      });
      if (Date.now() - startedAt >= SLOW_AFTER) state.set({ stage: 'downloading', isSlow: true, hasReopened });
    };
    worker.addEventListener('statechange', look);
    watching = setInterval(look, LOOK_EVERY);
  }

  function retryLater(): void {
    clearInterval(watching);
    // A newer version still has its own turn.
    if (registration?.installing) return follow(registration.installing);
    state.set({ stage: 'current' });
    const wait = RETRY_AFTER[failures];
    failures += 1;
    if (wait !== undefined) setTimeout(() => void look(), wait);
  }

  /** Asks for the browser's record of this app's versions. It may never answer, so nothing else waits for it. */
  async function connect(): Promise<void> {
    const found = await within(ANSWER_WITHIN, navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }));
    if (!found || registration) return;
    registration = found;
    registration.addEventListener('updatefound', () => { if (isStored()) follow(registration?.installing); });
    if (!isStored()) return;
    if (registration.waiting) announce();
    follow(registration.installing, hasReopenedFrom(version));
  }

  async function start(): Promise<void> {
    if (!canUpdate()) return;
    const hadController = navigator.serviceWorker.controller !== null;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isSwitching) {
        clearTimeout(takingOver);
        return reopen();
      }
      // Another window switched, which leaves this one an old page on the new version's files.
      if (hadController) announce();
    });
    setInterval(() => void look(), CHECK_EVERY);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      void look();
      quietMoment.cameBack();
    });
    // A finger resting on a chart still moves a little.
    for (const event of ['pointerdown', 'pointermove', 'touchmove', 'keydown', 'input', 'wheel']) window.addEventListener(event, quietMoment.touched, { passive: true });
    quietMoment.start();
    await connect();
    // Always, because a new version can take over just as this page opens. Nothing here hears of that, so an old page would
    // stay until the next look, half an hour later (seen in Muz Core, 31 December 2026). It also shows whether opening afresh worked.
    void look(true);
  }

  /** `isPatient` is for a look that the user didn't ask for. It waits for later ones before it says that something is wrong. */
  async function find(isPatient: boolean): Promise<CheckResult> {
    if (!canUpdate()) return 'newest';
    if (!registration) await connect();
    const [, published] = await Promise.all([within(ANSWER_WITHIN, registration?.update()), publishedVersion()]);
    // A device that slept can miss the events that say a version is on its way or here.
    if (state.get().stage === 'current' && registration?.waiting && isStored()) announce();
    if (state.get().stage === 'current' && isStored()) follow(registration?.installing);
    if (state.get().stage !== 'current') return 'found';

    if (published === null) return 'failed';
    if (!isNewer(published, version)) return 'newest';
    // A failed download has its own tries first.
    if (failures > 0 && failures <= RETRY_AFTER.length) return 'failed';
    // The first version to be stored can be newer than this page. Opening afresh before it is here would only bring this one back.
    if (registration?.installing) {
      follow(registration.installing);
      return 'found';
    }
    if (isPatient && lookAgainLater()) return 'found';
    isCutOff = true;
    sayReady(published);
    return 'found';
  }

  /** False once it has looked often enough. */
  function lookAgainLater(): boolean {
    if (lookingAgain) return true;
    const wait = LOOK_AGAIN_AFTER[looks];
    if (wait === undefined) return false;
    looks += 1;
    lookingAgain = setTimeout(() => {
      lookingAgain = undefined;
      void look();
    }, wait);
    return true;
  }

  /** The app's own look. On its first find it opens afresh at once, but not while it is still opening, or if that was tried. */
  const look = (isOpening = false) => find(isOpening || hasReopenedFrom(version));
  const check = () => find(false);

  void start().catch(() => undefined);

  return {
    version,
    state,
    check,
    switchNow,
    isQuiet: quietMoment.isQuiet,
    reopen: reopenStuck,
  };
}

/** Gives undefined if there is no answer in time, or it fails. A phone that has slept may never answer. */
function within<T>(time: number, answer: Promise<T> | undefined): Promise<T | undefined> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(undefined), time);
    Promise.resolve(answer).then(resolve, () => resolve(undefined));
  });
}

/**
 * Asks the worker in use whether a new version is waiting, because an iPhone page can miss that: one sat on
 * "Getting update" though closing the app opened the new version at once (31 December 2026).
 */
async function isWaitingUnseen(): Promise<boolean> {
  const { controller } = navigator.serviceWorker;
  if (!controller) return false;
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise<boolean>((resolve) => { port1.onmessage = ({ data }) => resolve(data === true); });
  controller.postMessage({ type: 'IS_ANY_WAITING' }, [port2]);
  // An older worker doesn't know the question.
  const isWaiting = await within(ASK_WITHIN, answer);
  port1.close();
  return isWaiting === true;
}

function canUpdate(): boolean {
  return 'serviceWorker' in navigator && import.meta.env.PROD;
}

/** Compares numbers such as 0.9.1 and 0.10.0 part by part. */
function isNewer(published: string, current: string): boolean {
  return published.localeCompare(current, 'en', { numeric: true }) > 0;
}

/** Kept only until the app is closed. `isToSwitch` is false when the new version wasn't here yet, so opening afresh was to get it. */
function noteReopening(version: string, isToSwitch: boolean): void {
  sessionStorage.setItem(REOPENED_KEY, String(Date.now()));
  sessionStorage.setItem(REOPENED_FROM_KEY, version);
  sessionStorage.setItem(REOPENED_TO_SWITCH_KEY, String(isToSwitch));
}

/** True if this version has already opened itself afresh, and is still here. */
function hasReopenedFrom(version: string): boolean {
  return sessionStorage.getItem(REOPENED_FROM_KEY) === version;
}

function wasReopenedToSwitch(): boolean {
  return sessionStorage.getItem(REOPENED_TO_SWITCH_KEY) !== 'false';
}

/** An older version's try brought this one, so it worked, and must not delay the next version. */
function hasJustReopenedFrom(version: string): boolean {
  return hasReopenedFrom(version) && Date.now() - Number(sessionStorage.getItem(REOPENED_KEY)) < REOPEN_AGAIN_AFTER;
}

async function publishedVersion(): Promise<string | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store', signal: AbortSignal.timeout(ANSWER_WITHIN) });
    const { version } = (await response.json()) as { version?: unknown };
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}

/**
 * True if the site gives a page and that page's script. Just after a release it can still give the page of the version
 * before, whose script is gone. `start-help.js` asks the same, but can't share this, because it runs when the app can't.
 */
async function isWholeOnline(): Promise<boolean> {
  // The stored files answer for the usual address, so this adds something they don't know.
  const ask = (address: string, method: string) => fetch(`${address}?fresh=${Date.now()}`, { cache: 'no-store', method, signal: AbortSignal.timeout(ANSWER_WITHIN) });
  try {
    const page = await ask(import.meta.env.BASE_URL, 'GET');
    const script = page.ok && /<script type="module"[^>]* src="([^"]+)"/.exec(await page.text())?.[1];
    return Boolean(script) && (await ask(script || '', 'HEAD')).ok;
  } catch {
    return false;
  }
}
