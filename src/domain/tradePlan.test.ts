import { describe, expect, it } from 'vitest';
import { createInstrument } from './instrument';
import type { LongTrend, PriceSignal } from './priceSignal';
import { planTrades, rankShares, valueOf, type PlanShare, type PlanSide } from './tradePlan';

const signal = (stretch: number, direction: LongTrend['direction'] = 'neither'): PriceSignal => ({ rsi: 50 + stretch * 20, band: stretch, stretch, trend: { direction, fromAverage: 0 } });
const share = (name: string, units: number, priceHome: number, seen: PriceSignal | null = signal(0)): PlanShare =>
  ({ instrument: createInstrument('stock', name, name, 'USD'), units, price: priceHome * 0.7, priceHome, signal: seen, sincePaid: null, sinceSold: null, drop: null, jump: null });
const plan = (side: PlanSide, shares: PlanShare[], amount: number) => planTrades(side, rankShares(side, shares), amount);
const names = ({ trades }: ReturnType<typeof plan>) => trades.map((trade) => trade.share.instrument.symbol);

/** Fifteen holdings of $20,000. */
const EVEN = Array.from({ length: 15 }, (_, index) => share(`DEMO${index + 1}`, 1000 - index * 20, 20_000 / (1000 - index * 20)));

describe('which shares', () => {
  it('sells the overbought first and buys the oversold first', () => {
    const shares = [share('CALM', 1000, 20), share('HIGH', 1000, 20, signal(1)), share('LOW', 1000, 20, signal(-1))];
    expect(names(plan('sell', shares, 3000))).toEqual(['HIGH']);
    expect(names(plan('buy', shares, 3000))).toEqual(['LOW']);
  });

  it('counts the long trend for as much, both ways', () => {
    const shares = [share('RISING', 1000, 20, signal(1, 'rise')), share('FALLING', 1000, 20, signal(0.2, 'fall')), share('DIP', 1000, 20, signal(-0.5, 'rise'))];
    expect(names(plan('sell', shares, 3000))).toEqual(['FALLING']);
    expect(names(plan('buy', shares, 3000))).toEqual(['DIP']);
  });

  it('gives a share between half and twice its part', () => {
    const { trades } = plan('sell', [share('HIGH', 10_000, 20, signal(1, 'fall')), share('LOW', 10_000, 20, signal(-1, 'rise'))], 10_000);
    expect(trades.map(({ totalHome }) => totalHome)).toEqual([8000, 2000]);
  });

  it('leaves out a share that is settling, and falls short rather than add it', () => {
    const move = { percent: -9, date: '2026-06-11', clearOn: '2026-06-15' };
    const shares = [share('CALM', 1000, 20), { ...share('FELL', 1000, 20, signal(1, 'fall')), drop: move }];
    expect(names(plan('sell', shares, 3000))).toEqual(['CALM']);
    expect(plan('sell', shares, 40_000)).toMatchObject({ totalHome: 20_000, leftOver: 20_000 });
    expect(names(plan('buy', shares, 40_000))).toContain('FELL');
  });

  it('uses few trades for a small amount, and more as it grows', () => {
    const counts = [500, 3000, 6000, 10_000, 15_000, 20_000, 40_000, 200_000].map((amount) => plan('sell', EVEN, amount).trades.length);
    expect(counts).toEqual([1, 1, 2, 3, 4, 5, 9, 15]);
  });

  it('sells more of a holding rather than make more trades', () => {
    // Holdings of $5,000, so three trades are over a quarter of each.
    const small = EVEN.map((each) => ({ ...each, units: each.units / 4 }));
    for (const side of ['sell', 'buy'] as const) {
      for (const amount of [2000, 5000, 8000, 10_000]) expect(plan(side, small, amount).trades.length).toBeLessThanOrEqual(3);
      expect(plan(side, small, 16_000).trades).toHaveLength(5);
    }
    // A quarter is still enough here, with a trade to spare.
    for (const { totalHome } of plan('sell', small, 3000).trades) expect(totalHome).toBeLessThan(1250 + 50);
  });

  it('goes over the count only when the holdings can’t cover the amount, and never sells one almost whole before that', () => {
    const tiny = EVEN.map((each) => ({ ...each, units: each.units / 10 }));
    const { trades } = plan('sell', tiny, 10_000);
    expect(trades).toHaveLength(7);
    for (const { units, share: each } of trades) expect(units).toBeLessThanOrEqual(Math.ceil(each.units * 0.75));
  });

  it('takes a larger holding from further back rather than make another trade', () => {
    const shares = [share('HIGH1', 200, 10, signal(1, 'fall')), share('HIGH2', 200, 10, signal(1, 'fall')), share('HIGH3', 200, 10, signal(1, 'fall')), share('BIG', 700, 10), share('LARGE', 690, 10)];
    const found = names(plan('sell', shares, 9000));
    expect(found).toHaveLength(3);
    expect(found).toEqual(expect.arrayContaining(['BIG', 'LARGE']));
  });

  it('skips a trade too small to bother with, or for less than one share', () => {
    const shares = [share('BIG', 1000, 50), share('TINY', 10, 30, signal(1, 'fall')), share('DEAR', 4, 9000, signal(1, 'fall'))];
    expect(names(plan('sell', shares, 1000))).toEqual(['BIG']);
  });
});

