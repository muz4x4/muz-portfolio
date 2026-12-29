import { addToWatchlist, moveInWatchlist, removeFromWatchlist } from '../../domain';
import { IconButton, Note, ReorderableList, Row, ScreenHeader, SectionTitle } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { usePortfolio, useWorkspace } from '../hooks';
import { InstrumentPicker } from '../InstrumentPicker';
import { goBack } from '../router';

export function WatchlistScreen() {
  return (
    <>
      <ScreenHeader title="Watchlist" subtitle="Not counted in your totals" onBack={goBack} />
      <WatchlistEditor />
    </>
  );
}

/** Also a step in the setup guide. */
export function WatchlistEditor() {
  const { portfolio: store } = useWorkspace();
  const { watchlist, instruments } = usePortfolio();
  const watched = watchlist.map((id) => ({ id, name: instruments[id]?.name ?? id }));
  return (
    <>
      <ReorderableList items={watched} onMove={(id, steps) => store.edit((data) => moveInWatchlist(data, id, steps))}>
        {(id, handle) => {
          const instrument = instruments[id];
          if (!instrument) return null;
          const { name, symbol, kind, currency } = instrument;
          return (
            <Row
              title={name} detail={kind === 'crypto' ? `In ${currencySymbol(currency)}` : kind === 'currency' ? 'Exchange rate' : symbol}
              end={
                <span style={{ display: 'flex', alignItems: 'center', marginRight: -8 }}>
                  <IconButton icon="close" label={`Remove ${name}`} onClick={() => void store.edit((data) => removeFromWatchlist(data, id))} />
                  {handle}
                </span>
              }
            />
          );
        }}
      </ReorderableList>
      <SectionTitle title="Add a price to follow" />
      <div style={{ padding: '0 16px' }}>
        {/* The key clears the search box after each one is added. */}
        <InstrumentPicker key={watchlist.length} label="Name or ticker" allowRates onPick={(instrument) => void store.edit((data) => addToWatchlist(data, instrument))} />
      </div>
      <Note>Try Bitcoin, Solana, USD/AUD or a US stock. A coin can be added in US$, in A$, or both. These never count in your totals.</Note>
    </>
  );
}
