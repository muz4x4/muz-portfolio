/** Long enough that the user has come back for a new look, not from a moment in another app. */
const AWAY_FOR = 30 * 60_000;

/**
 * Runs when the user comes back after a while. A phone often keeps the app going behind others, so tapping its
 * icon isn't always a new start.
 */
export function onReturn(run: () => void): void {
  let leftAt: number | null = null;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      leftAt ??= Date.now();
      return;
    }
    if (leftAt !== null && Date.now() - leftAt >= AWAY_FOR) run();
    leftAt = null;
  });
}
