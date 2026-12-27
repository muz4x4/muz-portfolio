import { useEffect, useRef, type ReactNode } from 'react';
import type { AppServices } from '../services';
import { Icon, type IconName } from '../ui';
import styles from './App.module.css';
import { BackupReminder } from './backups/BackupReminder';
import { BackupScreen } from './backups/BackupScreen';
import { RestoreScreen } from './backups/RestoreScreen';
import { CashScreen } from './cash/CashScreen';
import { HomeScreen } from './home/HomeScreen';
import { AppContext, useApp, useMediaQuery, usePortfolio, useStore, useSummary, useWorkspace } from './hooks';
import { go, routeAddress, useRoute, type Route } from './router';
import { HelpScreen } from './settings/HelpScreen';
import { KeysScreen } from './settings/KeysScreen';
import { SettingsScreen } from './settings/SettingsScreen';
import { SetupGuide } from './setup/SetupGuide';
import { StockScreen } from './stock/StockScreen';
import { TradesScreen } from './stock/TradesScreen';
import { TypedPriceScreen } from './stock/TypedPriceScreen';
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
  const setupStep = useStore(app.setupStep);
  const isDemo = workspace.mode === 'demo';
  const isSettingUp = !isDemo && setupStep !== 'done';

  return (
    <div className={styles.shell} data-mode={workspace.mode}>
      {isDemo && <DemoBar />}
      {isSettingUp
        ? <main className={styles.screen}><SetupGuide step={setupStep} /></main>
        // A new key means every screen starts afresh when switching to or from the demo.
        : <Screens key={workspace.mode} />}
      {!isSettingUp && <Navigation />}
      {!isSettingUp && <BackupReminder />}
    </div>
  );
}

function Screens() {
  const route = useRoute();
  const isWide = useMediaQuery(WIDE);
  const largest = useSummary('1D').holdings[0]?.instrument.id;

  if (!isWide) {
    return <Screen route={route}>{route.screen === 'home' ? <HomeScreen openId={null} /> : <Content route={route} isBeside={false} />}</Screen>;
  }
  // Beside Home there is always something open: the largest holding, until another is tapped.
  const beside: Route = route.screen !== 'home' ? route : largest ? { screen: 'stock', id: largest } : { screen: 'help' };
  return (
    <div className={styles.split}>
      <main className={styles.screen}><HomeScreen openId={'id' in beside ? beside.id : null} /></main>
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
  return <main ref={box} className={styles.screen}>{children}</main>;
}

function Content({ route, isBeside }: { route: Route; isBeside: boolean }) {
  const { instruments, trades } = usePortfolio();
  if (route.screen === 'edit-trade') {
    const trade = trades.find((candidate) => candidate.id === route.id);
    const instrument = trade && instruments[trade.instrumentId];
    return trade && instrument ? <EditTradeScreen key={trade.id} trade={trade} instrument={instrument} /> : <Gone />;
  }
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
  const { leaveDemo } = useApp();
  return (
    <div className={styles.demoBar}>
      <span><strong>Demo mode</strong>Nothing here is real</span>
      <button type="button" onClick={() => void leaveDemo().then(() => go({ screen: 'home' }))}>Back to my data</button>
    </div>
  );
}

const TABS: { screen: 'home' | 'trade' | 'cash'; text: string; icon: IconName; covers: Route['screen'][] }[] = [
  { screen: 'home', text: 'Home', icon: 'home', covers: ['home', 'stock', 'trades', 'typed-price'] },
  { screen: 'trade', text: 'Trade', icon: 'trade', covers: ['trade', 'trade-in', 'edit-trade'] },
  { screen: 'cash', text: 'Cash', icon: 'cash', covers: ['cash'] },
];

function Navigation() {
  const route = useRoute();
  return (
    <nav className={styles.nav}>
      {TABS.map(({ screen, text, icon, covers }) => (
        <button key={screen} type="button" aria-current={covers.includes(route.screen) ? 'page' : undefined} onClick={() => go({ screen })}>
          <Icon name={icon} />
          <span>{text}</span>
        </button>
      ))}
    </nav>
  );
}
