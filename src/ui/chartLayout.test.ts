import { describe, expect, it } from 'vitest';
import { fitLabels, highAndLow, isNear, lengthOf, placeLabel, widenToNear } from './chartLayout';

describe('highAndLow', () => {
  it('finds both across every line', () => {
    const points = [3, 1, 4, 2].map((price, time) => ({ time, price }));
    expect(highAndLow(points)).toEqual({ high: { time: 2, price: 4 }, low: { time: 1, price: 1 } });
  });
  it('has none for fewer than two points', () => expect(highAndLow([{ time: 1, price: 1 }])).toBeNull());
});

describe('fitLabels', () => {
  const texts = (flows: { x: number; text: string }[], width = 400) => fitLabels(flows, width).map(({ text }) => text);
  it('keeps every label that has room', () => expect(texts([{ x: 10, text: '+$5K' }, { x: 100, text: '+$6K' }])).toEqual(['+$5K', '+$6K']));
  it('keeps the larger of two that would overlap, and both lines', () => {
    expect(texts([{ x: 10, text: '+$5K' }, { x: 20, text: '+$125K' }])).toEqual(['', '+$125K']);
  });
  it('allows for a second line of words that is wider than the first', () => {
    expect(texts([{ x: 10, text: '+$5' }, { x: 50, text: '+$60' }])).toEqual(['+$5', '+$60']);
    expect(fitLabels([{ x: 10, text: '+$5', under: '15 Dec' }, { x: 50, text: '+$60', under: '20 Dec' }], 400).map(({ text }) => text)).toEqual(['', '+$60']);
  });
  it('allows for labels that turn left at the edge', () => {
    expect(texts([{ x: 360, text: '+$5K' }, { x: 398, text: '+$125K' }])).toEqual(['', '+$125K']);
  });
});

describe('isNear', () => {
  it('allows half the height of the prices on either side', () => {
    expect([89, 90, 130, 131].map((value) => isNear(value, 100, 120))).toEqual([false, true, true, false]);
  });
});

describe('widenToNear', () => {
  it('takes in what is near and leaves out what would squash the line', () => {
    expect(widenToNear({ minValue: 100, maxValue: 120 }, [85, 125, 79, 141])).toEqual({ minValue: 85, maxValue: 125 });
  });
  it('changes nothing with nothing to add', () => expect(widenToNear({ minValue: 1, maxValue: 2 }, [])).toEqual({ minValue: 1, maxValue: 2 }));
});

describe('placeLabel', () => {
  const chart = { width: 360, height: 250 };
  const TEXT = 'Avg price US$33.55';
  const place = (y: Parameters<typeof placeLabel>[1], { labels = [], prices = [], size = chart }: { labels?: Parameters<typeof placeLabel>[3]; prices?: Parameters<typeof placeLabel>[4]; size?: typeof chart } = {}) => placeLabel(lengthOf(TEXT), y, size, labels, prices);
  const flat = (from: number, to: number, y: number) => Array.from({ length: 50 }, (_, step) => ({ x: from + ((to - from) * step) / 49, y }));

  it('sits just above the line, at the left', () => expect(place(100)).toMatchObject({ left: 4, top: 76 }));
  it('goes below a line at the top of the chart, and above one at the bottom', () => {
    expect(place(5)?.top).toBe(9);
    expect(place(245)?.top).toBe(221);
  });
  it('keeps clear of the prices', () => {
    expect(place(100, { prices: flat(0, 360, 90) })?.top).toBe(104);
    expect(place(100, { prices: [...flat(0, 180, 90), ...flat(0, 180, 110)] })?.left).toBeGreaterThan(180);
  });
  it('would rather cover prices than another label', () => {
    const labels = [{ left: 0, top: 70, width: 360, height: 20 }];
    expect(place(100, { labels, prices: flat(0, 360, 110) })?.top).toBe(104);
  });
  it.each([280, 320, 390, 744, 1180])('stays inside a chart %d wide', (width) => {
    for (const y of [0, 40, 125, 250]) {
      const box = place(y, { size: { width, height: 250 }, prices: flat(0, width, y) });
      expect(box && box.left >= 0 && box.left + box.width <= width && box.top >= 0 && box.top + box.height <= 250).toBe(true);
    }
  });
  it('sits at the edge nearest a line out of view, clear of other labels', () => {
    expect([place('above')?.top, place('below')?.top]).toEqual([4, 226]);
    expect(place('above', { labels: [{ left: 0, top: 0, width: 150, height: 20 }] })?.left).toBeGreaterThan(150);
  });
});
