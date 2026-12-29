/** The parts of the browser used here, so tests can stand in for them. */
interface Parts {
  /** Missing on a device or version that can't do it. */
  wakeLock: Pick<WakeLock, 'request'> | undefined;
  page: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
}

/**
 * Asks the device to keep its screen on until the returned function is called. The device drops the
 * request when the app is hidden, and can refuse it, for example in Low Power Mode. So it asks again on
 * coming back and at every touch. `onChange` says whether the screen is being kept on.
 */
export function stayAwake(onChange: (isAwake: boolean) => void, { wakeLock, page }: Parts = { wakeLock: navigator.wakeLock, page: document }): () => void {
  let lock: WakeLockSentinel | null = null;
  let isAsking = false;
  let isStopped = false;

  async function ask(): Promise<void> {
    if (!wakeLock) return onChange(false);
    if (isStopped || isAsking || page.visibilityState !== 'visible' || (lock && !lock.released)) return;
    isAsking = true;
    try {
      const given = await wakeLock.request('screen');
      if (isStopped) return void given.release();
      lock = given;
      given.addEventListener('release', () => isStopped || page.visibilityState !== 'visible' || onChange(false));
      onChange(true);
    } catch {
      if (!isStopped) onChange(false);
    } finally {
      isAsking = false;
    }
  }

  const askAgain = () => void ask();
  page.addEventListener('visibilitychange', askAgain);
  page.addEventListener('pointerdown', askAgain);
  askAgain();

  return () => {
    isStopped = true;
    page.removeEventListener('visibilitychange', askAgain);
    page.removeEventListener('pointerdown', askAgain);
    void lock?.release();
  };
}
