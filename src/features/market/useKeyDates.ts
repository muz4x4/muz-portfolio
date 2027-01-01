import type { TrendsView } from '../../domain';
import { useDemoTrends } from '../insights/useDemoTrends';
import { useApp, useStore, useWorkspace } from '../hooks';

const NONE = { ahead: null, calendarCheckedAt: null };

/** What is ahead, as Insights last had it. Made up in the demo. */
export function useKeyDates(): Pick<TrendsView, 'ahead' | 'calendarCheckedAt'> {
  const { mode } = useWorkspace();
  const { trends } = useStore(useApp().insights.state);
  const demo = useDemoTrends();
  return (mode === 'demo' ? demo : trends) ?? NONE;
}
