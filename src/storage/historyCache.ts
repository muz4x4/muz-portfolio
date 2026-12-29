import type { IntradaySpan } from '../domain';
import type { Database, SavedIntraday, SavedSamples, SavedSeries } from './database';

/** Downloaded prices, kept so charts open at once and free download limits go further. */
export interface HistoryCache {
  getSeries(id: string): Promise<SavedSeries | undefined>;
  putSeries(id: string, saved: SavedSeries): Promise<void>;
  allSeries(): Promise<Record<string, SavedSeries>>;
  getSamples(id: string): Promise<SavedSamples | undefined>;
  putSamples(id: string, saved: SavedSamples): Promise<void>;
  getIntraday(id: string, span: IntradaySpan): Promise<SavedIntraday | undefined>;
  putIntraday(id: string, span: IntradaySpan, saved: SavedIntraday): Promise<void>;
}

export function createHistoryCache(database: Database): HistoryCache {
  return {
    getSeries: (id) => database.get('dailySeries', id),
    putSeries: async (id, saved) => {
      await database.put('dailySeries', saved, id);
    },
    async allSeries() {
      // One transaction, so the ids and what they name can't drift apart.
      const { store } = database.transaction('dailySeries');
      const [ids, saved] = await Promise.all([store.getAllKeys(), store.getAll()]);
      return Object.fromEntries(ids.flatMap((id, place) => (saved[place] ? [[id, saved[place]]] : [])));
    },
    getSamples: (id) => database.get('samples', id),
    putSamples: async (id, saved) => {
      await database.put('samples', saved, id);
    },
    getIntraday: (id, span) => database.get('intraday', `${id} ${span}`),
    putIntraday: async (id, span, saved) => {
      await database.put('intraday', saved, `${id} ${span}`);
    },
  };
}

export function createMemoryHistoryCache(): HistoryCache {
  const series = new Map<string, SavedSeries>();
  const samples = new Map<string, SavedSamples>();
  const intraday = new Map<string, SavedIntraday>();
  return {
    getSeries: async (id) => series.get(id),
    putSeries: async (id, saved) => void series.set(id, saved),
    allSeries: async () => Object.fromEntries(series),
    getSamples: async (id) => samples.get(id),
    putSamples: async (id, saved) => void samples.set(id, saved),
    getIntraday: async (id, span) => intraday.get(`${id} ${span}`),
    putIntraday: async (id, span, saved) => void intraday.set(`${id} ${span}`, saved),
  };
}
