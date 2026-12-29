import { useMemo } from 'react';
import { assetHistory, assetsChange, assetsNow, assetStarts, rangeStart, RANGE_NAMES, addDays, type AssetStart, type Portfolio } from '../../domain';
import { formatMoney, formatMove, formatShortMove, Move, moveColour } from '../../ui';
import type { ChartFlow } from '../../ui/PriceChart';
import { useApp, usePortfolio, useStore, useToday } from '../hooks';
import graphStyles from '../portfolio/portfolio.module.css';
import { AssetChart } from './AssetChart';

/** All the assets together over the shared range. It needs no prices, so it never waits. */
export function AssetsGraph() {
  const app = useApp();
  const portfolio = usePortfolio();
  const range = useStore(app.range);
  const isHidden = useStore(app.areAmountsHidden);
  const today = useToday();
  const from = range === '1D' ? addDays(today, -1) : rangeStart(range, today);
  const points = useMemo(() => assetHistory(portfolio, from, today), [portfolio, from, today]);
  const starts = useMemo(() => startMarks(portfolio, false, isHidden), [portfolio, isHidden]);
  const change = assetsChange(portfolio, from);
  const added = addedSince(portfolio, from);

  return (
    <>
      <div className={graphStyles.top}>
        <div className={graphStyles.amount}>{formatMoney(assetsNow(portfolio), { isHidden })}</div>
        <div className={graphStyles.change}>
          {points.length > 0 && <Move direction={moveColour(change)}>{formatMove(change, { isHidden })} in valuations {range === 'ALL' ? 'since the start' : RANGE_NAMES[range]}</Move>}
        </div>
        {added > 0 && <div className={graphStyles.flows}>Not counting {formatMoney(added, { isHidden })} of assets added.</div>}
      </div>
      <AssetChart
        label="Assets over time" view={range} points={points} starts={starts}
        empty={points.length === 0 ? 'Nothing to show yet. Add an asset on Home, such as a car.' : 'You added your first asset today, so there’s nothing before now to draw.'}
      />
    </>
  );
}

const isAddedSince = (from: string | null) => ({ date }: AssetStart) => from === null || date > from;

/** What the assets first valued since a date were worth then. It moves a graph without being a gain. */
export function addedSince(portfolio: Portfolio, from: string | null): number {
  return assetStarts(portfolio).filter(isAddedSince(from)).reduce((total, { value }) => total + value, 0);
}

/** An upright line where each asset was added, with its name. */
export function startMarks(portfolio: Portfolio, isIntraday: boolean, isHidden: boolean): ChartFlow[] {
  return assetStarts(portfolio).map(({ asset, date, value }) => ({
    time: isIntraday ? new Date(`${date}T12:00:00`).getTime() : Date.parse(`${date}T00:00:00Z`),
    isIn: true,
    text: isHidden ? asset.name : `${asset.name} ${formatShortMove(value)}`,
  }));
}
