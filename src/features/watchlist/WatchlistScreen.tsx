import { addToWatchlist, moveInWatchlist, removeFromWatchlist } from '../../domain';
import { IconButton, Note, ReorderableList, Row, ScreenHeader, SectionTitle } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { InstrumentPicker } from '../InstrumentPicker';
import { goBack } from '../router';
import { describeCoin, tickerLabel } from '../tickerLabel';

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
          const { name, kind } = instrument;
          return (
            <Row
              title={name} detail={kind === 'crypto' ? describeCoin(instrument) : kind === 'currency' ? 'Exchange rate' : tickerLabel(instrument)}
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
        <InstrumentPicker key={watchlist.length} label="Name or ticker" isForWatching onPick={(instrument) => void store.edit((data) => addToWatchlist(data, instrument))} />
      </div>
      <Note>Try Bitcoin, gold, USD/AUD or a US stock. Each can be added in US$, in Australian dollars (A$), or both. For a stock, type its ticker. These never count in your totals.</Note>
    </>
  );
}
