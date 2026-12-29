// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SlipPicture } from '../../services';
import { CheckSlips } from './CheckSlips';

/** Needs the whole app for its exchange rates, and the browser test covers it. */
vi.mock('../trade/RateCheck', () => ({ RateCheck: () => null }));

afterEach(cleanup);
// Newer browsers return a promise from this, which once broke the screen for the second screenshot.
beforeAll(() => { Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as Element['scrollIntoView']; });

function slipOf(reference: string, units = '100', doubts: string[] = []): SlipPicture {
  const entry = { side: 'buy' as const, units, priceEach: '10', totalHome: '1500', date: '2026-01-05', reference };
  return { fileName: `${reference}.png`, picture: 'data:,', slip: { stock: 'Demo Company One', entry, time: null, doubts, lines: { first: 0, last: 1 } } };
}
const tap = (name: RegExp) => userEvent.click(screen.getByRole('button', { name }));

function open(pictures: SlipPicture[]) {
  const onDone = vi.fn();
  render(<CheckSlips pictures={pictures} onDone={onDone} />);
  return onDone;
}

describe('checking screenshots', () => {
  it('goes through them one at a time, and passes on only those approved', async () => {
    const onDone = open([slipOf('A1'), slipOf('A2'), slipOf('A3')]);
    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(screen.getByText('$1,500.00')).toBeTruthy();
    await tap(/it’s right/);
    await tap(/Leave this one out/);
    expect(onDone).not.toHaveBeenCalled();
    await tap(/it’s right/);
    expect(onDone).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ reference: 'A1' }), expect.objectContaining({ reference: 'A3' })]);
  });

  it('opens a doubtful one for fixing, and uses what the user typed', async () => {
    const onDone = open([slipOf('A1', '70', ['The units look wrong.'])]);
    expect(screen.getByText('The units look wrong.')).toBeTruthy();
    const units = screen.getByRole('textbox', { name: /Units/ });
    await userEvent.clear(units);
    await tap(/I’ve checked it/);
    expect(onDone).not.toHaveBeenCalled();
    await userEvent.type(units, '100');
    await tap(/I’ve checked it/);
    expect(onDone).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ units: 100 })]);
  });

  it('names a picture it couldn’t read, and carries on without it', async () => {
    const onDone = open([{ fileName: 'holiday.png', problem: 'It isn’t a trade.' }]);
    expect(screen.getByText(/holiday.png won’t be loaded/)).toBeTruthy();
    await tap(/Carry on without it/);
    expect(onDone).toHaveBeenCalledExactlyOnceWith([]);
  });

  it('stops everything on Cancel', async () => {
    const onDone = open([slipOf('A1'), slipOf('A2')]);
    await tap(/it’s right/);
    await tap(/Cancel/);
    expect(onDone).toHaveBeenCalledExactlyOnceWith(null);
  });
});
