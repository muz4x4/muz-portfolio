import { useState } from 'react';
import { MOST_COMPARED, type AnalysisOptions, type AnalysisSwitches, type Instrument } from '../../domain';
import { useApp, useStore } from '../hooks';
import { tickerLabel } from '../tickerLabel';
import { AlertEditor } from './AlertEditor';
import { Amounts } from '../../ui';
import styles from './analysis.module.css';

interface Choice {
  name: keyof AnalysisSwitches;
  text: string;
}

const PRICE: Choice[] = [
  { name: 'candles', text: 'Candlesticks' },
  { name: 'volumes', text: 'Volume' },
  { name: 'shortAverage', text: '50-day average' },
  { name: 'longAverage', text: '200-day average' },
  { name: 'bands', text: 'Bollinger Bands' },
  { name: 'strength', text: 'RSI' },
  { name: 'alerts', text: 'Price alerts' },
];
const PRICE_HELD: Choice[] = [{ name: 'trades', text: 'Buys and sells' }, { name: 'averageCost', text: 'Average price paid' }];
const HOLDING: Choice[] = [{ name: 'trades', text: 'Buys and sells' }, { name: 'averageCost', text: 'What you paid' }];

/** What the chart shows. Only the choices that fit the mode are offered. */
export function OptionsPanel({ instrument, candidates, hasTrades }: { instrument: Instrument; candidates: readonly Instrument[]; hasTrades: boolean }) {
  const app = useApp();
  const options = useStore(app.analysisOptions);
  const change = (changes: Partial<AnalysisOptions>) => app.setAnalysisOptions({ ...options, ...changes });

  if (options.mode === 'compare' || options.mode === 'ratio') {
    return <Others candidates={candidates} options={options} onChange={change} />;
  }
  const choices = options.mode === 'holding' ? HOLDING : hasTrades ? [...PRICE, ...PRICE_HELD] : PRICE;
  return (
    <>
      <div className={styles.choices} role="group" aria-label="Shown on this chart">
        {choices.map(({ name, text }) => (
          <button key={name} type="button" aria-pressed={options[name]} onClick={() => change({ [name]: !options[name] })}>{text}</button>
        ))}
      </div>
      {options.mode === 'price' && options.alerts && <AlertEditor instrument={instrument} />}
      {options.mode === 'price' && <Explanation />}
    </>
  );
}

/** Picks the stocks to compare with, or the one to divide by. */
function Others({ candidates, options, onChange }: { candidates: readonly Instrument[]; options: AnalysisOptions; onChange(changes: Partial<AnalysisOptions>): void }) {
  const isRatio = options.mode === 'ratio';
  const chosen = isRatio ? [options.ratioWith] : options.compareWith;
  const count = candidates.filter(({ id }) => chosen.includes(id)).length;

  function toggle(id: string) {
    if (isRatio) onChange({ ratioWith: id });
    // Ids that aren't offered here are kept, because they may belong to the demo or to another stock's list.
    else onChange({ compareWith: chosen.includes(id) ? options.compareWith.filter((other) => other !== id) : [...options.compareWith, id] });
  }
  if (candidates.length === 0) return <p className={styles.note}>There’s nothing else in your holdings or watchlist yet.</p>;
  return (
    <>
      <p className={styles.note}>{isRatio ? 'Divide this one’s price by:' : `Compare with up to ${MOST_COMPARED}:`}</p>
      <div className={styles.choices} role="group" aria-label={isRatio ? 'Divide by' : 'Compare with'}>
        {candidates.map((instrument) => {
          const { id } = instrument;
          return (
          <button key={id} type="button" aria-pressed={chosen.includes(id)} disabled={!isRatio && count >= MOST_COMPARED && !chosen.includes(id)} onClick={() => toggle(id)}><Amounts>{tickerLabel(instrument)}</Amounts></button>
          );
        })}
      </div>
    </>
  );
}

function Explanation() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.ask} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>What’s this?</button>
      {isOpen && (
        <dl className={styles.explanation}>
          <dt>50 and 200-day averages</dt>
          <dd>The average close over that many trading days. They smooth out daily moves to show the slower trend.</dd>
          <dt>Bollinger Bands</dt>
          <dd>The 20-day average, with a line two standard deviations above and below. The bands are wide when the price has been jumpy and narrow when it has been calm.</dd>
          <dt>RSI</dt>
          <dd>A score from 0 to 100 that compares the size of recent rises with recent falls, over 14 days. Many people call it high above 70 and low below 30. It can stay there for a long time.</dd>
          <dt>Prices in Australian dollars</dt>
          <dd>Every day is turned into Australian dollars at that day’s exchange rate, so a move in the dollar shows here too. These lines use daily closes, so they end at the last one.</dd>
        </dl>
      )}
    </>
  );
}
