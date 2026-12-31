import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, NEVER_CHANGED } from '../domain';
import { demoProviders, realProviders, type ProviderKeys } from '../providers';
import {
  createMemoryHistoryCache, createMemoryRepository, createMemorySettings, type HistoryCache, type PortfolioRepository,
  type PortfolioState, type SettingsStore,
} from '../storage';
import { createChoices, type ChoiceStore } from './choices';
import { createDemoPortfolio, DEMO_CASH_GOALS } from './demoPortfolio';
import { createMarketData, type MarketData } from './marketData';
import { openPlannedAmount, type PlannedAmount } from './plannedAmount';
import { createPortfolioStore, type PortfolioStore } from './portfolioStore';

/**
 * One set of data and its prices. There are two: the user's own, and the demo. They share
 * all the same code but nothing else, so the demo can never touch real data.
 */
export interface Workspace {
  mode: 'real' | 'demo';
  portfolio: PortfolioStore;
  market: MarketData;
  choices: ChoiceStore;
  plannedAmount: PlannedAmount;
  /** Stops prices and lets go of the data. */
  close(): Promise<void>;
}

export async function openRealWorkspace(
  repository: PortfolioRepository,
  saved: PortfolioState | null,
  cache: HistoryCache,
  settings: SettingsStore,
  choices: ChoiceStore,
  keys: ProviderKeys,
  onUnsaved: () => void,
): Promise<Workspace> {
  const state = saved ?? { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  return join('real', createPortfolioStore(repository, state), createMarketData(realProviders(keys), cache, settings), choices, await openPlannedAmount(settings, onUnsaved));
}

/** New keys need new price feeds. The user's data carries on untouched. */
export async function withNewKeys(workspace: Workspace, cache: HistoryCache, settings: SettingsStore, choices: ChoiceStore, keys: ProviderKeys): Promise<Workspace> {
  await workspace.close();
  return join('real', workspace.portfolio, createMarketData(realProviders(keys), cache, settings), choices, workspace.plannedAmount);
}

export async function openDemoWorkspace(): Promise<Workspace> {
  const providers = demoProviders();
  const state = { portfolio: await createDemoPortfolio(providers, Date.now()), backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  const settings = createMemorySettings();
  const market = createMarketData(providers, createMemoryHistoryCache(), settings);
  const choices = await createChoices(settings);
  choices.change({ cashGoals: DEMO_CASH_GOALS });
  return join('demo', createPortfolioStore(createMemoryRepository(state), state), market, choices, await openPlannedAmount(settings));
}

async function join(mode: Workspace['mode'], portfolio: PortfolioStore, market: MarketData, choices: ChoiceStore, plannedAmount: PlannedAmount): Promise<Workspace> {
  await market.open(portfolio.get().portfolio);
  const unfollow = portfolio.subscribe(() => market.setPortfolio(portfolio.get().portfolio));
  const close = () => {
    unfollow();
    return market.stop();
  };
  return { mode, portfolio, market, choices, plannedAmount, close };
}
