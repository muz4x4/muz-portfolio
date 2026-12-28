import { useState } from 'react';
import type { CashCheck } from '../../domain';
import { Button, Card, formatDate } from '../../ui';
import { UpdateFromIg } from '../guides';
import { useApp, useStore, useToday } from '../hooks';
import { ByAge } from './ByAge';
import styles from './cash.module.css';
import { describeCashCheck } from './cashCheckText';
import { useWorkedOutCash } from './useWorkedOutCash';

/** Sets the balance the user entered against their broker's files, and says how recent those are. */
export function CashCheckCard({ check }: { check: CashCheck }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const applyBalance = useWorkedOutCash();
  const [isSaving, setIsSaving] = useState(false);
  const { gap, compared, source, workedOut, fileAge, canUse } = describeCashCheck(check, useToday(), isHidden);
  const { fileOn, freshness, outBy } = check;
  const age = fileOn && `File from ${formatDate(fileOn)}, ${fileAge}.`;
  const isStale = freshness === 'ageing' || freshness === 'old';

  async function apply(): Promise<void> {
    setIsSaving(true);
    await applyBalance(check.workedOut);
    setIsSaving(false);
  }

  return (
    <Card>
      <div className={styles.check}>
        {outBy !== null && <div className={styles.gap}>{gap && <small>Out by</small>}<ByAge freshness={freshness}>{gap ?? `Matches ${source}`}</ByAge></div>}
        {gap && <p>That’s {compared}, which is {workedOut}.</p>}
        {outBy === null && <p>{check.workedOut < 0 ? `The balance worked out from ${source} is below zero, so something earlier is missing.` : 'Your total leaves cash out until you set it.'}</p>}
        {/* The number carries the colour. Without one, the file's age does. */}
        {fileOn && <p>{outBy === null ? <ByAge freshness={freshness}>{age}</ByAge> : age}</p>}
        <p className={styles.quiet}>A recent Transactions file from your broker keeps this right.</p>
        <div className={styles.actions}>
          {canUse && <Button look={isStale ? 'raised' : 'light'} disabled={isSaving} onClick={() => void apply()}>Use {workedOut}</Button>}
          {fileOn && <UpdateFromIg look={isStale ? 'light' : 'raised'} />}
        </div>
      </div>
    </Card>
  );
}
