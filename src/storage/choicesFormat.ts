import { ANALYSIS_MODES, areCashGoals, areInsightsTimes, claudeAddress, DEFAULT_CHOICES, MOST_COMPARED, readSliderChoice, type ChoiceRecords } from '../domain';

/** Reads choices from a backup or another device. One it doesn't know, such as a price alert from before 0.23.0, or that is damaged, is left out, because none is worth refusing the rest for. */
export function readChoices(value: unknown): ChoiceRecords {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    if (!isRecord(item) || typeof item['changedAt'] !== 'number' || !Number.isFinite(item['changedAt'])) return [];
    return isKnown(key, item['value']) ? [[key, { value: item['value'], changedAt: item['changedAt'] }]] : [];
  }));
}

function isKnown(key: string, value: unknown): boolean {
  const [group, name = ''] = [key.slice(0, key.indexOf(' ')), key.slice(key.indexOf(' ') + 1)];
  if (group === 'chart') return Object.hasOwn(DEFAULT_CHOICES.chart, name) && typeof value === 'boolean';
  if (key === 'inbox automatic' || key === 'summary shared' || key === 'insights shown') return typeof value === 'boolean';
  // The app opens it, so it is checked again here.
  if (key === 'insights task') return value === '' || (typeof value === 'string' && claudeAddress(value) === value);
  if (key === 'insights times') return value === null || areInsightsTimes(value);
  if (key === 'cash goals') return value === null || areCashGoals(value);
  if (key === 'planned amount') return value === null || readSliderChoice(value) !== null;
  if (group === 'account' || group === 'statement') return (value === true || value === null) && name !== '';
  if (group !== 'analysis' || !Object.hasOwn(DEFAULT_CHOICES.analysis, name)) return false;
  if (name === 'mode') return ANALYSIS_MODES.some((mode) => mode === value);
  if (name === 'ratioWith') return value === null || typeof value === 'string';
  if (name === 'compareWith') return Array.isArray(value) && value.length <= MOST_COMPARED && value.every((id) => typeof id === 'string');
  return typeof value === 'boolean';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
