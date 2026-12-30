import type { CurrencyCode, DailySeries, Instrument, IntradaySpan, IsoDate, PricePoint, Snapshot, Timestamp } from '../domain';
import type { Turn } from './turn';

/**
 * The shared shape of every price source. Nothing outside this folder may know which
 * provider is in use. To add one, write a module here and list it in providerConfig.ts.
 */

export type ConnectionStatus = 'connecting' | 'live' | 'down';

export interface QuoteEvents {
  /** One trade, as it happens. */
  onTrade(instrumentId: string, trade: PricePoint): void;
  /** The latest price with its previous close, as reported when asked. */
  onSnapshot(instrumentId: string, snapshot: Snapshot): void;
  onStatus(status: ConnectionStatus): void;
  /** This provider has no price for the instrument, so a fallback should be used. */
  onNotCovered(instrumentId: string): void;
  /** Why there is no new level for an indicator. The next snapshot ends it. */
  onIndicatorProblem?(instrumentId: string, reason: IndicatorProblem): void;
  /** The provider refused the user's key. */
  onKeyRefused(): void;
}

export interface QuoteProvider {
  readonly id: string;
  /** May be called again at any time, with the full list of what is wanted now. */
  setInstruments(instruments: readonly Instrument[]): void;
  stop(): void;
}

export type QuoteProviderFactory = (events: QuoteEvents) => QuoteProvider;

export interface HistoryProvider {
  /** Daily closes, from a date or as far back as the provider goes. */
  daily(instrument: Instrument, from: IsoDate | null): Promise<DailySeries>;
  /** Prices a minute apart for the last few hours, or five minutes apart for the last week. */
  intraday(instrument: Instrument, span: IntradaySpan, turn?: Turn): Promise<{ currency: CurrencyCode; points: PricePoint[] }>;
}

export interface RateProvider {
  /** How much `to` one unit of `from` buys. */
  latest(from: CurrencyCode, to: CurrencyCode): Promise<{ rate: number; time: Timestamp }>;
}

export interface RateHistoryProvider {
  daily(from: CurrencyCode, to: CurrencyCode, start: IsoDate): Promise<DailySeries>;
}

export interface SearchResult {
  symbol: string;
  name: string;
  /** The provider's own word for it, such as `Common Stock`, where it gives one. */
  type?: string;
}

export interface SymbolSearch {
  search(text: string): Promise<SearchResult[]>;
}

/** Whether the user's plan has this indicator. Throws a ProviderError if that can't be found out now. */
export type IndicatorCheck = (indicator: Instrument) => Promise<boolean>;

export type ProviderFailure = 'key-refused' | 'too-many-requests' | 'not-covered' | 'unreachable';

/** `empty` is an answer with no level in it. */
export type IndicatorProblem = ProviderFailure | 'empty';

export class ProviderError extends Error {
  override name = 'ProviderError';
  constructor(readonly reason: ProviderFailure) {
    super(reason);
  }
}
