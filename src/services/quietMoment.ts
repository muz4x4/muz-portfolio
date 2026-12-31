const LOOK_EVERY = 1_000;
/** How long since the last touch before the user counts as only looking. */
export const QUIET_FOR = 10_000;

interface Parts {
  isWanted(): boolean;
  /** False while something is half done. It is asked again shortly after. */
  isAllowed(): boolean;
  run(): void;
}

/** Runs something at the first moment when nobody is touching the app and nothing is half done. */
export function createQuietMoment({ isWanted, isAllowed, run }: Parts) {
  let quietFrom = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  function look(): void {
    if (isWanted() && Date.now() >= quietFrom && isAllowed()) run();
  }

  return {
    start() {
      timer ??= setInterval(look, LOOK_EVERY);
      look();
    },
    touched() {
      quietFrom = Date.now() + QUIET_FOR;
    },
    /** Whether the user has paused. */
    isQuiet: () => Date.now() >= quietFrom,
    /** The user has just come back and hasn't started anything, so there is no need to wait. */
    cameBack() {
      quietFrom = 0;
      look();
    },
  };
}
