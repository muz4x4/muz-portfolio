const LOOK_EVERY = 400;
const GIVE_UP_AFTER = 15_000;

interface Parts {
  isWanted(): boolean;
  /** False while something is half done. It is asked again shortly after. */
  isAllowed(): boolean;
  run(): void;
}

/**
 * Runs something once, in the first moments after the app opens or comes back. A touch ends the wait,
 * because from then on the user is doing something.
 */
export function createQuietMoment({ isWanted, isAllowed, run }: Parts) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);

  function look(tries: number): void {
    if (isWanted() && isAllowed()) return run();
    if (tries > 0) timer = setTimeout(() => look(tries - 1), LOOK_EVERY);
  }

  return {
    start() {
      stop();
      look(GIVE_UP_AFTER / LOOK_EVERY);
    },
    stop,
  };
}
