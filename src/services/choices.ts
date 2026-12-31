import {
  DEFAULT_CHOICES, listChoices, mergeChoices, readSliderChoice, timeChoices, toChoices, type ChoiceRecords, type Choices, type ChoiceTimes, type Timestamp,
} from '../domain';
import type { SettingsStore } from '../storage';
import { createStore, type Store } from './store';

/** The user's chart options, and what they chose about statements, saved on the device and shared with their backups and other devices. */
export interface ChoiceStore extends Store<Choices> {
  change(change: Partial<Choices>): void;
  /** Each choice with the time it changed, for a backup or another device. */
  records(): ChoiceRecords;
  /** Adds what another device has. */
  merge(records: ChoiceRecords): Promise<void>;
  /** Uses another device's in place of these. */
  replaceWith(records: ChoiceRecords): Promise<void>;
  /** Goes back to a backup's, as a new change, so that other devices follow. */
  restore(records: ChoiceRecords): Promise<void>;
}

/** `onUnsaved` is told when a choice made here couldn't be saved. A merge or restore reports its own failure. */
export async function createChoices(settings: SettingsStore, now: () => Timestamp = Date.now, onUnsaved: () => void = () => undefined): Promise<ChoiceStore> {
  const inbox = await settings.get('statementInbox');
  const store = createStore<Choices>({
    chart: { ...DEFAULT_CHOICES.chart, ...(await settings.get('chartOptions')) },
    analysis: { ...DEFAULT_CHOICES.analysis, ...(await settings.get('analysisOptions')) },
    accounts: (await settings.get('statementAccounts')) ?? [],
    loadsStatements: inbox?.isAutomatic ?? false,
    doneStatements: inbox?.done ?? [],
    sharesSummary: (await settings.get('sharesSummary')) ?? false,
    showsInsights: (await settings.get('showsInsights')) ?? false,
    insightsTask: (await settings.get('insightsTask')) ?? '',
    insightsTimes: (await settings.get('insightsTimes')) ?? null,
    cashGoals: (await settings.get('cashGoals')) ?? null,
    plannedAmount: readSliderChoice(await settings.get('plannedAmount')),
  });
  let times: ChoiceTimes = (await settings.get('choiceTimes')) ?? {};

  async function save(next: Choices, nextTimes: ChoiceTimes): Promise<void> {
    times = nextTimes;
    store.set(next);
    await Promise.all([
      settings.set('chartOptions', next.chart), settings.set('analysisOptions', next.analysis),
      settings.set('statementAccounts', next.accounts),
      settings.set('statementInbox', { isAutomatic: next.loadsStatements, done: next.doneStatements }), settings.set('choiceTimes', times),
      settings.set('sharesSummary', next.sharesSummary), settings.set('showsInsights', next.showsInsights), settings.set('insightsTask', next.insightsTask),
      settings.set('insightsTimes', next.insightsTimes), settings.set('cashGoals', next.cashGoals), settings.set('plannedAmount', next.plannedAmount),
    ]);
  }

  const records = () => listChoices(store.get(), times);
  const change = (next: Choices) => save(next, timeChoices(store.get(), next, times, now()));
  const adopt = (next: ChoiceRecords) => save(toChoices(next), Object.fromEntries(Object.entries(next).map(([key, { changedAt }]) => [key, changedAt])));

  return {
    get: store.get,
    subscribe: store.subscribe,
    change: (part) => void change({ ...store.get(), ...part }).catch(onUnsaved),
    records,
    async merge(theirs) {
      const mine = records();
      const merged = mergeChoices(mine, theirs);
      if (Object.keys(merged).some((key) => merged[key] !== mine[key])) await adopt(merged);
    },
    replaceWith: adopt,
    // A backup from before 0.27.0 has no cash rules, and one from before 0.34.0 no Insights times, and one from before 0.38.0 no planned amount, which is no reason to lose them.
    // An old backup must never start sharing something that isn't encrypted, or stop it unasked.
    restore: (theirs) => {
      const [here, back] = [store.get(), toChoices(theirs)];
      return change({
        ...back, sharesSummary: here.sharesSummary, cashGoals: back.cashGoals ?? here.cashGoals,
        insightsTimes: back.insightsTimes ?? here.insightsTimes, plannedAmount: back.plannedAmount ?? here.plannedAmount,
      });
    },
  };
}
