// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createCoin } from '../../domain';
import { ChangingPrice } from './ChangingPrice';

const coin = createCoin('BTC', 'Bitcoin', 'USD');

it('shows cents, and keeps the changed digits green or red until the next change', () => {
  const { container, rerender } = render(<ChangingPrice instrument={coin} price={12_345.6} />);
  const coloured = () => {
    const part = container.querySelector('[class*="up"], [class*="down"]');
    return part && [/up/.test(part.className) ? 'up' : 'down', part.textContent];
  };
  expect(container.textContent).toBe('US$12,345.60');
  expect(coloured()).toBeNull();

  rerender(<ChangingPrice instrument={coin} price={12_348.1} />);
  expect(container.textContent).toBe('US$12,348.10');
  expect(coloured()).toEqual(['up', '8.10']);

  // Too small a move to see.
  rerender(<ChangingPrice instrument={coin} price={12_348.101} />);
  expect(coloured()).toEqual(['up', '8.10']);

  rerender(<ChangingPrice instrument={coin} price={12_348.05} />);
  expect(coloured()).toEqual(['down', '05']);
});
