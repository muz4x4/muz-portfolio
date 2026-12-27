import { RANGES, type Range } from '../domain';
import { Segments } from '../ui';

const OPTIONS = RANGES.map((range: Range) => ({ value: range, text: range }));

export function RangePicker({ range, onChange }: { range: Range; onChange(range: Range): void }) {
  return <Segments label="Time range" options={OPTIONS} value={range} onChange={onChange} />;
}
