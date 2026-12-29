import { expect, it } from 'vitest';
import { DEFAULT_CHOICES, listChoices, mergeChoices, timeChoices, toChoices, type ChoiceRecords, type Choices, type ChoiceTimes } from './choices';

const alert = { id: 'a', instrumentId: 'stock:DEMO1', price: 10, currency: 'USD' } as const;

function device() {
  let choices = DEFAULT_CHOICES;
  let times: ChoiceTimes = {};
  return {
    change(change: Partial<Choices>, at: number) {
      const next = { ...choices, ...change };
      times = timeChoices(choices, next, times, at);
      choices = next;
    },
    take(records: ChoiceRecords) {
      const merged = mergeChoices(listChoices(choices, times), records);
      choices = toChoices(merged);
      times = Object.fromEntries(Object.entries(merged).map(([key, { changedAt }]) => [key, changedAt]));
    },
    records: () => listChoices(choices, times),
    choices: () => choices,
  };
}

it('lists nothing until something is chosen', () => {
  expect(listChoices(DEFAULT_CHOICES, {})).toEqual({});
  expect(toChoices({})).toEqual(DEFAULT_CHOICES);
});

it('includes choices made before they had times, which any timed one outranks', () => {
  const old = listChoices({ ...DEFAULT_CHOICES, chart: { ...DEFAULT_CHOICES.chart, volumes: true } }, {});
  expect(old).toEqual({ 'chart volumes': { value: true, changedAt: 0 } });
  expect(toChoices(mergeChoices(old, { 'chart volumes': { value: false, changedAt: 5 } })).chart.volumes).toBe(false);
});

it('leaves out an old alert that has no currency yet', () => {
  expect(listChoices({ ...DEFAULT_CHOICES, alerts: [{ id: 'b', instrumentId: 'x', price: 1 }] }, {})).toEqual({});
});

it('keeps what each device changed, and a deletion stays deleted', () => {
  const [phone, pad] = [device(), device()];
  phone.change({ alerts: [alert] }, 10);
  pad.take(phone.records());
  pad.change({ alerts: [] }, 5); // Its clock is behind.
  phone.change({ chart: { ...DEFAULT_CHOICES.chart, volumes: true } }, 20);
  pad.change({ analysis: { ...DEFAULT_CHOICES.analysis, mode: 'ratio' } }, 21);
  phone.take(pad.records());
  pad.take(phone.records());
  expect(phone.choices()).toEqual(pad.choices());
  expect(phone.choices()).toMatchObject({ alerts: [], chart: { volumes: true }, analysis: { mode: 'ratio' } });
});

it('ends the same on three devices, in whatever order they merge', () => {
  let seed = 7;
  const random = (below: number) => (seed = (seed * 48_271) % 2_147_483_647) % below;
  for (let round = 0; round < 40; round += 1) {
    const devices = [device(), device(), device()];
    const pick = () => devices[random(3)] ?? device();
    for (let step = 0; step < 25; step += 1) {
      const each = pick();
      const { alerts, chart } = each.choices();
      if (random(4) === 0) each.take(pick().records());
      else if (random(2) === 0) each.change({ chart: { ...chart, volumes: random(2) === 0, flows: random(2) === 0 } }, random(20));
      else if (random(3) === 0) each.change({ alerts: alerts.slice(1) }, random(20));
      else each.change({ alerts: [...alerts.filter(({ id }) => id !== 'a'), { ...alert, price: 1 + random(9) }] }, random(20));
    }
    for (let pass = 0; pass < 2; pass += 1) for (const each of devices) for (const other of devices) each.take(other.records());
    const [first, ...others] = devices.map((each) => each.records());
    for (const other of others) expect(other).toEqual(first);
  }
});

it('shares accepted accounts, and one taken back by a restore is asked about again', () => {
  const [a, b] = [device(), device()];
  a.change({ accounts: ['sha256:1'] }, 1);
  b.change({ accounts: ['sha256:2'] }, 2);
  b.take(a.records());
  expect([...b.choices().accounts].sort()).toEqual(['sha256:1', 'sha256:2']);
  b.change({ accounts: ['sha256:2'] }, 3);
  a.take(b.records());
  expect(a.choices().accounts).toEqual(['sha256:2']);
});
