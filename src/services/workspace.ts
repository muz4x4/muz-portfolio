import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, NEVER_CHANGED } from '../domain';
import { demoProviders, realProviders, type ProviderKeys } from '../providers';
import {
  createMemoryHistoryCache, createMemoryRepository, createMemorySettings, type HistoryCache, type PortfolioRepository,
  type SettingsStore,
} from '../storage';
import { createDemoPortfolio } from './demoPortfolio';
import { createMarketData, type MarketData } from './marketData';
import { createPriceAlerts, type PriceAlerts } from './priceAlerts';
import { createPortfolioStore, type PortfolioStore } from './portfolioStore';

/**
 * One set of data and its prices. There are two: the user's own, and the demo. They share
 * all the same code but nothing else, so the demo can never touch real data.
 */
export interface Workspace {
  mode: 'real' | 'demo';
  portfolio: PortfolioStore;
  market: MarketData;
  alerts: PriceAlerts;
  /** Stops prices and lets go of the data. */
  close(): Promise<void>;
}

export async function openRealWorkspace(
  repository: PortfolioRepository,
  cache: HistoryCache,
  settings: SettingsStore,
  keys: ProviderKeys,
): Promise<Workspace> {
  const saved = (await repository.load()) ?? { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  return join('real', createPortfolioStore(repository, saved), createMarketData(realProviders(keys), cache, settings), settings);
}

/** New keys need new price feeds. The user's data carries on untouched. */
export async function withNewKeys(workspace: Workspace, cache: HistoryCache, settings: SettingsStore, keys: ProviderKeys): Promise<Workspace> {
  await workspace.close();
  return join('real', workspace.portfolio, createMarketData(realProviders(keys), cache, settings), settings);
}

export async function openDemoWorkspace(): Promise<Workspace> {
  const providers = demoProviders();
  const state = { portfolio: await createDemoPortfolio(providers, Date.now()), backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  const settings = createMemorySettings();
  const market = createMarketData(providers, createMemoryHistoryCache(), settings);
  return join('demo', createPortfolioStore(createMemoryRepository(state), state), market, settings);
}

async function join(mode: Workspace['mode'], portfolio: PortfolioStore, market: MarketData, settings: SettingsStore): Promise<Workspace> {
  await market.open(portfolio.get().portfolio);
  const unfollow = portfolio.subscribe(() => market.setPortfolio(portfolio.get().portfolio));
  const alerts = await createPriceAlerts(market, portfolio, settings);
  const close = () => {
    unfollow();
    alerts.close();
    return market.stop();
  };
  return { mode, portfolio, market, alerts, close };
}
