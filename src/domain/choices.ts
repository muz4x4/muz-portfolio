import { DEFAULT_ANALYSIS_OPTIONS, type AnalysisOptions } from './analysisOptions';
import { timeAfter } from './changeLog';
import { DEFAULT_CHART_OPTIONS, type ChartOptions } from './chartOptions';
import type { PriceAlert } from './priceAlerts';
import type { Timestamp } from './types';
import { plainText } from './versions';

/** What the user has chosen that isn't money: how the charts look, price alerts, and which statements to load. Backed up and synced. */
export interface Choices {
  chart: ChartOptions;
  analysis: AnalysisOptions;
  alerts: readonly PriceAlert[];
  /** Fingerprints of the broker accounts the user has said are theirs to load. */
  accounts: readonly string[];
  /** Whether clean statements in the inbox load by themselves. */
  loadsStatements: boolean;
  /** Checksums of the inbox's statements already dealt with, so one that was undone or left out never comes back by itself. */
  doneStatements: readonly string[];
  /** Whether a summary that isn't encrypted is kept in the user's Drive for an assistant to read. */
  sharesSummary: boolean;
  /** Whether Home has a button for the market summaries an assistant writes. */
  showsInsights: boolean;
  /** The web page of the user's scheduled task in Claude, where they can run it now. Empty until they paste it. */
  insightsTask: string;
}

export const DEFAULT_CHOICES: Choices = { chart: DEFAULT_CHART_OPTIONS, analysis: DEFAULT_ANALYSIS_OPTIONS, alerts: [], accounts: [], loadsStatements: false, doneStatements: [], sharesSummary: false, showsInsights: false, insightsTask: '' };

/**
 * The choices one by one, each with the time it last changed, so that each merges on its own.
 * Keys are such as `chart volumes` and `alert <id>`. A null alert was deleted, and a null account or statement is one that a restore took back.
 */
export type ChoiceRecords = Record<string, { value: unknown; changedAt: Timestamp }>;
export type ChoiceTimes = Record<string, Timestamp>;

const CHART = 'chart ';
const ANALYSIS = 'analysis ';
const ALERT = 'alert ';
const ACCOUNT = 'account ';
const STATEMENT = 'statement ';
const LOADS_STATEMENTS = 'inbox automatic';
const SHARES_SUMMARY = 'summary shared';
const SHOWS_INSIGHTS = 'insights shown';
const INSIGHTS_TASK = 'insights task';

/** Where `listChoices` keeps an alert. */
export const alertKey = (id: string) => `${ALERT}${id}`;

/** Leaves out what was never changed. Choices from before 0.6.6 have no time, so anything timed outranks them. */
export function listChoices(choices: Choices, times: ChoiceTimes): ChoiceRecords {
  const [values, defaults] = [toValues(choices), toValues(DEFAULT_CHOICES)];
  const keys = new Set([...Object.keys(values), ...Object.keys(times)]);
  return Object.fromEntries([...keys].sort()
    .filter((key) => times[key] !== undefined || plainText(values[key]) !== plainText(defaults[key]))
    .map((key) => [key, { value: values[key] ?? null, changedAt: times[key] ?? 0 }]));
}

/** The later change to each choice wins, without asking, because no money depends on one. */
export function mergeChoices(mine: ChoiceRecords, theirs: ChoiceRecords): ChoiceRecords {
  const merged = { ...mine };
  for (const [key, their] of Object.entries(theirs)) {
    const own = merged[key];
    const lead = own ? their.changedAt - own.changedAt : 1;
    if (!own || lead > 0 || (lead === 0 && plainText(their.value) > plainText(own.value))) merged[key] = their;
  }
  return merged;
}

/** The values must have been checked, as `readChoices` does. */
export function toChoices(records: ChoiceRecords): Choices {
  const under = (prefix: string) => Object.entries(records).filter(([key]) => key.startsWith(prefix)).map(([key, { value }]) => [key.slice(prefix.length), value]);
  const ticked = (prefix: string) => under(prefix).flatMap(([name, value]) => (value === true ? [name as string] : []));
  return {
    chart: { ...DEFAULT_CHART_OPTIONS, ...Object.fromEntries(under(CHART)) } as ChartOptions,
    analysis: { ...DEFAULT_ANALYSIS_OPTIONS, ...Object.fromEntries(under(ANALYSIS)) } as AnalysisOptions,
    alerts: under(ALERT).flatMap(([, value]) => (value === null ? [] : [value as PriceAlert])),
    accounts: ticked(ACCOUNT),
    loadsStatements: records[LOADS_STATEMENTS]?.value === true,
    doneStatements: ticked(STATEMENT),
    sharesSummary: records[SHARES_SUMMARY]?.value === true,
    showsInsights: records[SHOWS_INSIGHTS]?.value === true,
    insightsTask: (records[INSIGHTS_TASK]?.value ?? '') as string,
  };
}

/** Times every choice that differs. A change is always later than the one it replaces, even if that came from a fast clock. */
export function timeChoices(before: Choices, after: Choices, times: ChoiceTimes, at: Timestamp): ChoiceTimes {
  const [was, now] = [toValues(before), toValues(after)];
  const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => plainText(was[key] ?? null) !== plainText(now[key] ?? null));
  return { ...times, ...Object.fromEntries(changed.map((key) => [key, timeAfter(times[key] ?? null, at)])) };
}

function toValues({ chart, analysis, alerts, accounts, loadsStatements, doneStatements, sharesSummary, showsInsights, insightsTask }: Choices): Record<string, unknown> {
  const withPrefix = (prefix: string, items: object) => Object.entries(items).map(([name, value]) => [`${prefix}${name}`, value] as const);
  return Object.fromEntries([
    ...withPrefix(CHART, chart),
    ...withPrefix(ANALYSIS, analysis),
    // An alert from before 0.6.4 means nothing elsewhere until an exchange rate has converted it.
    ...alerts.filter(({ currency }) => currency !== undefined).map((alert) => [`${ALERT}${alert.id}`, alert] as const),
    ...accounts.map((fingerprint) => [`${ACCOUNT}${fingerprint}`, true] as const),
    [LOADS_STATEMENTS, loadsStatements] as const,
    [SHARES_SUMMARY, sharesSummary] as const,
    [SHOWS_INSIGHTS, showsInsights] as const,
    [INSIGHTS_TASK, insightsTask] as const,
    ...doneStatements.map((checksum) => [`${STATEMENT}${checksum}`, true] as const),
  ]);
}
