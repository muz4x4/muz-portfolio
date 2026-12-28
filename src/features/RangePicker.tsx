import { RANGES } from '../domain';
import { Segments } from '../ui';
import { useApp, useStore } from './hooks';

const OPTIONS = RANGES.map((range) => ({ value: range, text: range }));

/** Changes the one range that Home and the charts share. */
export function RangePicker() {
  const { range, setRange } = useApp();
  return <Segments label="Time range" options={OPTIONS} value={useStore(range)} onChange={setRange} />;
}
