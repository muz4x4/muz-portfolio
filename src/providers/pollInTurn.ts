import type { Instrument } from '../domain';

/**
 * Asks about one instrument at a time, round and round, waiting between each.
 * Waits for an answer before asking again, so a slow connection never builds a queue.
 */
export function pollInTurn(ask: (instrument: Instrument) => Promise<void>, waitTime: (count: number) => number) {
  let queue: Instrument[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isAsking = false;
  let isStopped = false;

  async function askNext(): Promise<void> {
    const next = queue.shift();
    if (!next || isStopped) return;
    queue.push(next);
    isAsking = true;
    await ask(next);
    isAsking = false;
    if (!isStopped) timer = setTimeout(() => void askNext(), waitTime(queue.length));
  }

  return {
    setInstruments(instruments: readonly Instrument[]): void {
      const wanted = new Set(instruments.map((instrument) => instrument.id));
      const known = new Set(queue.map((instrument) => instrument.id));
      const added = instruments.filter((instrument) => !known.has(instrument.id));
      // New ones go first, so they get a price straight away.
      queue = [...added, ...queue.filter((instrument) => wanted.has(instrument.id))];
      if (added.length > 0 && !isAsking) {
        clearTimeout(timer);
        void askNext();
      }
    },
    stop(): void {
      isStopped = true;
      clearTimeout(timer);
    },
  };
}
