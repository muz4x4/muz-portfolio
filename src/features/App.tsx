import { Activity, useEffect, useRef, type ReactNode } from 'react';
import type { AppServices } from '../services';
import { HeaderEnd, IconButton } from '../ui';
import { AnalysisScreen } from './analysis/AnalysisScreen';
import styles from './App.module.css';
import { BackupReminder } from './backups/BackupReminder';
import { ResumeBackup } from './backups/ResumeBackup';
import { SignInReminder } from './drive/SignInReminder';
import { HeldUpdate } from './HeldUpdate';
import { HomeScreen } from './home/HomeScreen';
import { AppContext, useApp, useMediaQuery, usePortfolio, useStore, useSummary, useWorkspace } from './hooks';
import { Notices } from './Notices';
import { go, routeAddress, useRoute, type Route } from './router';
import { RecoveryScreen } from './RecoveryScreen';
import { SaveProblem, UnsavedSetting } from './SaveProblems';
import { Content } from './ScreenContent';
import { SetupGuide } from './setup/SetupGuide';
import { TickerScreen } from './ticker/TickerScreen';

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
  const damage = useStore(app.damage);
  const isDemo = workspace.mode === 'demo';
  const isSettingUp = !isDemo && setupStep !== 'done';
  const covering = !isSettingUp && (route.screen === 'analyse' || route.screen === 'ticker') ? instruments[route.id] : undefined;

  const openId = 'id' in route && route.id in instruments ? route.id : null;
  useEffect(() => workspace.market.setOpen(openId), [workspace, openId]);

  if (damage !== null) {
    return (
      <div className={styles.shell} data-mode="real">
        <main className={styles.screen}><RecoveryScreen problem={damage} /></main>
        <SaveProblem />
      </div>
    );
  }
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
      </Activity>
      {!isSettingUp && <Notices key={workspace.mode} />}
      {!isSettingUp && <BackupReminder />}
      {!isSettingUp && <ResumeBackup />}
      {!isSettingUp && <SignInReminder />}
      {!isSettingUp && <HeldUpdate />}
      <SaveProblem />
      <UnsavedSetting />
    </div>
  );
}

/** In the same place as on Home. On a wide screen Home, and its own gear, is always beside the open screen. */
const GEAR = <IconButton isLarge icon="settings" label="Settings" onClick={() => go({ screen: 'settings' })} />;

function Screens() {
  const opened = useRoute();
  // These cover everything, so their stock stays open underneath, ready for when they close.
  const route: Route = opened.screen === 'analyse' || opened.screen === 'ticker' ? { ...opened, screen: 'stock' } : opened;
  const { instruments } = usePortfolio();
  const isWide = useMediaQuery(WIDE);
  const largest = useSummary('1D').holdings[0]?.instrument.id;

  if (!isWide) {
    if (route.screen === 'home') return <Screen route={route}><HomeScreen openId={null} isChartBeside={false} /></Screen>;
    return <HeaderEnd value={route.screen === 'settings' ? null : GEAR}><Screen route={route}><Content route={route} isBeside={false} /></Screen></HeaderEnd>;
  }
  // Beside Home there is always something open: the largest holding, until another is tapped.
  const beside: Route = route.screen !== 'home' ? route : largest ? { screen: 'stock', id: largest } : { screen: 'help' };
  const isChartBeside = beside.screen === 'graph' || (beside.screen === 'stock' && instruments[beside.id] !== undefined);
  return (
    <div className={styles.split}>
      <main className={`${styles.screen} ${styles.ending}`}><HomeScreen openId={'id' in beside ? beside.id : null} isChartBeside={isChartBeside} /></main>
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
  return <main ref={box} className={`${styles.screen} ${styles.ending}`}>{children}</main>;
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
