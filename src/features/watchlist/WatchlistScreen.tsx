import { addToWatchlist, splitWatchlist } from '../../domain';
import { Note, ScreenHeader, SectionTitle } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { InstrumentPicker } from '../InstrumentPicker';
import { goBack } from '../router';
import { WatchedList } from './WatchedList';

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
  const portfolio = usePortfolio();
  const { watchlist } = portfolio;
  return (
    <>
      <WatchedList items={splitWatchlist(portfolio).prices} />
      <SectionTitle title="Add a price to follow" />
      <div style={{ padding: '0 16px' }}>
        {/* The key clears the search box after each one is added. */}
        <InstrumentPicker key={watchlist.length} label="Name or ticker" isForWatching onPick={(instrument) => void store.edit((data) => addToWatchlist(data, instrument))} />
      </div>
      <Note>Try Bitcoin, gold, USD/AUD or a US stock. Each can be added in US$, in Australian dollars (A$), or both. For a stock, type its ticker. These never count in your totals.</Note>
    </>
  );
}
