import type { ReactNode } from 'react';
import type { Freshness } from '../../domain';
import styles from './cash.module.css';

/** Text whose colour is the traffic light for the broker's file: green, yellow or red. Needs a dark background. */
export function ByAge({ freshness, children }: { freshness: Freshness | null; children: ReactNode }) {
  return <span className={styles.byAge} data-freshness={freshness ?? undefined}>{children}</span>;
}
