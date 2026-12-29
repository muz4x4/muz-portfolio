import { ANALYSIS_MODES, claudeAddress, CURRENCIES, DEFAULT_CHOICES, MOST_COMPARED, type ChoiceRecords } from '../domain';

/** Reads choices from a backup or another device. One it doesn't know, or that is damaged, is left out, because none is worth refusing the rest for. */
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
  if (group === 'alert') return value === null || isAlert(name, value);
  if (key === 'inbox automatic' || key === 'summary shared' || key === 'insights shown') return typeof value === 'boolean';
  // The app opens it, so it is checked again here.
  if (key === 'insights task') return value === '' || (typeof value === 'string' && claudeAddress(value) === value);
  if (group === 'account' || group === 'statement') return (value === true || value === null) && name !== '';
  if (group !== 'analysis' || !Object.hasOwn(DEFAULT_CHOICES.analysis, name)) return false;
  if (name === 'mode') return ANALYSIS_MODES.some((mode) => mode === value);
  if (name === 'ratioWith') return value === null || typeof value === 'string';
  if (name === 'compareWith') return Array.isArray(value) && value.length <= MOST_COMPARED && value.every((id) => typeof id === 'string');
  return typeof value === 'boolean';
}

function isAlert(id: string, value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { price } = value;
  return value['id'] === id && typeof value['instrumentId'] === 'string' && typeof price === 'number' && Number.isFinite(price) && price > 0
    && CURRENCIES.some((currency) => currency === value['currency']);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
