import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './features/App';
import { StartProblem } from './features/StartProblem';
import { startApp } from './services';
import './ui/theme.css';

const holder = document.getElementById('root');
if (!holder) throw new Error('The page has no #root element');
const root = createRoot(holder);

startApp(__APP_VERSION__).then(
  (services) => root.render(<StrictMode><App services={services} /></StrictMode>),
  (error: unknown) => root.render(<StartProblem error={error} />),
);
