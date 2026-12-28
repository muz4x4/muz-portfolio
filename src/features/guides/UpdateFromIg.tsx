import { useId, useState } from 'react';
import { Button, LinkButton } from '../../ui';
import { usePortfolio, useToday } from '../hooks';
import { go } from '../router';
import styles from './guides.module.css';
import { IG_ADDRESS, igDate } from './igSite';

interface UpdateFromIgProps {
  look?: 'primary' | 'light' | 'raised' | 'plain';
  /** On Load files itself, where the files are chosen just below. */
  isOnLoadFiles?: boolean;
}

/**
 * What to download from IG to bring the app up to date, with the exact dates. The steps come before the
 * link, because an app on the Home Screen has no tabs, so they can't be read once IG is open.
 */
export function UpdateFromIg({ look = 'raised', isOnLoadFiles = false }: UpdateFromIgProps) {
  const { cashFileOn } = usePortfolio();
  const today = useToday();
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();

  return (
    <div>
      <Button look={look} aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>Update from IG</Button>
      {isOpen && (
        <div id={id} className={styles.update}>
          <p>Read this first. You’ll need the dates.</p>
          <dl>
            <div><dt>From</dt><dd>{cashFileOn ? igDate(cashFileOn) : 'Before your first deposit'}</dd></div>
            <div><dt>To</dt><dd>{igDate(today)}</dd></div>
          </dl>
          <ol>
            <li>In IG, open <strong>Live accounts</strong>, then your <strong>share trading</strong> account, then <strong>History</strong>.</li>
            <li>On the <strong>Transactions</strong> tab, choose those dates, tap <strong>Show History</strong>, then <strong>Download CSV</strong>.</li>
            <li>Do the same on the <strong>Trade history</strong> tab.</li>
            <li>Come back here and {isOnLoadFiles ? 'tap' : 'tap Load files, then'} <strong>Choose files</strong>. Choose both.</li>
          </ol>
          <LinkButton look="light" href={IG_ADDRESS}>Open IG</LinkButton>
          {!isOnLoadFiles && <Button look="plain" onClick={() => go({ screen: 'load-files' })}>Load files</Button>}
        </div>
      )}
    </div>
  );
}
