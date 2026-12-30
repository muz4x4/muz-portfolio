import type { Instrument } from '../../domain';
import { Amounts, formatDate } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';
import styles from './insights.module.css';
import { StoryLink } from './insightsParts';

/** The likely reason behind a share's trend, in one line that opens. Nothing if none has been looked up. It only reads what is already here. */
export function ShareTrend({ instrument: { symbol } }: { instrument: Instrument }) {
  const { trends } = useStore(useApp().insights.state);
  const isDemo = useWorkspace().mode === 'demo';
  const note = isDemo ? null : trends?.shares.find((share) => share.symbol === symbol)?.note;
  if (!note) return null;
  return (
    <details className={styles.trend}>
      <summary><Amounts>{`Trend, ${formatDate(new Date(note.writtenAt).toLocaleDateString('en-CA'))}: ${note.reason}`}</Amounts></summary>
      <p><Amounts>{note.more}</Amounts></p>
      <StoryLink link={note.link} />
    </details>
  );
}
