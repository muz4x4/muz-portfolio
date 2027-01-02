import { useEffect, useState, type ReactNode } from 'react';
import { CLAUDE_TASKS, type InsightMover, type Insights, type InsightSection, type InsightStory } from '../../domain';
import { isAwaited } from '../../services';
import { Actions, Amounts, Button, formatMove, formatPercent, formatWeekdayTime, Icon, LinkButton, Message, Move, moveColour, Note, ScreenHeader, Stack } from '../../ui';
import { DriveProblem, NotConnected } from '../drive/SignInButton';
import { describeAge } from '../drive/syncText';
import { useApp, useNow, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import styles from './insights.module.css';
import { lastColumn, More, Moved, StoryLink, StoryList, WATCHING } from './insightsParts';
import { isBehind, isOld, quietSince } from './insightsText';
import { InsightsTabs } from './InsightsTabs';
import { useDemoInsights } from './useDemoInsights';

/** The newest market summary. Short, with more under each line for anyone who wants it. */
export function InsightsScreen() {
  const { mode } = useWorkspace();
  return mode === 'demo' ? <DemoInsights /> : <RealInsights />;
}

function DemoInsights() {
  const insights = useDemoInsights();
  return <><Header insights={insights} /><InsightsTabs shown="insights" /><Page insights={insights} quiet={null} /><Actions><GuideButton /></Actions></>;
}

function RealInsights() {
  const { insights: feed, drive } = useApp();
  const { latest, askedAt } = useStore(feed.state);
  const { stage } = useStore(drive.state);
  const [isLooking, setIsLooking] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const now = useNow(60_000);
  const isOn = stage === 'on';
  /** Then the way to get a new one comes first. */
  const wantsNew = askedAt === null && !isLooking && (!latest || isOld(latest.writtenAt, now));

  useEffect(() => {
    if (!isOn) return;
    let isCurrent = true;
    feed.check()
      .catch((error: unknown) => isCurrent && setProblem(error instanceof Error ? error.message : 'That didn’t work. Try again.'))
      .finally(() => isCurrent && setIsLooking(false));
    return () => {
      isCurrent = false;
    };
  }, [feed, isOn]);
  useEffect(() => {
    if (latest) feed.markRead();
  }, [feed, latest]);

  if (!isOn) return <><Header insights={null} /><NotConnected /></>;
  return (
    <>
      <Header insights={latest} />
      <InsightsTabs shown="insights" />
      <div role="status">{isLooking && <Note>Looking for a newer one…</Note>}</div>
      <DriveProblem problem={problem} />
      {askedAt !== null && <Waiting />}
      {latest && askedAt === null && !isLooking && isBehind(latest.writtenAt, now) && (
        <Stack><Message tone="warning">This one was written {describeAge(latest.writtenAt, now)}. Nothing newer has come since the US market last closed. Check the scheduled task in Claude. One made before version 0.44.0 skips US holidays.</Message></Stack>
      )}
      {wantsNew && <Actions>{latest && !isBehind(latest.writtenAt, now) && <p className={styles.age}>This one was written {describeAge(latest.writtenAt, now)}.</p>}<AskButton look="primary">New Insights now</AskButton></Actions>}
      {latest && <Page key={latest.writtenAt} insights={latest} quiet={quietSince(latest.writtenAt)} />}
      {!latest && !isLooking && <Note>Nothing has been written yet. The first one shows here after Claude’s next run.</Note>}
      <Actions>{askedAt === null && !isLooking && !wantsNew && <AskButton>New Insights now</AskButton>}<GuideButton /><Button look="link" onClick={() => go({ screen: 'insights-setup' })}>Insights settings</Button></Actions>
    </>
  );
}

/** Opens the user's scheduled task in Claude, where they tap Run now. The app can't start it, so it starts looking for what it writes. */
function AskButton({ look = 'raised', children }: { look?: 'primary' | 'raised'; children: ReactNode }) {
  const { insights } = useApp();
  const { insightsTask } = useStore(useWorkspace().choices);
  return <LinkButton look={look} href={insightsTask || CLAUDE_TASKS} onClick={insights.expect}>{children}</LinkButton>;
}

function Waiting() {
  const { insights } = useApp();
  const { insightsTask } = useStore(useWorkspace().choices);
  const isStillComing = isAwaited(useStore(insights.state), useNow(15_000));
  const where = insightsTask === '' ? 'tap your Insights task, then Run now' : 'tap Run now';
  return (
    <>
      <Stack>
        <div role="status">
          {isStillComing
            ? <Message tone="warning"><strong>Waiting for a new one.</strong> In Claude, {where}, then come back here. It takes a few minutes. You can leave this page: Insights on Home turns green when it’s here.</Message>
            : <Message tone="warning"><strong>No new one came.</strong> In Claude, check that the task ran and what it said. The last one is still here.</Message>}
        </div>
      </Stack>
      <Actions><AskButton>{isStillComing ? 'Open Claude again' : 'Try again'}</AskButton><Button look="link" onClick={insights.stopExpecting}>Stop waiting</Button></Actions>
    </>
  );
}

function Header({ insights }: { insights: Insights | null }) {
  return <ScreenHeader title="Insights" subtitle={insights && formatWeekdayTime(insights.writtenAt)} onBack={goBack} />;
}

/** `quiet` is the day US shares last traded, when an earlier one has told of it. The demo shows a day of trading, whatever the day. */
function Page({ insights, quiet }: { insights: Insights; quiet: string | null }) {
  const { market, shares, summary, markets, movers, watching, news, comingUp, sections, holdingsAt } = insights;
  const isHidden = useStore(useApp().areAmountsHidden);
  // Moves that were in the one before.
  const others = quiet ? [] : insights.others;
  const moved = [...movers, ...others].map(({ change }) => (change === null ? WATCHING : formatMove(change, { isHidden })));
  return (
    <article className={styles.page}>
      <section>
        <p className={styles.quiet}>{quiet ? `US shares haven’t traded since ${quiet}.` : market === 'open' ? 'Your shares so far. The US market is open.' : 'Your shares at the close. The US market is closed.'}</p>
        {!quiet && <p className={styles.headline}><Move direction={moveColour(shares.change)}>{formatMove(shares.change, { isHidden })} ({formatPercent(shares.percent)})</Move></p>}
        <p><Amounts>{summary}</Amounts></p>
        {markets.length > 0 && <p className={styles.quiet}><Amounts>{markets.map(({ name, text }) => `${name} ${text}`).join(' · ')}</Amounts></p>}
      </section>
      {movers.length + others.length > 0 && (
        <section style={lastColumn(moved)}>
          <h2>Biggest moves</h2>
          {movers.map((mover) => <Mover key={mover.symbol} mover={mover} isHidden={isHidden} />)}
          {others.length > 0 && (
            <More title={movers.every(({ change }) => change === null) ? 'Your stocks' : others.length === 1 ? 'Your other stock' : `Your other ${others.length} stocks`}>
              <ul className={styles.others}>{others.map((move) => <li key={move.symbol}><span>{move.symbol}</span><Moved move={move} isHidden={isHidden} /></li>)}</ul>
            </More>
          )}
        </section>
      )}
      {watching.length > 0 && (
        <section style={lastColumn(watching.map(({ percent }) => formatPercent(percent)))}>
          <h2>Watching</h2>
          <More title={watching.length === 1 ? 'The one you follow' : `The ${watching.length} you follow`}>
            <ul className={styles.others}>{watching.map(({ symbol, percent, price }) => (
              <li key={symbol}><span>{symbol}</span><span className={styles.pair}><span><Amounts>{price}</Amounts></span><Move direction={moveColour(percent)}>{formatPercent(percent)}</Move></span></li>
            ))}</ul>
          </More>
        </section>
      )}
      <Stories title={quiet ? 'Latest events' : 'The market'} stories={news} />
      <Stories title="Coming up (your time)" stories={comingUp} />
      {sections.map(({ title, stories }) => <Extra key={title} title={title} stories={stories} />)}
      <footer className={styles.quiet}>
        <p>Holdings as of {formatWeekdayTime(holdingsAt)}.</p>
        <p>Written by Claude, so it can be wrong. Not financial advice.</p>
      </footer>
    </article>
  );
}

function Mover({ mover, isHidden }: { mover: InsightMover; isHidden: boolean }) {
  const { symbol, reason, more, profit, link } = mover;
  return (
    <More title={symbol} detail={reason} end={<Moved move={mover} isHidden={isHidden} />}>
      <p><Amounts>{more}</Amounts></p>
      {profit && (
        <p>On what you still hold: <Move direction={moveColour(profit.amount)}>{formatMove(profit.amount, { isHidden })} ({formatPercent(profit.percent)})</Move></p>
      )}
      <StoryLink link={link} />
    </More>
  );
}

function Stories({ title, stories }: { title: string; stories: readonly InsightStory[] }) {
  if (stories.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <StoryList stories={stories} />
    </section>
  );
}

/** These can be long, so the whole part opens and closes. */
function Extra({ title, stories }: InsightSection) {
  if (stories.length === 0) return null;
  return (
    <section>
      <details className={styles.extra}>
        <summary><Icon name="next" size={16} weight={2.6} /><h2>{title}</h2><span className={styles.quiet}>{stories.length}</span></summary>
        <StoryList stories={stories} />
      </details>
    </section>
  );
}

const GuideButton = () => <Button look="raised" onClick={() => go({ screen: 'insights-guide' })}>Guide my Insights</Button>;
