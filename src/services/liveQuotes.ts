import { applySnapshot, applyTrade, isIndicator, type Instrument, type Quote } from '../domain';
import type { ConnectionStatus, IndicatorProblem, ProviderSet, QuoteEvents, QuoteProvider, QuoteProviderFactory } from '../providers';
import { createStore, type KeyedStore, type Store } from './store';

/** How long a provider may be down before a spare takes over. Hides brief drops. */
const GRACE = 10_000;

export type Connection = 'connecting' | 'live' | 'down';

export interface LiveQuotes {
  setInstruments(instruments: readonly Instrument[]): void;
  start(): void;
  /** Stops all price traffic, for when the app is hidden. */
  stop(): void;
  connection: Store<Connection>;
  isKeyRefused: Store<boolean>;
  /** Why an indicator has no new level, by its id. */
  indicatorProblems: Store<ReadonlyMap<string, IndicatorProblem>>;
}

interface Slot {
  factory: QuoteProviderFactory;
  provider: QuoteProvider | null;
  status: ConnectionStatus;
  /** Down for longer than the grace period. */
  isOut: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  notCovered: Set<string>;
}

/** Puts live prices into the quote store, choosing a provider for each instrument. */
export function createLiveQuotes(
  providers: Pick<ProviderSet, 'cryptoQuotes' | 'stockQuotes' | 'indicatorQuotes'>,
  quotes: KeyedStore<Quote>,
): LiveQuotes {
  const connection = createStore<Connection>('connecting');
  const isKeyRefused = createStore(false);
  const indicatorProblems = createStore<ReadonlyMap<string, IndicatorProblem>>(new Map());
  const chains: { covers(instrument: Instrument): boolean; slots: Slot[] }[] = [
    { covers: ({ kind }) => kind === 'crypto', slots: providers.cryptoQuotes.map(emptySlot) },
    { covers: (instrument) => instrument.kind === 'stock' && !isIndicator(instrument), slots: providers.stockQuotes.map(emptySlot) },
    { covers: isIndicator, slots: providers.indicatorQuotes.map(emptySlot) },
  ];
  let wanted: readonly Instrument[] = [];
  let isRunning = false;

  function assign(): void {
    if (!isRunning) return;
    for (const { covers, slots } of chains) {
      let waiting = wanted.filter((instrument) => covers(instrument) && instrument.priceSource === 'feed');
      for (const slot of slots) {
        const covered = waiting.filter((instrument) => !slot.notCovered.has(instrument.id));
        if (covered.length > 0) slot.provider ??= slot.factory(eventsFor(slot));
        slot.provider?.setInstruments(covered);
        // A provider that is out keeps trying, while the next one in line covers for it.
        if (!slot.isOut) waiting = waiting.filter((instrument) => slot.notCovered.has(instrument.id));
      }
    }
  }

  function eventsFor(slot: Slot): QuoteEvents {
    return {
      onTrade: (id, trade) => quotes.set(id, applyTrade(quotes.get(id), trade)),
      onSnapshot(id, snapshot) {
        const known = quotes.get(id);
        const previousClose = snapshot.previousClose ?? known?.previousClose ?? null;
        quotes.set(id, applySnapshot(known, { ...snapshot, previousClose }));
        if (indicatorProblems.get().has(id)) indicatorProblems.set(new Map([...indicatorProblems.get()].filter(([other]) => other !== id)));
      },
      onStatus(status) {
        slot.status = status;
        if (status === 'live') {
          clearTimeout(slot.timer);
          slot.timer = undefined;
          const wasOut = slot.isOut;
          slot.isOut = false;
          if (wasOut) assign();
        } else if (status === 'down') {
          slot.timer ??= setTimeout(() => {
            slot.isOut = true;
            assign();
            updateConnection();
          }, GRACE);
        }
        updateConnection();
      },
      onNotCovered(id) {
        if (slot.notCovered.has(id)) return;
        slot.notCovered.add(id);
        assign();
      },
      onIndicatorProblem: (id, reason) => indicatorProblems.set(new Map([...indicatorProblems.get(), [id, reason]])),
      onKeyRefused: () => isKeyRefused.set(true),
    };
  }

  function updateConnection(): void {
    // Indicators are asked for so rarely that they say nothing about the connection now.
    const active = chains.filter(({ covers }) => covers !== isIndicator).flatMap((chain) => chain.slots).filter((slot) => slot.provider);
    if (active.some((slot) => slot.status === 'live')) connection.set('live');
    else if (active.length > 0 && active.every((slot) => slot.isOut)) connection.set('down');
  }

  return {
    connection,
    isKeyRefused,
    indicatorProblems,
    setInstruments(instruments) {
      wanted = instruments;
      assign();
    },
    start() {
      if (isRunning) return;
      isRunning = true;
      connection.set('connecting');
      assign();
    },
    stop() {
      isRunning = false;
      for (const slot of chains.flatMap((chain) => chain.slots)) {
        clearTimeout(slot.timer);
        slot.provider?.stop();
        Object.assign(slot, { provider: null, status: 'connecting', isOut: false, timer: undefined });
      }
    },
  };
}

function emptySlot(factory: QuoteProviderFactory): Slot {
  return { factory, provider: null, status: 'connecting', isOut: false, timer: undefined, notCovered: new Set() };
}
