import { expect, it } from 'vitest';
import { watchAlert, type AlertWatch } from './priceAlerts';

/** Which of these prices would tell the user, for an alert at 100. */
function toldAt(prices: number[]): number[] {
  let watch: AlertWatch | undefined;
  return prices.filter((price) => {
    const next = watchAlert(watch, 100, price);
    watch = next.watch;
    return next.hasCrossed;
  });
}

it('says nothing about the first price it sees', () => expect(toldAt([105])).toEqual([]));
it('tells once per crossing, up or down', () => expect(toldAt([98, 99, 101, 102, 103, 99])).toEqual([101, 99]));
it('counts reaching the line as crossing it', () => expect(toldAt([99, 100, 100])).toEqual([100]));
it('stays quiet while the price hovers around the line', () => expect(toldAt([99, 100.1, 99.9, 100.2, 99.8, 100.1])).toEqual([100.1]));
it('still tells when hovering turns into a real move back', () => expect(toldAt([99, 100.1, 99.9, 99.4])).toEqual([100.1, 99.4]));
