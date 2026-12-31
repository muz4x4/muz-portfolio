/** Far longer than any save takes. */
const LONGEST_SAVE = 15;
const SECOND = 1_000;

/** The browser never said whether a save worked. The message says what to do, in words for the user. */
export class StuckSaveError extends Error {
  override name = 'StuckSaveError';
  constructor() {
    super('This device has stopped saving. Close the app fully and open it again, then check that your last change is there.');
  }
}

/**
 * Stops waiting for a save that never ends, or whatever waits for it would run for ever. An iPad's storage did this
 * (1 January 2027). It counts seconds the app was awake, because all of an app's saves wait while the device pauses it.
 * The save itself can't be taken back, so until it ends, later ones fail at once rather than queue behind it.
 */
export function createSaveLimit(): <T>(save: () => Promise<T>) => Promise<T> {
  const stuck = new Set<symbol>();

  return (save) => {
    if (stuck.size > 0) return Promise.reject(new StuckSaveError());
    const id = Symbol('save');
    return new Promise((resolve, reject) => {
      let seconds = 0;
      const timer = setInterval(() => {
        seconds += 1;
        if (seconds < LONGEST_SAVE) return;
        clearInterval(timer);
        stuck.add(id);
        reject(new StuckSaveError());
      }, SECOND);
      void save().then(resolve, reject).finally(() => {
        clearInterval(timer);
        stuck.delete(id);
      });
    });
  };
}
