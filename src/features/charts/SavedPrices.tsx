import { useEffect, useState } from 'react';
import { formatTime, formatWeekdayTime } from '../../ui';
import type { SavedNote } from '../useIntraday';
import styles from './charts.module.css';

/** One stock's prices usually arrive before anyone could read this, and the chart shouldn't jump for nothing. */
const SHOW_AFTER = 800;

/** What a graph says while its prices are saved ones and newer ones are on their way. Null when there is nothing to say yet. */
export function useSavedNote(note: SavedNote | null, isEarlierDay = false): string | null {
  const [isDue, setIsDue] = useState(false);
  const isOld = note !== null;
  useEffect(() => {
    if (!isOld) return;
    const timer = setTimeout(() => setIsDue(true), SHOW_AFTER);
    return () => {
      clearTimeout(timer);
      setIsDue(false);
    };
  }, [isOld]);

  if (!note || !isDue) return null;
  const { savedAt, progress } = note;
  const isToday = savedAt !== null && new Date(savedAt).toDateString() === new Date().toDateString();
  const when = savedAt === null ? 'earlier' : isToday ? formatTime(savedAt) : formatWeekdayTime(savedAt);
  const count = progress && progress.of > 1 ? ` ${progress.done} of ${progress.of}` : '';
  return `${isEarlierDay ? 'Earlier day, saved' : 'Saved'} ${when}${progress ? ` · updating${count}…` : ''}`;
}

/** Sits above the chart, in room that `data-noted` on the chart's frame makes for it. */
export function SavedPrices({ note }: { note: string | null }) {
  return note && <div className={styles.saved} role="status">{note}</div>;
}
