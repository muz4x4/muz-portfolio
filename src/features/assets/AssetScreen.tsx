import { useMemo } from 'react';
import { assetHistory, valuationLines, type Asset } from '../../domain';
import { Button, formatDate, formatMoney, formatMove, Move, moveColour, Note, Row, ScreenHeader } from '../../ui';
import { useApp, usePortfolio, useStore, useToday } from '../hooks';
import { go, goBack } from '../router';
import { AssetChart } from './AssetChart';
import styles from './assets.module.css';

/** One asset: what it's worth, how that has moved, and every valuation, newest first. */
export function AssetScreen({ asset }: { asset: Asset }) {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const today = useToday();
  const lines = useMemo(() => valuationLines(portfolio, asset.id), [portfolio, asset.id]);
  const points = useMemo(() => assetHistory(portfolio, null, today, asset.id), [portfolio, today, asset.id]);
  const dots = useMemo(() => lines.map(({ valuation }) => Date.parse(`${valuation.date}T00:00:00Z`)), [lines]);
  const [latest] = lines;

  return (
    <>
      <ScreenHeader title={asset.name} onBack={goBack} />
      <div className={styles.top}>
        <div className={styles.value}>{latest ? formatMoney(latest.valuation.value, { isHidden }) : 'No value yet'}</div>
        <div className={styles.change}>
          {latest && latest.change === null && <span className={styles.since}>Valued {formatDate(latest.valuation.date)}</span>}
          {latest && latest.change !== null && <><Move direction={moveColour(latest.change)}>{formatMove(latest.change, { isHidden })}</Move>{latest.since && <span className={styles.since}> since {formatDate(latest.since)}</span>}</>}
        </div>
      </div>
      <AssetChart
        label={`${asset.name} over time`} view={asset.id} points={lines.length > 1 ? points : []} dots={dots}
        empty={latest ? 'Add another valuation to see a graph.' : 'Add a valuation to start its history.'}
      />
      <div className={styles.add}><Button onClick={() => go({ screen: 'add-valuation', id: asset.id })}>Add valuation</Button></div>
      {lines.length > 0 && (
        <section className={styles.valuations} aria-label="Valuations">
          <div className={styles.columns}><span>Date</span><span>Change</span><span>Valuation</span></div>
          {lines.map(({ valuation: { id, date, value, comment }, change }) => (
            <button key={id} type="button" className={styles.valuation} onClick={() => go({ screen: 'edit-valuation', id })}>
              <span className={styles.figures}>
                <span>{formatDate(date)}</span>
                <span>{change === null ? '–' : <Move direction={moveColour(change)}>{formatMove(change, { isHidden })}</Move>}</span>
                <span><b>{formatMoney(value, { isHidden })}</b></span>
              </span>
              {comment && <span className={styles.comment}>{comment}</span>}
            </button>
          ))}
        </section>
      )}
      {lines.length > 0 && <Note>Tap a valuation to change or delete it. Each value holds until the next.</Note>}
      <Row title="Rename or delete" detail={asset.name} onClick={() => go({ screen: 'edit-asset', id: asset.id })} />
    </>
  );
}
