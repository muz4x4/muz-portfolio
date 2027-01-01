import { useCallback, useMemo } from 'react';
import { holdingValues, positionsByDay, type DailyClose, type Trade } from '../../domain';
import { formatMoney, formatMove, formatUnits, MASK } from '../../ui';
import { BARE, COLOURS, datedValues, valueOn, type Drawing, type ReadoutItem } from './drawing';

/** What the units held were worth each day, which jumps at each buy and sale, beside what they cost. */
export function useHoldingDrawing(days: readonly DailyClose[], trades: readonly Trade[], from: string, hasCost: boolean, isHidden: boolean): Drawing {
  const formatValue = useCallback((value: number) => formatMoney(value, { isHidden }), [isHidden]);
  return useMemo(() => {
    const positions = positionsByDay(days, trades);
    const values = holdingValues(days, positions);
    const cost = datedValues(days, positions, (position) => position.costHome);
    const units = datedValues(days, positions, (position) => position.units);
    const colour = (valueOn(values, null) ?? 0) < (valueOn(cost, null) ?? 0) ? COLOURS.down : COLOURS.up;

    function readout(date: string | null): ReadoutItem[] {
      const [value, paid, held] = [valueOn(values, date), valueOn(cost, date), valueOn(units, date)];
      if (value === null || paid === null || held === null) return [{ name: 'My holding', value: 'None yet' }];
      return [
        { name: 'Value', value: formatValue(value), colour },
        { name: 'You paid', value: formatValue(paid), colour: COLOURS.paid },
        { name: 'Profit still held', value: formatMove(value - paid, { isHidden }) },
        { name: 'Units', value: isHidden ? MASK : formatUnits(Number(held.toFixed(4))) },
      ];
    }
    const start = values[0]?.date ?? from;
    return {
      ...BARE,
      from: start > from ? start : from,
      lines: [
        { id: 'holding', colour, look: 'filled', values },
        ...(hasCost ? [{ id: 'cost', colour: COLOURS.paid, look: 'steps' as const, values: cost, isOptional: true }] : []),
      ],
      formatValue,
      readout,
    };
  }, [days, trades, from, hasCost, isHidden, formatValue]);
}
