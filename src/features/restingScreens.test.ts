// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { whatHolds } from '../services/resting';
import { createStore } from '../services/store';
import { routeAddress, type Route } from './router';

type Arguments = Parameters<typeof whatHolds>;

/**
 * Whether the app may switch versions by itself while each screen is open. A new screen won't compile until it is here.
 * `holds` is for work a reload would lose that no box shows, such as a choice, a file or a step reached.
 */
const SCREENS: Record<Route['screen'], 'safe' | 'holds'> = {
  home: 'safe', stock: 'safe', trades: 'safe', graph: 'safe', analyse: 'safe', cash: 'safe', money: 'safe', 'ig-check': 'safe',
  watchlist: 'safe', 'us-market': 'safe', indicators: 'safe', changes: 'safe', settings: 'safe', keys: 'safe', help: 'safe', drive: 'safe', 'assistant-summary': 'safe',
  insights: 'safe', trends: 'safe', risk: 'safe',
  'stock-insights': 'safe', 'insights-setup': 'safe', 'insights-guide': 'safe', assets: 'safe', asset: 'safe', split: 'safe',
  // Only boxes, which are watched on every screen.
  'cash-and-shares': 'safe', 'typed-price': 'safe', 'add-split': 'safe', 'add-asset': 'safe', 'edit-asset': 'safe', 'add-valuation': 'safe', 'edit-valuation': 'safe',
  // Only the step that loads a statement, which marks itself.
  'statement-inbox': 'safe',
  trade: 'holds', 'edit-trade': 'holds', 'add-movement': 'holds', 'edit-movement': 'holds', 'load-files': 'holds',
  'loaded-statements': 'holds', backup: 'holds', restore: 'holds', ticker: 'holds',
};
const WITHOUT_ID = new Set(['home', 'cash', 'money', 'ig-check', 'cash-and-shares', 'watchlist', 'indicators', 'changes', 'settings', 'keys', 'help', 'drive', 'assistant-summary', 'insights', 'trends', 'risk', 'insights-setup', 'insights-guide', 'assets', 'add-asset', 'trade', 'add-movement', 'load-files', 'statement-inbox', 'loaded-statements', 'backup', 'restore']);

it.each(Object.entries(SCREENS))('the %s screen: %s', (screen, expected) => {
  location.hash = routeAddress((WITHOUT_ID.has(screen) ? { screen } : { screen, id: 'stock:DEMO1' }) as Route);
  const real = { steps: createStore({ past: [], undone: [] }), saveProblem: createStore(null) };
  const held = whatHolds(createStore({ mode: 'real' }) as unknown as Arguments[0], real as unknown as Arguments[1], createStore<number | 'done'>('done'));
  expect(held).toBe(expected === 'safe' ? null : 'screen');
});
