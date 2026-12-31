import { expect, it } from 'vitest';
import { readChoices } from './choicesFormat';

const at = (value: unknown) => ({ value, changedAt: 1 });

it('reads what it knows', () => {
  const good = {
    'chart volumes': at(true), 'analysis mode': at('ratio'), 'analysis compareWith': at(['x']), 'analysis ratioWith': at(null), 'analysis bands': at(true),
    'account sha256:1': at(true), 'account sha256:2': at(null), 'summary shared': at(true), 'insights task': at('https://claude.ai/code/routines/demo'),
    'insights times': at(['04:15', '07:15']), 'cash goals': at({ percent: 10, monthlyOut: 100, months: 6 }),
    'planned amount': at({ side: 'sell', amount: 500 }),
  };
  expect(readChoices(good)).toEqual(good);
});

it('leaves out anything damaged or unknown, and keeps the rest', () => {
  expect(readChoices({
    'chart volumes': at('yes'), 'chart sparkles': at(true), 'analysis mode': at('magic'), 'analysis compareWith': at([1]),
    'chart flows': { value: true }, constructor: at(true), 'chart extremes': at(false), 'account x': at('yes'), 'summary shared': at('yes'), 'insights task': at('https://example.com/task'), 'account ': at(true), 'cash goals': at({ percent: 500, monthlyOut: 1, months: 1 }), 'planned amount': at({ side: 'sell', amount: -5 }),
  })).toEqual({ 'chart extremes': at(false) });
  for (const times of ['07:15', ['7:15'], ['24:00'], ['07:15', '04:15'], ['07:15', '07:15'], ['01:00', '02:00', '03:00'], [7]]) expect(readChoices({ 'insights times': at(times) })).toEqual({});
  for (const times of [null, [], ['07:15']]) expect(readChoices({ 'insights times': at(times) })).toEqual({ 'insights times': at(times) });
  for (const nothing of [undefined, null, 3, []]) expect(readChoices(nothing)).toEqual({});
});

it('leaves out price alerts, which versions before 0.23.0 put in backups and on other devices', () => {
  expect(readChoices({
    'alert a': at({ id: 'a', instrumentId: 'x', price: 2, currency: 'USD' }), 'alert b': at(null), 'analysis alerts': at(false), 'analysis bands': at(true),
  })).toEqual({ 'analysis bands': at(true) });
});
