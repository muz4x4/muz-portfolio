import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './features/App';
import { CrashScreen } from './features/CrashScreen';
import { StartProblem } from './features/StartProblem';
import { startApp, switchBeforeStart } from './services';
import './ui/theme.css';

const holder = document.getElementById('root');
if (!holder) throw new Error('The page has no #root element');
const root = createRoot(holder);

async function open(): Promise<void> {
  if (await switchBeforeStart()) return;
  try {
    const services = await startApp(__APP_VERSION__);
    root.render(<StrictMode><CrashScreen><App services={services} /></CrashScreen></StrictMode>);
  } catch (error) {
    root.render(<StartProblem error={error} />);
  }
}

void open();
