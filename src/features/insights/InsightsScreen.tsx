import { useEffect, useState, type ReactNode } from 'react';
import type { InsightLink, InsightMove, InsightMover, Insights, InsightStory } from '../../domain';
import { Actions, Amounts, Button, formatMove, formatPercent, formatWeekdayTime, Icon, Message, Move, moveColour, Note, ScreenHeader, Stack } from '../../ui';
import { DriveProblem, NotConnected } from '../drive/SignInButton';
import { describeAge } from '../drive/syncText';
import { useApp, useNow, useStore, useSummary, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { demoInsights } from './demoInsights';
import { isBehind, siteOf } from './insightsText';
import styles from './insights.module.css';

/** The newest market summary. Short, with more under each line for anyone who wants it. */
export function InsightsScreen() {
  const { mode } = useWorkspace();
  return mode === 'demo' ? <DemoInsights /> : <RealInsights />;
}

function DemoInsights() {
  const summary = useSummary('1D');
  // Kept as it was when opened, as a real one would be, while the demo's prices move on.
  const [insights] = useState(() => demoInsights(summary, Date.now()));
  return <><Header insights={insights} /><Page insights={insights} /><Actions><GuideButton /></Actions></>;
}

function RealInsights() {
  const { insights: feed, drive } = useApp();
  const { latest } = useStore(feed.state);
  const { stage } = useStore(drive.state);
  const [isLooking, setIsLooking] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const now = useNow(60_000);
  const isOn = stage === 'on';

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
      {latest && !isLooking && isBehind(latest.writtenAt, now) && (
        <Stack><Message tone="warning">This one was written {describeAge(latest.writtenAt, now)}. Nothing newer has come since the US market last closed. It may have been a public holiday there. If not, check the scheduled task in Claude.</Message></Stack>
      )}
      {latest && <Page key={latest.writtenAt} insights={latest} />}
      {!latest && !isLooking && <Note>Nothing has been written yet. The first one shows here after Claude’s next run.</Note>}
      <Actions><GuideButton /><Button look="link" onClick={() => go({ screen: 'insights-setup' })}>Insights settings</Button></Actions>
    </>
  );
}

function Header({ insights }: { insights: Insights | null }) {
  return <ScreenHeader title="Insights" subtitle={insights && formatWeekdayTime(insights.writtenAt)} onBack={goBack} />;
}

function Page({ insights }: { insights: Insights }) {
  const { market, shares, summary, markets, movers, others, news, comingUp, holdingsAt } = insights;
  const isHidden = useStore(useApp().areAmountsHidden);
  return (
    <article className={styles.page}>
      <section>
        <p className={styles.quiet}>{market === 'open' ? 'Your shares so far. The US market is open.' : 'Your shares at the close. The US market is closed.'}</p>
        <p className={styles.headline}><Move direction={moveColour(shares.change)}>{formatMove(shares.change, { isHidden })} ({formatPercent(shares.percent)})</Move></p>
        <p><Amounts>{summary}</Amounts></p>
        {markets.length > 0 && <p className={styles.quiet}><Amounts>{markets.map(({ name, text }) => `${name} ${text}`).join(' · ')}</Amounts></p>}
      </section>
      {movers.length + others.length > 0 && (
        <section>
          <h2>What moved you</h2>
          {movers.map((mover) => <Mover key={mover.symbol} mover={mover} isHidden={isHidden} />)}
          {others.length > 0 && (
            <More title={movers.length === 0 ? 'Your stocks' : others.length === 1 ? 'Your other stock' : `Your other ${others.length} stocks`}>
              <ul className={styles.others}>{others.map((move) => <li key={move.symbol}><span>{move.symbol}</span><Moved move={move} isHidden={isHidden} /></li>)}</ul>
            </More>
          )}
        </section>
      )}
      <Stories title="The market" stories={news} />
      <Stories title="Coming up (Brisbane time)" stories={comingUp} />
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
        <p>Since you bought: <Move direction={moveColour(profit.amount)}>{formatMove(profit.amount, { isHidden })} ({formatPercent(profit.percent)})</Move></p>
      )}
      <StoryLink link={link} />
    </More>
  );
}

function Moved({ move: { percent, change }, isHidden }: { move: InsightMove; isHidden: boolean }) {
  return <Move direction={moveColour(change)}>{formatPercent(percent)} · {formatMove(change, { isHidden })}</Move>;
}

function Stories({ title, stories }: { title: string; stories: readonly InsightStory[] }) {
  if (stories.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      {stories.map(({ title: name, when, more, link }, index) => (
        <More key={index} title={when ? <><strong>{when}:</strong> {name}</> : name} isPlain>
          <p><Amounts>{more}</Amounts></p>
          <StoryLink link={link} />
        </More>
      ))}
    </section>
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
