import { Segments } from '../../ui';
import { goInstead } from '../router';
import styles from './insights.module.css';

const TABS = [{ value: 'insights', text: 'Daily' }, { value: 'trends', text: 'Trends' }, { value: 'risk', text: 'Risk' }] as const;
type Tab = (typeof TABS)[number]['value'];

/** Moves between the parts of Insights, without a step to go back through. */
export function InsightsTabs({ shown }: { shown: Tab }) {
  return <div className={styles.tabs}><Segments<Tab> label="Which Insights" options={TABS} value={shown} onChange={(screen) => goInstead({ screen })} /></div>;
}
