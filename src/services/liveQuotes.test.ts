import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createIndicator, createInstrument, type Instrument, type Quote } from '../domain';
import type { QuoteEvents, QuoteProviderFactory } from '../providers';
import { createLiveQuotes } from './liveQuotes';
import { createKeyedStore } from './store';

const bitcoin = createInstrument('crypto', 'BTC', '', 'AUD');
const solana = createInstrument('crypto', 'SOL', '', 'AUD');
const stock = createInstrument('stock', 'DEMO1', '', 'USD');

/** A provider the test controls. */
function fake() {
  const state = { events: undefined as QuoteEvents | undefined, wanted: [] as readonly Instrument[], stopped: false };
  const factory: QuoteProviderFactory = (events) => {
    state.events = events;
    state.stopped = false;
    return { id: 'fake', setInstruments: (list) => void (state.wanted = list), stop: () => void (state.stopped = true) };
  };
  return { state, factory, ids: () => state.wanted.map((i) => i.id) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setUp() {
  const main = fake();
  const spare = fake();
  const stocks = fake();
  const quotes = createKeyedStore<Quote>(0);
  const live = createLiveQuotes({ cryptoQuotes: [main.factory, spare.factory], stockQuotes: [stocks.factory], indicatorQuotes: [] }, quotes);
  live.start();
  live.setInstruments([bitcoin, solana, stock]);
  return { main, spare, stocks, quotes, live };
}

describe('live quotes', () => {
  it('sends each kind of instrument to its first-choice provider', () => {
    const { main, spare, stocks } = setUp();
    expect(main.ids()).toEqual([bitcoin.id, solana.id]);
    expect(stocks.ids()).toEqual([stock.id]);
    expect(spare.state.events).toBeUndefined(); // The spare isn't even contacted.
  });

  it('moves one coin to the spare when the first choice lacks it', () => {
    const { main, spare } = setUp();
    main.state.events?.onNotCovered(solana.id);
    expect(main.ids()).toEqual([bitcoin.id]);
    expect(spare.ids()).toEqual([solana.id]);
  });

  it('uses the spare during an outage and goes back afterwards', () => {
    const { main, spare } = setUp();
    main.state.events?.onStatus('live');
    main.state.events?.onStatus('down');
    vi.advanceTimersByTime(9_000);
    expect(spare.ids()).toEqual([]);
    vi.advanceTimersByTime(1_000);
    expect(spare.ids()).toEqual([bitcoin.id, solana.id]);
    expect(main.ids()).toEqual([bitcoin.id, solana.id]); // Still trying.
    main.state.events?.onStatus('live');
    expect(spare.ids()).toEqual([]);
  });

  it('keeps yesterday’s price from a spare that sends no previous close', () => {
    const { main, spare, quotes } = setUp();
    main.state.events?.onSnapshot(bitcoin.id, { price: 100, time: 1, previousClose: 90 });
    main.state.events?.onStatus('down');
    vi.advanceTimersByTime(10_000);
    spare.state.events?.onSnapshot(bitcoin.id, { price: 101, time: 2, previousClose: null });
    expect(quotes.get(bitcoin.id)).toMatchObject({ price: 101, previousClose: 90 });
  });

  it('says it is offline only when every provider is down', () => {
    const { main, spare, stocks, live } = setUp();
    main.state.events?.onStatus('live');
    stocks.state.events?.onStatus('live');
    stocks.state.events?.onStatus('down');
    vi.advanceTimersByTime(10_000);
    expect(live.connection.get()).toBe('live');
    main.state.events?.onStatus('down');
    vi.advanceTimersByTime(10_000);
    spare.state.events?.onStatus('down');
    vi.advanceTimersByTime(10_000);
    expect(live.connection.get()).toBe('down');
  });

  it('stops everything when paused and picks up where it left off', () => {
    const { main, stocks, live } = setUp();
    live.stop();
    expect([main.state.stopped, stocks.state.stopped]).toEqual([true, true]);
    live.start();
    expect(main.ids()).toEqual([bitcoin.id, solana.id]);
  });

  it('remembers that the stock key was refused', () => {
    const { stocks, live } = setUp();
    stocks.state.events?.onKeyRefused();
    expect(live.isKeyRefused.get()).toBe(true);
  });
});

it('keeps why an indicator has no level until one comes, and stops asking for one the plan lacks', () => {
  const levels = fake();
  const [index, other] = [createIndicator('DEMO500'), createIndicator('DEMOVIX')];
  const live = createLiveQuotes({ cryptoQuotes: [], stockQuotes: [], indicatorQuotes: [levels.factory] }, createKeyedStore<Quote>(0));
  live.start();
  live.setInstruments([index, other]);
  levels.state.events?.onIndicatorProblem?.(index.id, 'not-covered');
  levels.state.events?.onNotCovered(index.id);
  levels.state.events?.onIndicatorProblem?.(other.id, 'too-many-requests');
  expect([...live.indicatorProblems.get()]).toEqual([[index.id, 'not-covered'], [other.id, 'too-many-requests']]);
  expect(levels.ids()).toEqual([other.id]);
  levels.state.events?.onSnapshot(other.id, { price: 17, time: 1, previousClose: null });
  expect([...live.indicatorProblems.get().keys()]).toEqual([index.id]);
});
