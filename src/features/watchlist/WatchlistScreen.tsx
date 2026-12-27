import { addToWatchlist, moveInWatchlist, removeFromWatchlist } from '../../domain';
import { IconButton, Note, Row, ScreenHeader, SectionTitle } from '../../ui';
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
  return (
    <>
      {watchlist.map((id, index) => {
        const instrument = instruments[id];
        if (!instrument) return null;
        const { name, symbol, kind } = instrument;
        return (
          <Row
            key={id} title={name} detail={kind === 'crypto' ? 'In A$' : kind === 'currency' ? 'Exchange rate' : symbol}
            end={
              <span style={{ display: 'flex' }}>
                <IconButton icon="up" label={`Move ${name} up`} disabled={index === 0} onClick={() => void store.edit((data) => moveInWatchlist(data, id, -1))} />
                <IconButton icon="down" label={`Move ${name} down`} disabled={index === watchlist.length - 1} onClick={() => void store.edit((data) => moveInWatchlist(data, id, 1))} />
                <IconButton icon="close" label={`Remove ${name}`} onClick={() => void store.edit((data) => removeFromWatchlist(data, id))} />
              </span>
            }
          />
        );
      })}
      <SectionTitle title="Add one" />
      <div style={{ padding: '0 16px' }}>
        {/* The key clears the search box after each one is added. */}
        <InstrumentPicker key={watchlist.length} label="Name or ticker" allowRates onPick={(instrument) => void store.edit((data) => addToWatchlist(data, instrument))} />
      </div>
      <Note>Try Bitcoin, Solana, AUD/USD or a US stock.</Note>
    </>
  );
}
