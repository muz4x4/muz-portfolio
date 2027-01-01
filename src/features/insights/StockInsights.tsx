import type { ReactNode } from 'react';
import { insightsAbout, type Insights, type Instrument } from '../../domain';
import { Actions, Amounts, Button, formatMove, formatPercent, formatWeekdayTime, Message, Move, moveColour, Note, ScreenHeader, Stack } from '../../ui';
import { describeAge } from '../drive/syncText';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import styles from './insights.module.css';
import { StoryLink, StoryList } from './insightsParts';
import { isBehind } from './insightsText';
import { useDemoInsights } from './useDemoInsights';

interface Props {
  instrument: Instrument;
}

/** Beside a stock's price, only when the newest summary has something to say about it. */
export function StockInsightsButton({ instrument }: Props) {
  return (
    <Newest>{(insights) => insights && insightsAbout(insights, instrument) && (
      <button type="button" className={styles.about} aria-label={`Insights on ${nameOf(instrument)}`} onClick={() => go({ screen: 'stock-insights', id: instrument.id })}>Insights</button>
    )}</Newest>
  );
}

/** Only what the newest summary says about one stock, already open. */
export function StockInsightsScreen({ instrument }: Props) {
  return <Newest>{(insights) => <About instrument={instrument} insights={insights} />}</Newest>;
}

/** Null until the user has set Insights up and one has come, the same as the button on Home. */
function Newest({ children }: { children: (insights: Insights | null) => ReactNode }) {
  return useWorkspace().mode === 'demo' ? <NewestInDemo>{children}</NewestInDemo> : <NewestInDrive>{children}</NewestInDrive>;
}

function NewestInDemo({ children }: { children: (insights: Insights) => ReactNode }) {
  return children(useDemoInsights());
}

function NewestInDrive({ children }: { children: (insights: Insights | null) => ReactNode }) {
  const { insights, drive } = useApp();
  const { showsInsights } = useStore(useWorkspace().choices);
  const { latest } = useStore(insights.state);
  const { stage } = useStore(drive.state);
  return children(showsInsights && stage === 'on' ? latest : null);
}

function About({ instrument, insights }: Props & { insights: Insights | null }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const now = useNow(60_000);
  const about = insights && insightsAbout(insights, instrument);
  const header = <ScreenHeader title={`${nameOf(instrument)} Insights`} subtitle={insights && formatWeekdayTime(insights.writtenAt)} onBack={goBack} />;
  if (!about) return <>{header}<Note>The newest Insights has nothing more on {nameOf(instrument)}.</Note><AllInsights /></>;

  const { figures, mover, news, comingUp, sections } = about;
  const change = figures && 'change' in figures ? figures.change : null;
  const parts = [{ title: 'The market', stories: news }, { title: 'Coming up (your time)', stories: comingUp }, ...sections].filter(({ stories }) => stories.length > 0);
  return (
    <>
      {header}
      {isBehind(insights.writtenAt, now) && <Stack><Message tone="warning">This was written {describeAge(insights.writtenAt, now)}.</Message></Stack>}
      <article className={styles.page}>
        {figures && (
          <section>
            <p className={styles.quiet}>{insights.market === 'open' ? 'So far that day' : 'At the close'}</p>
            <p className={styles.headline}><Move direction={moveColour(figures.percent)}>{formatPercent(figures.percent)}{change !== null && ` (${formatMove(change, { isHidden })})`}</Move></p>
            {mover && <>
              <p><strong><Amounts>{mover.reason}</Amounts></strong></p>
              <p><Amounts>{mover.more}</Amounts></p>
              {mover.profit && <p>On what you still hold: <Move direction={moveColour(mover.profit.amount)}>{formatMove(mover.profit.amount, { isHidden })} ({formatPercent(mover.profit.percent)})</Move></p>}
              <StoryLink link={mover.link} />
            </>}
          </section>
        )}
        {parts.map(({ title, stories }) => <section key={title}><h2>{title}</h2><StoryList stories={stories} isOpen /></section>)}
        <footer className={styles.quiet}><p>Written by Claude, so it can be wrong. Not financial advice.</p></footer>
      </article>
      <AllInsights />
    </>
  );
}

const AllInsights = () => <Actions><Button look="raised" onClick={() => go({ screen: 'insights' })}>All Insights</Button></Actions>;

const nameOf = ({ kind, symbol, name }: Instrument) => (kind === 'stock' ? symbol : name);
