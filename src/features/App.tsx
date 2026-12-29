import { Activity, useEffect, useRef, type ReactNode } from 'react';
import type { AppServices } from '../services';
import { Button, Dialog, Icon, type IconName } from '../ui';
import { AlertNotices } from './analysis/AlertNotices';
import { AnalysisScreen } from './analysis/AnalysisScreen';
import styles from './App.module.css';
import { BackupReminder } from './backups/BackupReminder';
import { BackupScreen } from './backups/BackupScreen';
import { ResumeBackup } from './backups/ResumeBackup';
import { RestoreScreen } from './backups/RestoreScreen';
import { CashScreen } from './cash/CashScreen';
import { IgCheckScreen } from './cash/IgCheckScreen';
import { DriveScreen } from './drive/DriveScreen';
import { StatementInboxScreen } from './drive/StatementInboxScreen';
import { HomeScreen } from './home/HomeScreen';
import { LoadFilesScreen } from './load/LoadFilesScreen';
import { AppContext, useApp, useMediaQuery, usePortfolio, useStore, useSummary, useWorkspace } from './hooks';
import { AddMovementScreen, EditMovementScreen } from './money/MovementScreens';
import { MoneyScreen } from './money/MoneyScreen';
import { GraphScreen } from './portfolio/GraphScreen';
import { go, routeAddress, useRoute, type Route } from './router';
import { HelpScreen } from './settings/HelpScreen';
import { KeysScreen } from './settings/KeysScreen';
import { SettingsScreen } from './settings/SettingsScreen';
import { SetupGuide } from './setup/SetupGuide';
import { StockScreen } from './stock/StockScreen';
import { TradesScreen } from './stock/TradesScreen';
import { TypedPriceScreen } from './stock/TypedPriceScreen';
import { TickerScreen } from './ticker/TickerScreen';
import { EditTradeScreen, TradeScreen } from './trade/TradeScreen';
import { WatchlistScreen } from './watchlist/WatchlistScreen';

/** Room for Home and a second screen side by side, as on an iPad. */
const WIDE = '(min-width: 744px) and (min-height: 500px)';

export function App({ services }: { services: AppServices }) {
  return <AppContext value={services}><Shell /></AppContext>;
}

function Shell() {
  const app = useApp();
  const workspace = useWorkspace();
  const { instruments } = usePortfolio();
  const route = useRoute();
  const setupStep = useStore(app.setupStep);
  const isDemo = workspace.mode === 'demo';
  const isSettingUp = !isDemo && setupStep !== 'done';
  const covering = !isSettingUp && (route.screen === 'analyse' || route.screen === 'ticker') ? instruments[route.id] : undefined;

  return (
    <div className={styles.shell} data-mode={workspace.mode}>
      {covering && route.screen === 'analyse' && <AnalysisScreen key={`${workspace.mode} ${covering.id}`} instrument={covering} />}
      {covering && route.screen === 'ticker' && <TickerScreen key={`${workspace.mode} ${covering.id}`} instrument={covering} />}
      {/* These cover the window, so what is underneath rests until they close. */}
      <Activity mode={covering ? 'hidden' : 'visible'}>
        {isDemo && <DemoBar />}
        {isSettingUp
          ? <main className={styles.screen}><SetupGuide step={setupStep} /></main>
          // A new key means every screen starts afresh when switching to or from the demo.
          : <Screens key={workspace.mode} />}
        {!isSettingUp && <Navigation />}
      </Activity>
      {!isSettingUp && <AlertNotices />}
      {!isSettingUp && <BackupReminder />}
      {!isSettingUp && <ResumeBackup />}
      <SaveProblem />
      <UnsavedSetting />
    </div>
  );
}

function Screens() {
  const opened = useRoute();
  // These cover everything, so their stock stays open underneath, ready for when they close.
  const route: Route = opened.screen === 'analyse' || opened.screen === 'ticker' ? { ...opened, screen: 'stock' } : opened;
  const { instruments } = usePortfolio();
  const isWide = useMediaQuery(WIDE);
  const largest = useSummary('1D').holdings[0]?.instrument.id;

  if (!isWide) {
    return <Screen route={route}>{route.screen === 'home' ? <HomeScreen openId={null} isChartBeside={false} /> : <Content route={route} isBeside={false} />}</Screen>;
  }
  // Beside Home there is always something open: the largest holding, until another is tapped.
  const beside: Route = route.screen !== 'home' ? route : largest ? { screen: 'stock', id: largest } : { screen: 'help' };
  const isChartBeside = beside.screen === 'graph' || (beside.screen === 'stock' && instruments[beside.id] !== undefined);
  return (
    <div className={styles.split}>
      <main className={`${styles.screen} ${styles.aboveTabs}`}><HomeScreen openId={'id' in beside ? beside.id : null} isChartBeside={isChartBeside} /></main>
      <Screen route={beside}><Content route={beside} isBeside={beside.screen === 'stock'} /></Screen>
    </div>
  );
}

