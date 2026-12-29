import type { PricePoint, Quote, Timestamp } from '../domain';
import type { HistoryCache } from '../storage';

const BUCKET = 5 * 60_000;
/** Fine enough for a chart of the last hour. Kept in memory only. */
const RECENT_BUCKET = 10_000;
const RECENT_KEPT_FOR = 4 * 3_600_000;
const KEPT_FOR = 4 * 86_400_000;

/**
 * Remembers prices the app sees live, one for each five minutes. Free price history leaves
 * out the hours before and after the main session, so this fills in what it can.
 */
export interface PriceSamples {
  load(instrumentIds: readonly string[]): Promise<void>;
  record(instrumentId: string, quote: Quote): void;
  of(instrumentId: string): readonly PricePoint[];
  /** Prices seconds apart, for the last few hours. */
  recent(instrumentId: string): readonly PricePoint[];
  save(): Promise<void>;
}

export function createPriceSamples(cache: HistoryCache, now: () => Timestamp = Date.now): PriceSamples {
  const samples = new Map<string, PricePoint[]>();
  const recent = new Map<string, PricePoint[]>();
  const unsaved = new Set<string>();

  /** Added in place, because prices can arrive many times a second. */
  function addRecent(id: string, point: PricePoint): void {
    const points = recent.get(id) ?? [];
    recent.set(id, points);
    const last = points.at(-1);
    if (last && point.time < last.time) return;
    if (last && isSameBucket(last, point, RECENT_BUCKET)) points.pop();
    points.push(point);
    while (points[0] && points[0].time < point.time - RECENT_KEPT_FOR) points.shift();
  }

  return {
    async load(instrumentIds) {
      const oldest = now() - KEPT_FOR;
      await Promise.all(
        instrumentIds.map(async (id) => {
          if (samples.has(id)) return;
          const saved = await cache.getSamples(id);
          const live = samples.get(id) ?? [];
          samples.set(id, [...(saved?.points ?? []).filter((point) => point.time >= oldest), ...live]);
        }),
      );
    },
    record(id, quote) {
      const latest = quote.extended ?? quote;
      const point = { time: latest.time, price: latest.price };
      addRecent(id, point);
      const points = samples.get(id) ?? [];
      const last = points.at(-1);
      if (last && point.time < last.time) return;
      samples.set(id, [...(last && isSameBucket(last, point, BUCKET) ? points.slice(0, -1) : points), point]);
      unsaved.add(id);
    },
    of: (id) => samples.get(id) ?? [],
    recent: (id) => recent.get(id) ?? [],
    async save() {
      const ids = [...unsaved];
      unsaved.clear();
      const savedAt = now();
      await Promise.all(ids.map((id) => cache.putSamples(id, { points: samples.get(id) ?? [], savedAt })));
    },
  };
}

function isSameBucket(a: PricePoint, b: PricePoint, size: number): boolean {
  return Math.floor(a.time / size) === Math.floor(b.time / size);
}
