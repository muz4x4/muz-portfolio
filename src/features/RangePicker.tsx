import { RANGES, type Range } from '../domain';
import { Segments } from '../ui';
import { useApp, useStore } from './hooks';

/**
 * Changes the one range that Home and the charts share. A screen that can't show every range offers
 * fewer, and says which `shown` one stands in for the rest.
 */
export function RangePicker({ offered = RANGES, shown }: { offered?: readonly Range[]; shown?: Range }) {
  const { range, setRange } = useApp();
  const chosen = useStore(range);
  const options = offered.map((name) => ({ value: name, text: name }));
  return <Segments label="Time range" options={options} value={shown ?? chosen} onChange={setRange} />;
}
