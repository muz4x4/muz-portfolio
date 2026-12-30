import { useState } from 'react';
import { addToWatchlist, createIndicator, FREE_INDICATORS, matchIndicators, nameOf, OTHER_INDICATORS, splitWatchlist, type Instrument } from '../../domain';
import type { PlanCheck } from '../../services';
import { Button, Field, Message, Note, Row, ScreenHeader, SectionTitle } from '../../ui';
import { usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { WatchedList } from '../watchlist/WatchedList';

/** The market indexes on Home: which ones, and in what order. */
export function IndicatorsScreen() {
  const { portfolio: store, market } = useWorkspace();
  const portfolio = usePortfolio();
  const [text, setText] = useState('');
  const { indicators } = splitWatchlist(portfolio);
  const isNew = ({ id }: Instrument) => !portfolio.watchlist.includes(id);
  const typed = /^\^[A-Za-z0-9.-]{1,11}$/.test(text.trim()) ? createIndicator(text) : null;
  const add = (indicator: Instrument) => {
    setText('');
    void store.edit((data) => addToWatchlist(data, indicator));
  };
  const free = matchIndicators(FREE_INDICATORS, text).filter(({ instrument }) => isNew(instrument));
  const isOffered = typed !== null && free.some(({ instrument }) => instrument.id === typed.id);
  return (
    <>
      <ScreenHeader title="Indicators" subtitle="Market levels, not counted in your totals" onBack={goBack} />
      {!market.hasIndicatorFeed && (
        <div style={{ padding: '0 16px 12px', display: 'grid', gap: 10 }}>
          <Message tone="plain">Levels need a free key from Financial Modeling Prep. Your other price keys don’t cover market indexes.</Message>
          <Button look="plain" onClick={() => go({ screen: 'keys' })}>Add the key</Button>
        </div>
      )}
      <WatchedList items={indicators} />
      <SectionTitle title="Add an indicator" />
      <div style={{ padding: '0 16px' }}>
        <Field label="Name or symbol" value={text} onChange={(event) => setText(event.target.value)} placeholder="Such as ^VIX" autoCapitalize="characters" />
        {free.map(({ instrument, meaning }) => (
          <Row key={instrument.id} title={instrument.name} detail={`${instrument.symbol}. ${meaning}`} onClick={() => add(instrument)} />
        ))}
        {typed && isNew(typed) && !isOffered && <Row title={`Add ${typed.symbol}`} detail={nameOf(typed) === typed.symbol ? 'Not checked. The free plan has only some indexes' : nameOf(typed)} onClick={() => add(typed)} />}
        {market.planCheck && <MoreIndicators check={market.planCheck} text={text} isNew={isNew} onAdd={add} />}
      </div>
      <Note>For one that isn’t listed, type its symbol as Yahoo Finance writes it, starting with ^. These are levels, not money, so they have no currency and never count in your totals.</Note>
    </>
  );
}

interface MoreIndicatorsProps {
  check: PlanCheck;
  text: string;
  isNew(indicator: Instrument): boolean;
  onAdd(indicator: Instrument): void;
}

/** The ones a plan may not have, offered only after asking. */
function MoreIndicators({ check, text, isNew, onAdd }: MoreIndicatorsProps) {
  const { stage, found, lacking } = useStore(check.state);
  const inPlan = OTHER_INDICATORS.filter(({ instrument }) => found.includes(instrument.id) && isNew(instrument));
  const missing = OTHER_INDICATORS.filter(({ instrument }) => lacking.includes(instrument.id));
  return (
    <>
      {matchIndicators(inPlan, text).map(({ instrument, meaning }) => (
        <Row key={instrument.id} title={instrument.name} detail={`${instrument.symbol}. ${meaning}`} onClick={() => onAdd(instrument)} />
      ))}
      <div style={{ display: 'grid', gap: 10, padding: '12px 0' }}>
        {stage === 'failed' && <Message tone="problem">The check stopped, because the price source didn’t answer or today’s requests are used up. Try again later.</Message>}
        {stage === 'finished' && <Message tone="plain">Checked. Your plan has {found.length} more{missing.length > 0 && <>, and doesn’t have {missing.map(({ instrument }) => instrument.name).join(', ')}</>}.</Message>}
        {stage !== 'finished' && (
          <Button look="plain" disabled={stage === 'checking'} onClick={() => void check.start()}>
            {stage === 'checking' ? `Checking ${found.length + lacking.length + 1} of ${check.size}…` : 'See what else my plan has'}
          </Button>
        )}
        {stage === 'resting' && <span style={{ color: 'var(--muted)' }}>Looks for {check.size} more, such as interest rates and the Australian market. It uses {check.size} of the free plan’s 250 requests a day.</span>}
      </div>
    </>
  );
}
