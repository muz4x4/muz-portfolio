import type { DriveSync } from './driveState';
import type { GoogleSignIn } from './googleSignIn';
import type { PortfolioStore } from './portfolioStore';

const SYNC_EVERY = 30_000;
/** Groups a few quick changes, such as a trade and its cash. */
const SYNC_AFTER_CHANGE = 1_000;
const CHECK_SIGN_IN_EVERY = 60_000;
/** Opening a screen checks Drive first, so a change starts from the newest data. */
const FRESH_FOR = 10_000;

/** Decides when to sync and when to renew the sign-in, from the clock and what the browser reports. */
export function scheduleDriveSync(drive: DriveSync, signIn: GoogleSignIn, real: PortfolioStore, isResting: () => boolean): void {
  let touchedAt = 0;
  let checkedAt = 0;
  let changeTimer: ReturnType<typeof setTimeout> | undefined;

  const isOn = () => drive.state.get().stage === 'on';
  const sync = () => {
    if (!isOn()) return;
    checkedAt = Date.now();
    void drive.sync();
  };

  // Renewing means leaving the page and coming straight back, so nothing may be half done. It asks for itself whether Google is there.
  const mayLeave = () => isOn() && !document.hidden && isResting();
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