describe('the sums', () => {
  it('sells everything, part units too, at the far end', () => {
    const shares = [share('A', 10.5, 100, signal(1)), share('B', 3, 7), share('C', 400, 33, signal(-1, 'rise'))];
    const result = plan('sell', shares, valueOf(rankShares('sell', shares)));
    expect(result.trades.map(({ units }) => units).sort((a, b) => a - b)).toEqual([3, 10.5, 400]);
    expect(result.leftOver).toBeCloseTo(0, 6);
  });

  it('never goes over the amount, sells more than is held, or trades part of a share, and comes close', () => {
    let seed = 11;
    const random = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
    for (let round = 0; round < 400; round += 1) {
      const shares = Array.from({ length: 1 + Math.floor(random() * 15) }, (_, index) => {
        const directions = ['rise', 'fall', 'neither'] as const;
        return share(`DEMO${index + 1}`, Math.ceil(random() * 900), 2 + random() ** 3 * 600, random() < 0.1 ? null : signal(random() * 2 - 1, directions[Math.floor(random() * 3)]));
      });
      const held = valueOf(rankShares('sell', shares));
      for (const side of ['sell', 'buy'] as const) {
        const amount = random() * held;
        const { trades, totalHome, leftOver } = plan(side, shares, amount);
        expect(totalHome).toBeLessThanOrEqual(amount + 0.01);
        expect(totalHome + leftOver).toBeCloseTo(amount, 4);
        expect(leftOver).toBeLessThan(Math.max(...shares.map(({ priceHome }) => priceHome)));
        for (const trade of trades) {
          expect(trade.units === trade.share.units || Number.isInteger(trade.units)).toBe(true);
          if (side === 'sell') expect(trade.units).toBeLessThanOrEqual(trade.share.units);
        }
        expect(trades.map((trade) => trade.totalHome)).toEqual(trades.map((trade) => trade.totalHome).sort((a, b) => b - a));
      }
    }
  });

  it('keeps loose change from a dear share within the limit on a cheap one', () => {
    const shares = [share('A', 50, 400), share('B', 30, 700), share('CHEAP', 3000, 1)];
    for (let amount = 5000; amount < 10_500; amount += 100) {
      for (const { share: each, units, isLimited } of plan('sell', shares, amount).trades) if (isLimited) expect(units).toBeLessThanOrEqual(Math.ceil(each.units / 4));
    }
  });

  it('moves smoothly as every holding passes a quarter', () => {
    const shares = [1, 0.5, 0, -0.5, -1].map((stretch, index) => share(`DEMO${index}`, 2000, 10, signal(stretch)));
    const least = (amount: number) => plan('sell', shares, amount).trades.at(-1)?.totalHome ?? 0;
    for (let amount = 20_000; amount < 60_000; amount += 500) expect(Math.abs(least(amount + 500) - least(amount))).toBeLessThan(700);
  });

  it('finds a share that fits when the first in line costs too much', () => {
    expect(names(plan('buy', [share('DEAR', 1, 4000), share('CHEAP', 2000, 1)], 600))).toEqual(['CHEAP']);
    const { leftOver } = plan('sell', [share('A', 200, 696, signal(0.5)), share('B', 5000, 16)], 1200);
    expect(leftOver).toBeLessThan(20);
  });

  it('gives nothing for nothing', () => {
    expect(plan('sell', EVEN, 0).trades).toEqual([]);
    expect(plan('buy', [], 1000)).toMatchObject({ trades: [], leftOver: 1000 });
    expect(plan('buy', [share('DEAR', 5, 3000)], 1000).trades).toEqual([]);
  });

  it('can buy more than is held when there is cash to', () => {
    const { totalHome } = plan('buy', [share('A', 10, 10), share('B', 10, 20)], 50_000);
    expect(totalHome).toBeGreaterThan(49_900);
  });
});
