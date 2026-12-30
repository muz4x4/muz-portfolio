import { useState } from 'react';
import { addToWatchlist, createIndicator, findIndicators, splitWatchlist, type Instrument } from '../../domain';
import { Button, Field, Message, Note, Row, ScreenHeader, SectionTitle } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { WatchedList } from '../watchlist/WatchedList';

/** The market indexes on Home: which ones, and in what order. */
export function IndicatorsScreen() {
  const { portfolio: store, market } = useWorkspace();
  const portfolio = usePortfolio();
  const [text, setText] = useState('');
  const { indicators } = splitWatchlist(portfolio);
  const offered = findIndicators(text).filter(({ id }) => !portfolio.watchlist.includes(id));
  const typed = /^\^[A-Za-z0-9.-]{1,11}$/.test(text.trim()) ? createIndicator(text) : null;
  const isTypedNew = typed !== null && !portfolio.watchlist.includes(typed.id) && !offered.some(({ id }) => id === typed.id);
  const add = (indicator: Instrument) => {
    setText('');
    void store.edit((data) => addToWatchlist(data, indicator));
  };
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
        {offered.map((indicator) => (
          <Row key={indicator.id} title={indicator.name} detail={indicator.symbol} onClick={() => add(indicator)} />
        ))}
        {isTypedNew && <Row title={`Add ${typed.symbol}`} detail="Not checked. The free plan has only nine indexes" onClick={() => add(typed)} />}
      </div>
      <Note>For one that isn’t listed, type its symbol as Yahoo Finance writes it, starting with ^. These are levels, not money, so they have no currency and never count in your totals.</Note>
    </>
  );
}
