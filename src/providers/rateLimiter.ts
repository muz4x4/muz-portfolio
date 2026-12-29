import type { Turn, Urgency } from './turn';

export type Limited = <T>(task: () => Promise<T>, turn?: Turn) => Promise<T>;

const ORDER: Record<Urgency, number> = { now: 0, next: 1, last: 2 };

/**
 * Spaces requests out so no more than `limit` start in any `period`, as free plans require.
 * Work that nobody is waiting for leaves `spare` of them free, so that a graph opened meanwhile needn't wait for the next period.
 */
export function createRateLimiter(limit: number, period: number, spare = 0): Limited {
  const queue: { turn: Turn; start(): void }[] = [];
  let starts: number[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  function runNext(): void {
    clearTimeout(timer);
    const now = Date.now();
    starts = starts.filter((start) => now - start < period);
    for (let waiting = mostUrgent(); waiting; waiting = mostUrgent()) {
      const room = waiting.turn.urgency === 'last' ? limit - spare : limit;
      // Once this one is too old to count, there is room.
      const inTheWay = starts.at(-room);
      if (inTheWay !== undefined) {
        timer = setTimeout(runNext, inTheWay + period - now);
        return;
      }
      starts.push(now);
      queue.splice(queue.indexOf(waiting), 1);
      waiting.start();
    }
  }

  /** In the order they were asked for, except that the newest of those wanted `now` is the one on the screen. */
  function mostUrgent() {
    const [first] = queue.toSorted((a, b) => ORDER[a.turn.urgency] - ORDER[b.turn.urgency]);
    return first?.turn.urgency === 'now' ? queue.findLast(({ turn }) => turn.urgency === 'now') : first;
  }

  return (task, turn = { urgency: 'last' }) =>
    new Promise((resolve, reject) => {
      turn.onRaised = runNext;
      queue.push({ turn, start: () => void task().then(resolve, reject) });
      runNext();
    });
}

/** Moves a request that is still waiting further forward. It never goes back. */
export function raise(turn: Turn, urgency: Urgency): void {
  if (ORDER[urgency] >= ORDER[turn.urgency]) return;
  turn.urgency = urgency;
  turn.onRaised?.();
}
