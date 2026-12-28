import type { DriveSync } from './driveSync';
import type { GoogleSignIn } from './googleSignIn';
import type { Store } from './store';
import type { Workspace } from './workspace';

const SYNC_EVERY = 30_000;
/** Groups a few quick changes, such as a trade and its cash. */
const SYNC_AFTER_CHANGE = 1_000;
const CHECK_SIGN_IN_EVERY = 60_000;
/** Opening a screen checks Drive first, so a change starts from the newest data. */
const FRESH_FOR = 10_000;
/** Leaving these for a moment interrupts nothing. */
const RESTFUL = /^(#\/?(home|stock\/.*|graph\/.*|drive)?)?$/;

/** Decides when to sync and when to renew the sign-in, from the clock and what the browser reports. */
export function scheduleDriveSync(drive: DriveSync, signIn: GoogleSignIn, workspace: Store<Workspace>, real: Workspace['portfolio']): void {
  let touchedAt = 0;
  let checkedAt = 0;
  let changeTimer: ReturnType<typeof setTimeout> | undefined;

  const isOn = () => drive.state.get().stage === 'on';
  const sync = () => {
    if (!isOn()) return;
    checkedAt = Date.now();
    void drive.sync();
  };

  // Renewing means leaving the page and coming straight back, so nothing may be half done.
  const mayLeave = () => isOn() && !document.hidden && navigator.onLine && workspace.get().mode === 'real' && RESTFUL.test(location.hash)
    && real.saveProblem.get() === null && real.steps.get().past.length + real.steps.get().undone.length === 0
    && document.querySelector('[role="alertdialog"], [aria-busy="true"], input:focus, textarea:focus') === null;
  const renew = () => {
    const startedAt = Date.now();
    if (mayLeave()) void signIn.renewQuietly(() => mayLeave() && touchedAt < startedAt);
  };

  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(event, () => (touchedAt = Date.now()), { passive: true });
  real.subscribe(() => {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(sync, SYNC_AFTER_CHANGE);
  });
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  window.addEventListener('hashchange', () => {
    if (Date.now() - checkedAt > FRESH_FOR) sync();
  });
  document.addEventListener('visibilitychange', () => {
    // On the way out as well, so what was just done isn't left waiting on this device.
    sync();
    if (!document.hidden) renew();
  });
  setInterval(() => {
    if (!document.hidden) sync();
  }, SYNC_EVERY);
  setInterval(() => {
    if (Date.now() - touchedAt > CHECK_SIGN_IN_EVERY) renew();
  }, CHECK_SIGN_IN_EVERY);

  sync();
  renew();
}
