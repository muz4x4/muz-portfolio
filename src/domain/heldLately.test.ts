import { expect, it } from 'vitest';
import { heldLately } from './heldLately';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO } from './portfolio';
import type { Trade } from './types';

const instruments = ['HELD', 'JUST', 'LONG', 'WATCH'].map((symbol) => createInstrument('stock', symbol, '', 'USD'));
const typed = createInstrument('stock', 'TYPED', '', 'USD', 'typed');
const trade = (symbol: string, side: Trade['side'], date: string): Trade =>
  ({ id: `${symbol} ${side}`, instrumentId: `stock:${symbol}`, side, units: 1, priceEach: 1, totalHome: 1, date, reference: null, source: 'typed', enteredAt: 1 });

it('is what a week’s total is made of: stocks held, or sold in the last two weeks', () => {
  const portfolio = {
    ...EMPTY_PORTFOLIO,
    instruments: Object.fromEntries([...instruments, typed].map((instrument) => [instrument.id, instrument])),
    trades: [
      trade('HELD', 'buy', '2025-06-01'), trade('TYPED', 'buy', '2025-06-01'),
      trade('JUST', 'buy', '2025-06-01'), trade('JUST', 'sell', '2026-01-05'),
      trade('LONG', 'buy', '2025-06-01'), trade('LONG', 'sell', '2025-12-01'),
    ],
  };
  expect(heldLately(portfolio, Date.parse('2026-01-08T12:00:00Z')).map(({ symbol }) => symbol)).toEqual(['HELD', 'JUST']);
});
