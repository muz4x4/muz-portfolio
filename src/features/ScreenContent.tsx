import { ScreenHeader } from '../ui';
import { AddAssetScreen, AddValuationScreen, EditAssetScreen, EditValuationScreen } from './assets/AssetForms';
import { AssetScreen } from './assets/AssetScreen';
import { AssetsScreen } from './assets/AssetsScreen';
import { BackupScreen } from './backups/BackupScreen';
import { RestoreScreen } from './backups/RestoreScreen';
import { CashAndSharesScreen } from './cash/CashAndSharesScreen';
import { CashScreen } from './cash/CashScreen';
import { IgCheckScreen } from './cash/IgCheckScreen';
import { DriveScreen } from './drive/DriveScreen';
import { AssistantSummaryScreen } from './drive/AssistantSummaryScreen';
import { LoadedStatementsScreen } from './drive/LoadedStatementsScreen';
import { StatementInboxScreen } from './drive/StatementInboxScreen';
import { HelpScreen } from './help/HelpScreen';
import { InsightsGuideScreen } from './insights/InsightsGuideScreen';
import { InsightsScreen } from './insights/InsightsScreen';
import { StockInsightsScreen } from './insights/StockInsights';
import { InsightsSetupScreen } from './insights/InsightsSetupScreen';
import { RiskScreen } from './insights/RiskScreen';
import { TrendsScreen } from './insights/TrendsScreen';
import { LoadFilesScreen } from './load/LoadFilesScreen';
import { usePortfolio } from './hooks';
import { AddMovementScreen, EditMovementScreen } from './money/MovementScreens';
import { MoneyScreen } from './money/MoneyScreen';
import { GraphScreen } from './portfolio/GraphScreen';
import { goBack, type Route } from './router';
import { KeysScreen } from './settings/KeysScreen';
import { SettingsScreen } from './settings/SettingsScreen';
import { AddSplitScreen, SplitScreen } from './stock/SplitScreens';
import { StockScreen } from './stock/StockScreen';
import { TradesScreen } from './stock/TradesScreen';
import { TypedPriceScreen } from './stock/TypedPriceScreen';
import { EditTradeScreen } from './trade/EditTradeScreen';
import { TradeScreen } from './trade/TradeScreen';
import { UserChangesScreen } from './trade/UserChangesScreen';
import { IndicatorsScreen } from './indicators/IndicatorsScreen';
import { MarketScreen } from './market/MarketScreen';
import { WatchlistScreen } from './watchlist/WatchlistScreen';

/** The screen that an address opens. */
export function Content({ route, isBeside }: { route: Route; isBeside: boolean }) {
  const { instruments, trades, movements, splits, assets, valuations, changes } = usePortfolio();
  if (route.screen === 'edit-trade') {
    const trade = trades.find((candidate) => candidate.id === route.id);
    const instrument = trade && instruments[trade.instrumentId];
    return trade && instrument ? <EditTradeScreen key={`${trade.id} ${changes.trades[trade.id]}`} trade={trade} instrument={instrument} /> : <Gone />;
  }
  if (route.screen === 'edit-movement') {
    const movement = movements.find((candidate) => candidate.id === route.id);
    return movement ? <EditMovementScreen key={`${movement.id} ${changes.movements[movement.id]}`} movement={movement} /> : <Gone />;
  }
  if (route.screen === 'split') {
    const split = splits.find((candidate) => candidate.id === route.id);
    return split ? <SplitScreen split={split} instrument={instruments[split.instrumentId]} /> : <Gone />;
  }
  if (route.screen === 'edit-valuation') {
    const valuation = valuations.find((candidate) => candidate.id === route.id);
    const asset = valuation && assets.find(({ id }) => id === valuation.assetId);
    return valuation && asset ? <EditValuationScreen key={`${valuation.id} ${changes.valuations[valuation.id]}`} asset={asset} valuation={valuation} /> : <Gone />;
  }
  if (route.screen === 'asset' || route.screen === 'edit-asset' || route.screen === 'add-valuation') {
    const asset = assets.find((candidate) => candidate.id === route.id);
    if (!asset) return <Gone />;
    if (route.screen === 'asset') return <AssetScreen key={asset.id} asset={asset} />;
    return route.screen === 'edit-asset' ? <EditAssetScreen key={`${asset.id} ${asset.name}`} asset={asset} /> : <AddValuationScreen key={asset.id} asset={asset} />;
  }
  if (route.screen === 'graph') return <GraphScreen graph={route.id} />;
  if ('id' in route) {
    const instrument = instruments[route.id];
    if (!instrument) return <Gone />;
    switch (route.screen) {
      case 'stock':
        return <StockScreen key={route.id} instrument={instrument} isBeside={isBeside} />;
      case 'trades':
        return <TradesScreen instrument={instrument} />;
      case 'add-split':
        return <AddSplitScreen instrument={instrument} />;
      case 'stock-insights':
        return <StockInsightsScreen key={route.id} instrument={instrument} />;
      case 'typed-price':
        return <TypedPriceScreen instrument={instrument} />;
    }
  }
  switch (route.screen) {
    case 'trade':
      return <TradeScreen />;
    case 'cash':
      return <CashScreen />;
    case 'cash-and-shares':
      return <CashAndSharesScreen />;
    case 'money':
      return <MoneyScreen />;
    case 'ig-check':
      return <IgCheckScreen />;
    case 'assets':
      return <AssetsScreen />;
    case 'add-asset':
      return <AddAssetScreen />;
    case 'add-movement':
      return <AddMovementScreen />;
    case 'load-files':
      return <LoadFilesScreen />;
    case 'changes':
      return <UserChangesScreen />;
    case 'us-market':
      return <MarketScreen />;
    case 'indicators':
      return <IndicatorsScreen />;
    case 'watchlist':
      return <WatchlistScreen />;
    case 'backup':
      return <BackupScreen />;
    case 'restore':
      return <RestoreScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'keys':
      return <KeysScreen />;
    case 'drive':
      return <DriveScreen />;
    case 'assistant-summary':
      return <AssistantSummaryScreen />;
    case 'insights':
      return <InsightsScreen />;
    case 'trends':
      return <TrendsScreen />;
    case 'risk':
      return <RiskScreen />;
    case 'insights-guide':
      return <InsightsGuideScreen />;
    case 'insights-setup':
      return <InsightsSetupScreen />;
    case 'statement-inbox':
      return <StatementInboxScreen />;
    case 'loaded-statements':
      return <LoadedStatementsScreen />;
    case 'help':
      return <HelpScreen />;
    default:
      return null;
  }
}

function Gone() {
  return <><ScreenHeader title="Not here now" onBack={goBack} /><p style={{ padding: '0 16px', color: 'var(--muted)' }}>That isn’t here any more.</p></>;
}
