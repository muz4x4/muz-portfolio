import { ProviderError } from './provider';

const TIMEOUT = 15_000;

/**
 * Gets JSON from a price provider. Errors never include the address, because it can
 * hold the user's key. No cookies or page address are sent.
 */
export async function getJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch {
    throw new ProviderError('unreachable');
  }
  if (response.status === 401) throw new ProviderError('key-refused');
  // 402 is how Financial Modeling Prep says an index isn't in the user's plan.
  if (response.status === 402) throw new ProviderError('not-covered');
  // 403 is how Finnhub says a stock isn't in the user's plan. The key itself is fine.
  if (response.status === 403 || response.status === 404) throw new ProviderError('not-covered');
  if (response.status === 429) throw new ProviderError('too-many-requests');
  if (!response.ok) throw new ProviderError('unreachable');
  try {
    return await response.json();
  } catch {
    throw new ProviderError('unreachable');
  }
}

export function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

export function asList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

/** Reads a price sent as a number or as text. Null unless it is above zero. */
export function asPrice(value: unknown): number | null {
  const number = typeof value === 'string' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) && number > 0 ? number : null;
}
