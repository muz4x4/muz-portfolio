export type Limited = <T>(task: () => Promise<T>, priority?: 'normal' | 'urgent') => Promise<T>;

/** Spaces requests out so no more than `limit` start in any `period`, as free plans require. */
export function createRateLimiter(limit: number, period: number): Limited {
  const queue: (() => void)[] = [];
  let starts: number[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  function runNext(): void {
    clearTimeout(timer);
    const now = Date.now();
    starts = starts.filter((start) => now - start < period);
    while (queue.length > 0 && starts.length < limit) {
      starts.push(now);
      queue.shift()?.();
    }
    const oldest = starts[0];
    if (queue.length > 0 && oldest !== undefined) timer = setTimeout(runNext, oldest + period - now);
  }

  return (task, priority = 'normal') =>
    new Promise((resolve, reject) => {
      const start = () => void task().then(resolve, reject);
      if (priority === 'urgent') queue.unshift(start);
      else queue.push(start);
      runNext();
    });
}
