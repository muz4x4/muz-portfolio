import { useState } from 'react';
import { addToWatchlist, type Instrument, type Portfolio } from '../../domain';
import { instrumentFromYahoo, planImport, type ImportChoices, type OpenedFiles } from '../../services';
import { Message } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { CheckImport } from './CheckImport';
import { CheckTickers } from './CheckTickers';
import { ChooseFiles } from './ChooseFiles';
import { LoadedMessage, type Loaded } from './LoadedMessage';

type Stage =
  | { name: 'choose' }
  | { name: 'tickers' | 'check'; opened: OpenedFiles }
  | { name: 'loaded'; loaded: Loaded; before: Portfolio };

export type OtherChoices = Omit<ImportChoices, 'stocks'> & { withWatched: boolean };

interface LoadFilesStepsProps {
  /** Something already opened, such as a statement from the inbox, in place of choosing files. */
  start?: { opened: OpenedFiles; onSaved(): void; onCancel(): void };
  onLoaded(): void;
}

/** Choose files, say which stock each name is, check what will change, and only then save. */
export function LoadFilesSteps({ start, onLoaded }: LoadFilesStepsProps) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const [stage, setStage] = useState<Stage>(() => (start ? firstStage(start.opened) : { name: 'choose' }));
  const [stocks, setStocks] = useState<Record<string, Instrument>>(() => (start ? sureStocks(start.opened) : {}));
  // One time for the whole load, so the plan shown is the plan saved.
  const [startedAt, setStartedAt] = useState(() => (start ? Date.now() : 0));
  const cancel = start?.onCancel ?? (() => setStage({ name: 'choose' }));

  function show(opened: OpenedFiles): void {
    setStocks(sureStocks(opened));
    setStartedAt(Date.now());
    setStage(firstStage(opened));
  }

  // Undo puts back the very same lists, and then “Loaded and saved” is no longer true.
  const isUndone = stage.name === 'loaded' && (['trades', 'movements', 'cashEntries', 'cashFileOn'] as const).every((list) => stage.before[list] === portfolio[list]);
  if (isUndone && start) return <Message tone="good">That load was undone.</Message>;
  if (stage.name === 'choose' || isUndone) return <ChooseFiles onOpened={show} />;
  if (stage.name === 'loaded') return <LoadedMessage loaded={stage.loaded} onDone={onLoaded} />;

  const { opened } = stage;
  if (stage.name === 'tickers') {
    return (
      <CheckTickers
        names={opened.stocks.filter((stock) => !stock.isKnown)} stocks={stocks} onChange={setStocks}
        onDone={() => setStage({ name: 'check', opened })} onCancel={cancel}
      />
    );
  }

  const planFor = (data: Portfolio, choices: OtherChoices) => {
    const plan = planImport(data, opened.contents, { ...choices, stocks }, startedAt);
    if (!choices.withWatched) return plan;
    const watched = opened.contents.watched.flatMap((symbol) => instrumentFromYahoo(symbol, data) ?? []);
    return { ...plan, portfolio: watched.reduce(addToWatchlist, plan.portfolio) };
  };

  async function save(choices: OtherChoices): Promise<void> {
    const { addedTrades, addedMovements, replacedTrades, replacedMovements } = planFor(portfolio, choices);
    // Worked out again from the data as it is at that moment, so a change made meanwhile isn't lost.
    if (await store.edit((data) => planFor(data, choices).portfolio)) return;
    start?.onSaved();
    setStage({
      name: 'loaded', before: portfolio,
      loaded: { trades: addedTrades.length, movements: addedMovements.length, replaced: replacedTrades.length + replacedMovements.length },
    });
  }

  return (
    <CheckImport
      contents={opened.contents} saved={portfolio} planFor={(choices) => planFor(portfolio, choices)} onSave={save}
      onTickers={() => setStage({ name: 'tickers', opened: { ...opened, stocks: opened.stocks.map((stock) => ({ ...stock, isKnown: false })) } })}
      onCancel={cancel}
    />
  );
}

/** An unsure one stays out until the user taps it. */
function sureStocks({ stocks }: OpenedFiles): Record<string, Instrument> {
  return Object.fromEntries(stocks.flatMap(({ name, suggestion, isUnsure }) => (suggestion && !isUnsure ? [[name, suggestion]] : [])));
}

function firstStage(opened: OpenedFiles): Stage {
  return { name: opened.stocks.every((stock) => stock.isKnown) ? 'check' : 'tickers', opened };
}