/** Scrolls back to the top whenever a different screen opens. */
function Screen({ route, children }: { route: Route; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const address = routeAddress(route);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [address]);
  return <main ref={box} className={`${styles.screen} ${styles.aboveTabs}`}>{children}</main>;
}

function Content({ route, isBeside }: { route: Route; isBeside: boolean }) {
  const { instruments, trades, movements, changes } = usePortfolio();
  if (route.screen === 'edit-trade') {
    const trade = trades.find((candidate) => candidate.id === route.id);
    const instrument = trade && instruments[trade.instrumentId];
    return trade && instrument ? <EditTradeScreen key={`${trade.id} ${changes.trades[trade.id]}`} trade={trade} instrument={instrument} /> : <Gone />;
  }
  if (route.screen === 'edit-movement') {
    const movement = movements.find((candidate) => candidate.id === route.id);
    return movement ? <EditMovementScreen key={`${movement.id} ${changes.movements[movement.id]}`} movement={movement} /> : <Gone />;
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
      case 'typed-price':
        return <TypedPriceScreen instrument={instrument} />;
      case 'trade-in':
        return <TradeScreen key={route.id} instrument={instrument} />;
    }
  }
  switch (route.screen) {
    case 'trade':
      return <TradeScreen key="new" instrument={null} />;
    case 'cash':
      return <CashScreen />;
    case 'money':
      return <MoneyScreen />;
    case 'ig-check':
      return <IgCheckScreen />;
    case 'add-movement':
      return <AddMovementScreen />;
    case 'load-files':
      return <LoadFilesScreen />;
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
    case 'statement-inbox':
      return <StatementInboxScreen />;
    case 'help':
      return <HelpScreen />;
    default:
      return null;
  }
}

function Gone() {
  return <p style={{ padding: 24, color: 'var(--muted)' }}>That isn’t in your portfolio any more.</p>;
}

function DemoBar() {
  const { leaveDemo, resetDemo, setupStep } = useApp();
  const isSetUp = useStore(setupStep) === 'done';
  const goHome = () => go({ screen: 'home' });
  return (
    <div className={styles.demoBar}>
      <span><strong>Demo mode</strong>Nothing here is real</span>
      <button type="button" onClick={() => void resetDemo().then(goHome)}>Reset</button>
      <button type="button" onClick={() => void leaveDemo().then(goHome)}>{isSetUp ? 'Back to my data' : 'Back to setup'}</button>
    </div>
  );
}

/** A change that wasn't saved must never pass unnoticed, whichever screen made it. */
function SaveProblem() {
  const { portfolio } = useWorkspace();
  const problem = useStore(portfolio.saveProblem);
  if (!problem) return null;
  return (
    <Dialog label="That wasn’t saved">
      <h2 style={{ fontSize: 24 }}>That wasn’t saved</h2>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>{problem}</p>
      <Button onClick={portfolio.dismissSaveProblem}>OK</Button>
    </Dialog>
  );
}

/** The choice works until the app closes, so this only warns. */
function UnsavedSetting() {
  const { isSettingUnsaved, dismissUnsavedSetting } = useApp();
  if (!useStore(isSettingUnsaved)) return null;
  return (
    <Dialog label="That setting wasn’t saved">
      <h2 style={{ fontSize: 24 }}>That setting wasn’t saved</h2>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>It will work until you close the app, then go back to what it was. The device may be low on space. Your trades and cash haven’t been changed.</p>
      <Button onClick={dismissUnsavedSetting}>OK</Button>
    </Dialog>
  );
}

const TABS: { screen: 'home' | 'trade' | 'cash'; text: string; icon: IconName; covers: Route['screen'][] }[] = [
  { screen: 'home', text: 'Home', icon: 'home', covers: ['home', 'graph', 'stock', 'analyse', 'ticker', 'trades', 'typed-price'] },
  { screen: 'trade', text: 'Trade', icon: 'trade', covers: ['trade', 'trade-in', 'edit-trade', 'load-files'] },
  { screen: 'cash', text: 'Cash', icon: 'cash', covers: ['cash', 'money', 'ig-check', 'add-movement', 'edit-movement'] },
];

function Navigation() {
  const route = useRoute();
  const { portfolio } = useWorkspace();
  const { past, undone } = useStore(portfolio.steps);
  return (
    <nav className={styles.nav}>
      {TABS.map(({ screen, text, icon, covers }) => (
        <button key={screen} type="button" aria-current={covers.includes(route.screen) ? 'page' : undefined} onClick={() => go({ screen })}>
          <Icon name={icon} />
          <span>{text}</span>
        </button>
      ))}
      {past.length + undone.length > 0 && (
        <>
          <button type="button" disabled={past.length === 0} onClick={() => void portfolio.undo()}><Icon name="undo" /><span>Undo</span></button>
          <button type="button" disabled={undone.length === 0} onClick={() => void portfolio.redo()}><Icon name="redo" /><span>Redo</span></button>
        </>
      )}
    </nav>
  );
}
