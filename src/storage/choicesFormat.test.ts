import { expect, it } from 'vitest';
import { readChoices } from './choicesFormat';

const at = (value: unknown) => ({ value, changedAt: 1 });

it('reads what it knows', () => {
  const good = {
    'chart volumes': at(true), 'analysis mode': at('ratio'), 'analysis compareWith': at(['x']), 'analysis ratioWith': at(null), 'analysis bands': at(true),
    'alert a': at({ id: 'a', instrumentId: 'x', price: 2, currency: 'USD' }), 'alert b': at(null), 'account sha256:1': at(true), 'account sha256:2': at(null), 'summary shared': at(true), 'insights task': at('https://claude.ai/code/routines/demo'),
  };
  expect(readChoices(good)).toEqual(good);
});

it('leaves out anything damaged or unknown, and keeps the rest', () => {
  expect(readChoices({
    'chart volumes': at('yes'), 'chart sparkles': at(true), 'analysis mode': at('magic'), 'analysis compareWith': at([1]), 'alert a': at({ id: 'b', instrumentId: 'x', price: 2, currency: 'USD' }),
    'alert c': at({ id: 'c', instrumentId: 'x', price: -2, currency: 'USD' }), 'chart flows': { value: true }, constructor: at(true), 'chart extremes': at(false), 'account x': at('yes'), 'summary shared': at('yes'), 'insights task': at('https://example.com/task'), 'account ': at(true),
  })).toEqual({ 'chart extremes': at(false) });
  for (const nothing of [undefined, null, 3, []]) expect(readChoices(nothing)).toEqual({});
});
