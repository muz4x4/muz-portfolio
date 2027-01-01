import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { exchangeDate } from '../domain';
import { createDemoMarket, DEMO_COMPANIES, demoInstrument } from './demoMarket';

beforeEach(() => void vi.useFakeTimers({ now: Date.parse('2026-01-07T02:00:00Z') }));
afterEach(() => void vi.useRealTimers());

const stock = demoInstrument(0);

it('uses only names that are plainly invented', () => {
  for (const { symbol, name } of DEMO_COMPANIES) {
    expect(symbol).toMatch(/^DEMO\d+$/);
    expect(name).toMatch(/^Demo Company \d+$/);
  }
});

it('gives the same history every time, ending near the live price', async () => {
  const [first, second] = await Promise.all([createDemoMarket().history.daily(stock, null), createDemoMarket().history.daily(stock, null)]);
  expect(first).toEqual(second);
  expect(first.closes.length).toBeGreaterThan(1200);
  const snapshots: number[] = [];
  createDemoMarket().quotes({ onSnapshot: (_id, s) => void snapshots.push(s.price), onTrade: vi.fn(), onStatus: vi.fn(), onNotCovered: vi.fn(), onKeyRefused: vi.fn() }).setInstruments([stock]);
  expect((snapshots[0] ?? 0) / (first.closes.at(-1)?.close ?? 1)).toBeCloseTo(1, 1);
});

it('stays on one day when the market closes while the demo is open, so the live price still belongs to the graph', async () => {
  vi.setSystemTime(Date.parse('2026-01-06T20:59:59Z'));
  const market = createDemoMarket();
  const { points } = await market.history.intraday(stock, 5);
  const onSnapshot = vi.fn();
  const provider = market.quotes({ onSnapshot, onTrade: vi.fn(), onStatus: vi.fn(), onNotCovered: vi.fn(), onKeyRefused: vi.fn() });
  vi.advanceTimersByTime(60_000);
  provider.setInstruments([stock]);
  const [[, { time }]] = onSnapshot.mock.calls as [[string, { time: number }]];
  expect(exchangeDate(time)).toBe(exchangeDate(points.at(-1)?.time ?? 0));
  provider.stop();
});

it('keeps prices moving, and stops when told', () => {
  const onSnapshot = vi.fn();
  const provider = createDemoMarket().quotes({ onSnapshot, onTrade: vi.fn(), onStatus: vi.fn(), onNotCovered: vi.fn(), onKeyRefused: vi.fn() });
  provider.setInstruments([stock]);
  vi.advanceTimersByTime(10_000);
  expect(onSnapshot.mock.calls.length).toBeGreaterThanOrEqual(3);
  provider.stop();
  const calls = onSnapshot.mock.calls.length;
  vi.advanceTimersByTime(10_000);
  expect(onSnapshot.mock.calls).toHaveLength(calls);
});

it('moves each company its own way, so comparing them shows something', async () => {
  const { history } = createDemoMarket();
  const [first, second] = await Promise.all([history.daily(demoInstrument(0), null), history.daily(demoInstrument(1), null)]);
  const growth = ({ closes }: typeof first) => (closes.at(-1)?.close ?? 0) / (closes.at(-200)?.close ?? 1);
  expect(growth(first)).not.toBeCloseTo(growth(second), 3);
});
