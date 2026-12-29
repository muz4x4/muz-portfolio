import { useSyncExternalStore } from 'react';

/** Every screen, and what it needs to open. */
export type Route =
  | { screen: 'home' | 'trade' | 'cash' | 'money' | 'add-movement' | 'load-files' | 'watchlist' | 'backup' | 'restore' | 'settings' | 'keys' | 'help' | 'drive' | 'statement-inbox' | 'ig-check' }
  | { screen: 'stock' | 'analyse' | 'ticker' | 'trades' | 'typed-price' | 'trade-in'; id: string }
  | { screen: 'edit-trade' | 'edit-movement'; id: string }
  | { screen: 'graph'; id: Graph };

/** What the graph of the whole portfolio shows. */
export type Graph = 'value' | 'profit' | 'cash';
const GRAPHS = new Set(['value', 'profit', 'cash']);

const HOME: Route = { screen: 'home' };
const PLAIN = new Set(['home', 'trade', 'cash', 'money', 'add-movement', 'load-files', 'watchlist', 'backup', 'restore', 'settings', 'keys', 'help', 'drive', 'statement-inbox', 'ig-check']);
const WITH_ID = new Set(['stock', 'analyse', 'ticker', 'trades', 'typed-price', 'trade-in', 'edit-trade', 'edit-movement']);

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
  location.hash = routeAddress(route);
}

/** Moves without adding a step to go back to, for example after saving a form. */
export function goInstead(route: Route): void {
  history.replaceState(null, '', routeAddress(route));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function goBack(): void {
  if (history.length > 1) history.back();
  else go(HOME);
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
