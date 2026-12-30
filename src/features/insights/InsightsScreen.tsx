import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { CLAUDE_TASKS, type InsightLink, type InsightMover, type Insights, type InsightSection, type InsightStory } from '../../domain';
import { isAwaited } from '../../services';
import { Actions, Amounts, Button, formatMove, formatPercent, formatWeekdayTime, Icon, LinkButton, Message, Move, moveColour, Note, ScreenHeader, Stack } from '../../ui';
import { DriveProblem, NotConnected } from '../drive/SignInButton';
import { describeAge } from '../drive/syncText';
import { useApp, useNow, usePortfolio, useStore, useSummary, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { showPrice } from '../showPrice';
import { demoInsights } from './demoInsights';
import { isBehind, isOld, siteOf } from './insightsText';
import styles from './insights.module.css';

/** The newest market summary. Short, with more under each line for anyone who wants it. */
export function InsightsScreen() {
  const { mode } = useWorkspace();
  return mode === 'demo' ? <DemoInsights /> : <RealInsights />;
}

function DemoInsights() {
  const summary = useSummary('1D');
  const { instruments, watchlist } = usePortfolio();
  const { market } = useWorkspace();
  // Kept as it was when opened, as a real one would be, while the demo's prices move on.
  const [insights] = useState(() => demoInsights(summary, watchlist.flatMap((id) => {
    const [instrument, quote] = [instruments[id], market.view.quoteOf(id)];
    return instrument && quote?.previousClose ? [{ symbol: instrument.symbol, percent: (quote.price / quote.previousClose - 1) * 100, price: showPrice(instrument, quote.price) }] : [];
  }), Date.now()));
  return <><Header insights={insights} /><Page insights={insights} /><Actions><GuideButton /></Actions></>;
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
      <div role="status">{isLooking && <Note>Looking for a newer one…</Note>}</div>
      <DriveProblem problem={problem} />
      {askedAt !== null && <Waiting />}
      {latest && askedAt === null && !isLooking && isBehind(latest.writtenAt, now) && (
        <Stack><Message tone="warning">This one was written {describeAge(latest.writtenAt, now)}. Nothing newer has come since the US market last closed. It may have been a public holiday there. If not, check the scheduled task in Claude.</Message></Stack>
      )}
      {wantsNew && <Actions>{latest && !isBehind(latest.writtenAt, now) && <p className={styles.age}>This one was written {describeAge(latest.writtenAt, now)}.</p>}<AskButton look="primary">New Insights now</AskButton></Actions>}
      {latest && <Page key={latest.writtenAt} insights={latest} />}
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

function Page({ insights }: { insights: Insights }) {
  const { market, shares, summary, markets, movers, others, watching, news, comingUp, sections, holdingsAt } = insights;
  const isHidden = useStore(useApp().areAmountsHidden);
  const moved = [...movers, ...others].map(({ change }) => (change === null ? WATCHING : formatMove(change, { isHidden })));
  return (
    <article className={styles.page}>
      <section>
        <p className={styles.quiet}>{market === 'open' ? 'Your shares so far. The US market is open.' : 'Your shares at the close. The US market is closed.'}</p>
        <p className={styles.headline}><Move direction={moveColour(shares.change)}>{formatMove(shares.change, { isHidden })} ({formatPercent(shares.percent)})</Move></p>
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
      <Stories title="The market" stories={news} />
      <Stories title="Coming up (your time)" stories={comingUp} />
      {sections.map(({ title, stories }) => <Extra key={title} title={title} stories={stories} />)}
      <footer className={styles.quiet}>
        <p>Holdings as of {formatWeekdayTime(holdingsAt)}.</p>
        <p>Written by Claude, so it can be wrong. Not financial advice.</p>
      </footer>
    </article>
  );
}

const WATCHING = 'Watching';

/** Each row is laid out by itself, so all are told how long the longest figure is. Then the column before it lines up too. */
const lastColumn = (texts: readonly string[]) => ({ '--longest': Math.max(...texts.map((text) => text.length)) }) as CSSProperties;

function Mover({ mover, isHidden }: { mover: InsightMover; isHidden: boolean }) {
  const { symbol, reason, more, profit, link } = mover;
  return (
    <More title={symbol} detail={reason} end={<Moved move={mover} isHidden={isHidden} />}>
      <p><Amounts>{more}</Amounts></p>
      {profit && (
        <p>Since you bought: <Move direction={moveColour(profit.amount)}>{formatMove(profit.amount, { isHidden })} ({formatPercent(profit.percent)})</Move></p>
      )}
      <StoryLink link={link} />
    </More>
  );
}

function Moved({ move: { percent, change }, isHidden }: { move: Pick<InsightMover, 'percent' | 'change'>; isHidden: boolean }) {
  if (change === null) return <span className={styles.pair}><Move direction={moveColour(percent)}>{formatPercent(percent)}</Move><span className={styles.quiet}>{WATCHING}</span></span>;
  return <Move direction={moveColour(change)}><span className={styles.pair}><span>{formatPercent(percent)}</span><span>{formatMove(change, { isHidden })}</span></span></Move>;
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

function StoryList({ stories }: { stories: readonly InsightStory[] }) {
  return (
    <>
      {stories.map(({ title: name, when, more, link }, index) => (
        <More key={index} title={when ? <><strong>{when}:</strong> {name}</> : name} isPlain>
          <p><Amounts>{more}</Amounts></p>
          <StoryLink link={link} />
        </More>
      ))}
    </>
  );
}

const GuideButton = () => <Button look="raised" onClick={() => go({ screen: 'insights-guide' })}>Guide my Insights</Button>;

/** One line that opens for more. All of them start closed. */
function More({ title, detail, end, isPlain, children }: { title: ReactNode; detail?: string; end?: ReactNode; /** A sentence, not a name. */ isPlain?: boolean; children: ReactNode }) {
  return (
    <details className={styles.more}>
      <summary>
        <Icon name="next" size={16} weight={2.6} />
        <span className={styles.line}>
          <span className={styles.name} data-plain={isPlain}><span><Amounts>{title}</Amounts></span>{end}</span>
          {detail && <span className={styles.quiet}><Amounts>{detail}</Amounts></span>}
        </span>
      </summary>
      <div className={styles.rest}>{children}</div>
    </details>
  );
}

function StoryLink({ link }: { link: InsightLink | null }) {
  if (!link) return null;
  const site = siteOf(link.url);
  return <p><a href={link.url} target="_blank" rel="noopener noreferrer">{link.title}{site !== link.title && <small> ({site})</small>}</a></p>;
}
