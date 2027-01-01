import { useSyncExternalStore } from 'react';

/** Every screen, and what it needs to open. */
export type Route =
  | { screen: 'home' | 'trade' | 'cash' | 'money' | 'add-movement' | 'load-files' | 'watchlist' | 'us-market' | 'indicators' | 'backup' | 'restore' | 'settings' | 'keys' | 'help' | 'drive' | 'statement-inbox' | 'loaded-statements' | 'assistant-summary' | 'insights' | 'trends' | 'risk' | 'insights-setup' | 'insights-guide' | 'ig-check' | 'cash-and-shares' | 'changes' | 'assets' | 'add-asset' }
  | { screen: 'stock' | 'analyse' | 'ticker' | 'trades' | 'typed-price' | 'add-split' | 'stock-insights'; id: string }
  | { screen: 'edit-trade' | 'edit-movement' | 'split' | 'asset' | 'edit-asset' | 'add-valuation' | 'edit-valuation'; id: string }
  | { screen: 'graph'; id: Graph };

/** What the graph of everything shows. `value` is the portfolio, and `total` adds the assets to it. */
export type Graph = 'value' | 'assets' | 'total' | 'profit' | 'cash';
const GRAPHS = new Set(['value', 'assets', 'total', 'profit', 'cash']);

const HOME: Route = { screen: 'home' };
const PLAIN = new Set(['home', 'trade', 'cash', 'money', 'add-movement', 'load-files', 'watchlist', 'us-market', 'indicators', 'backup', 'restore', 'settings', 'keys', 'help', 'drive', 'statement-inbox', 'loaded-statements', 'assistant-summary', 'insights', 'trends', 'risk', 'insights-setup', 'insights-guide', 'ig-check', 'cash-and-shares', 'changes', 'assets', 'add-asset']);
const WITH_ID = new Set(['stock', 'analyse', 'ticker', 'trades', 'typed-price', 'add-split', 'stock-insights', 'edit-trade', 'edit-movement', 'split', 'asset', 'edit-asset', 'add-valuation', 'edit-valuation']);

/**
 * Screens live in the part of the address after `#`, so the phone's own back gesture works.
 * That part is never sent to a server.
 */
export function parseRoute(hash: string): Route {
  const [screen = '', id] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (WITH_ID.has(screen) && id) return { screen, id } as Route;
  if (screen === 'graph' && id && GRAPHS.has(id)) return { screen, id } as Route;
  if (PLAIN.has(screen)) return { screen } as Route;
  return HOME;
}

export function routeAddress(route: Route): string {
  return 'id' in route ? `#/${route.screen}/${encodeURIComponent(route.id)}` : `#/${route.screen}`;
}

export function go(route: Route): void {
  history.pushState({ steps: stepsBack() + 1 }, '', routeAddress(route));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Moves without adding a step to go back to, for example after saving a form. */
export function goInstead(route: Route): void {
  history.replaceState({ steps: stepsBack() }, '', routeAddress(route));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** How many of the app's own screens lie behind this one. None after Google's sign-in page, which must not be gone back to. */
function stepsBack(): number {
  const state = history.state as { steps?: number } | null;
  return state?.steps ?? 0;
}

/** Every screen but Home has a button for this, because nothing else leads Home. */
export function goBack(): void {
  if (stepsBack() > 0) history.back();
  else goInstead(HOME);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (listener) => {
      window.addEventListener('hashchange', listener);
      return () => window.removeEventListener('hashchange', listener);
    },
    () => location.hash,
  );
  return parseRoute(hash);
}
