import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createIndicator, createInstrument } from '../domain';
import { createIndexCheck, createIndexHistory, createIndexQuotes, testModelingPrepKey } from './modelingPrep';
import type { QuoteEvents } from './provider';

const index = createIndicator('DEMO500', 'Demo 500');
const other = createIndicator('DEMOVIX', 'Demo VIX');
const TIME = 1_767_700_800;
const reply = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body });
const fetchMock = vi.fn(async (_address: string) => reply([{ symbol: '^DEMO500', price: 6_500.25, previousClose: 6_450, timestamp: TIME }]));
const events = { onTrade: vi.fn(), onSnapshot: vi.fn(), onStatus: vi.fn(), onNotCovered: vi.fn(), onIndicatorProblem: vi.fn(), onKeyRefused: vi.fn() } satisfies QuoteEvents;

beforeEach(() => {
  vi.useFakeTimers({ now: TIME * 1000 });
  vi.stubGlobal('fetch', fetchMock);
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('gives the level with the close before it', async () => {
  const provider = createIndexQuotes('demo-key')(events);
  provider.setInstruments([index]);
  await vi.advanceTimersByTimeAsync(0);
  expect(new URL(fetchMock.mock.calls[0]?.[0] ?? '').searchParams.get('symbol')).toBe('^DEMO500');
  expect(events.onSnapshot).toHaveBeenCalledWith(index.id, { price: 6_500.25, time: TIME * 1000, previousClose: 6_450 });
  provider.stop();
});

it('stays well inside 250 requests a day, however often the app is hidden and shown', async () => {
  const factory = createIndexQuotes('demo-key');
  for (let quarterHour = 0; quarterHour < 96; quarterHour += 1) {
    const provider = factory(events);
    provider.setInstruments([index, other]);
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    provider.stop();
  }
  expect(fetchMock.mock.calls.length).toBeGreaterThan(48);
  expect(fetchMock.mock.calls.length).toBeLessThan(150);
});

it('tries once a minute while there is no connection', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockRejectedValueOnce(new TypeError('offline'));
  const provider = createIndexQuotes('demo-key')(events);
  provider.setInstruments([index]);
  await vi.advanceTimersByTimeAsync(59_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(61_000);
  expect(events.onSnapshot).toHaveBeenCalledTimes(1);
  provider.stop();
});

it('tells a refusal by the plan from an answer without a level', async () => {
  fetchMock.mockResolvedValueOnce(reply({}, 402) as never).mockResolvedValueOnce(reply([]) as never);
  const provider = createIndexQuotes('demo-key')(events);
  provider.setInstruments([index, other]);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(events.onIndicatorProblem.mock.calls).toEqual([[index.id, 'not-covered'], [other.id, 'empty']]);
  expect(events.onNotCovered.mock.calls).toEqual([[index.id]]);
  provider.stop();
});

it('tries again a minute after being told to slow down, then only every 20 minutes', async () => {
  const slowDown = reply({}, 429) as never;
  fetchMock.mockResolvedValueOnce(slowDown).mockResolvedValueOnce(slowDown);
  const provider = createIndexQuotes('demo-key')(events);
  provider.setInstruments([index]);
  await vi.advanceTimersByTimeAsync(61_000);
  expect(events.onIndicatorProblem.mock.calls).toEqual([[index.id, 'too-many-requests'], [index.id, 'too-many-requests']]);
  await vi.advanceTimersByTimeAsync(19 * 60_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(events.onSnapshot).toHaveBeenCalledTimes(1);
  provider.stop();
});

it('stops for a refused key without blaming the key for stocks', async () => {
  fetchMock.mockResolvedValueOnce(reply({}, 401) as never);
  createIndexQuotes('demo-key')(events).setInstruments([index]);
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(events.onKeyRefused).not.toHaveBeenCalled();
});

it('gives daily closes oldest first, and leaves out a day that can’t be read', async () => {
  fetchMock.mockResolvedValueOnce(reply([
    { date: '2026-01-06', open: 2, high: 4, low: 1, close: 3, volume: 0 }, { date: '2026-01-05', close: 'none' }, { date: '2026-01-02', close: 2 },
  ]) as never);
  const { closes } = await createIndexHistory('demo-key').daily(index, '2026-01-01');
  expect(closes).toEqual([{ date: '2026-01-02', close: 2, volume: null }, { date: '2026-01-06', open: 2, high: 4, low: 1, close: 3, volume: null }]);
});

it('never sends a stock, and says when an index isn’t in the plan', async () => {
  const history = createIndexHistory('demo-key');
  await expect(history.daily(createInstrument('stock', 'DEMO1', '', 'USD'), null)).rejects.toMatchObject({ reason: 'not-covered' });
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(reply({}, 402) as never);
  await expect(history.daily(other, null)).rejects.toMatchObject({ reason: 'not-covered' });
  fetchMock.mockResolvedValueOnce(reply({}, 401) as never);
  await expect(testModelingPrepKey('wrong')).rejects.toMatchObject({ reason: 'key-refused' });
});

it('checks whether the plan has an index, and never takes a failure for a no', async () => {
  const isInPlan = createIndexCheck('demo-key');
  await expect(isInPlan(index)).resolves.toBe(true);
  for (const answer of [reply({}, 402), reply([])]) {
    fetchMock.mockResolvedValueOnce(answer as never);
    await expect(isInPlan(other)).resolves.toBe(false);
  }
  fetchMock.mockResolvedValueOnce(reply({}, 429) as never);
  await expect(isInPlan(other)).rejects.toMatchObject({ reason: 'too-many-requests' });
});
