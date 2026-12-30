import { useEffect, useState, type ReactNode } from 'react';
import type { TrendChanges, TrendCheck, TrendIdea, TrendSign, TrendsView, TrendTopic } from '../../domain';
import { Actions, Amounts, Button, formatDate, formatDateTime, formatPercent, formatWeekdayTime, Move, moveColour, Note, ScreenHeader } from '../../ui';
import { DriveProblem, NotConnected } from '../drive/SignInButton';
import { useApp, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import styles from './insights.module.css';
import { InsightsTabs } from './InsightsTabs';
import { lastColumn, More, StoryLink } from './insightsParts';
import { useDemoTrends } from './useDemoTrends';

/** What has been building over weeks and months. The last looks stay here, so it can be read at any time. */
export function TrendsScreen() {
  const { mode } = useWorkspace();
  return mode === 'demo' ? <DemoTrends /> : <RealTrends />;
}

function DemoTrends() {
  return <Page trends={useDemoTrends()} />;
}

function RealTrends() {
  const { insights: feed, drive } = useApp();
  const { trends } = useStore(feed.state);
  const isOn = useStore(drive.state).stage === 'on';
  const [isLooking, setIsLooking] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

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
    if (trends) feed.markRead();
  }, [feed, trends]);

  if (!isOn) return <><Header /><InsightsTabs shown="trends" /><NotConnected /></>;
  if (trends) return <Page trends={trends}><DriveProblem problem={problem} /></Page>;
  return (
    <>
      <Header />
      <InsightsTabs shown="trends" />
      <DriveProblem problem={problem} />
      <div role="status">{isLooking && <Note>Looking for one…</Note>}</div>
      {!isLooking && <Note>Nothing has been written yet. Claude writes this once a week, on its first run after the US market closes on Friday. If you set up Insights before version 0.29.0, your task in Claude needs the new words from Insights settings.</Note>}
      <Actions><Button look="link" onClick={() => go({ screen: 'insights-setup' })}>Insights settings</Button></Actions>
    </>
  );
}

const Header = ({ writtenAt }: { writtenAt?: number }) => <ScreenHeader title="Insights" subtitle={writtenAt === undefined ? null : formatWeekdayTime(writtenAt)} onBack={goBack} />;

function Page({ trends: { newest, month, shares }, children }: { trends: TrendsView; children?: ReactNode }) {
  const explained = shares.filter(({ note }) => note !== null);
  const others = shares.filter(({ note }) => note === null);
  return (
    <>
      <Header writtenAt={newest.writtenAt} />
      <InsightsTabs shown="trends" />
      {children}
      <article className={styles.page}>
        <section>
          <p className={styles.quiet}>{newest.kind === 'month' ? 'The past 6 to 12 months' : 'This week, and the past 1 to 3 months'}</p>
          <p><Amounts>{newest.summary}</Amounts></p>
        </section>
        <Topics title="The big picture" topics={newest.topics} />
        {shares.length > 0 && (
          <section style={lastColumn(shares.map(({ changes }) => formatPercent(changes.quarter)))}>
            <h2>Your shares, over 3 months</h2>
            <p className={styles.quiet}>How each price moved, in its own currency.</p>
            {explained.map(({ symbol, changes, note }) => note && (
              <More key={symbol} title={symbol} detail={note.reason} end={<Percent change={changes.quarter} />}>
                <Changes changes={changes} />
                <p><Amounts>{note.more}</Amounts></p>
                <StoryLink link={note.link} />
                <p className={styles.quiet}>Looked up {formatDateTime(note.writtenAt)}. It’s a likely reason, not a proven one.</p>
              </More>
            ))}
            {others.map(({ symbol, changes }) => <More key={symbol} title={symbol} end={<Percent change={changes.quarter} />}><Changes changes={changes} /></More>)}
          </section>
        )}
        {newest.markets.length > 0 && (
          <section>
            <h2>The markets</h2>
            {newest.markets.map(({ name, changes }) => <More key={name} title={name} end={<Percent change={changes.quarter} />}><Changes changes={changes} /></More>)}
          </section>
        )}
        {month && <Month trends={month} isNewest={month === newest} />}
        <footer className={styles.quiet}>
          <p>Written by Claude, so it can be wrong. A trend can end at any time. Not financial advice.</p>
        </footer>
      </article>
    </>
  );
}

/** The longer look stays under each week's, until the next one. */
function Month({ trends: { writtenAt, summary, topics, signs, ideas, checks }, isNewest }: { trends: TrendsView['newest']; isNewest: boolean }) {
  return (
    <>
      {!isNewest && (
        <section>
          <h2>The longer look</h2>
          <p className={styles.quiet}>The 6 to 12 months to {formatWeekdayTime(writtenAt)}</p>
          <p><Amounts>{summary}</Amounts></p>
          {topics.map((topic) => <Topic key={topic.title} topic={topic} />)}
        </section>
      )}
      {signs.length > 0 && <section><h2>Signs in the background</h2>{signs.map((sign) => <Sign key={sign.title} sign={sign} />)}</section>}
      {ideas.length > 0 && (
        <section>
          <h2>New trends to look into</h2>
          <p className={styles.quiet}>Ideas to read about, not shares to buy.</p>
          {ideas.map((idea) => <Idea key={idea.title} idea={idea} />)}
        </section>
      )}
      {checks.length > 0 && (
        <section>
          <h2>How earlier ones went</h2>
          <p className={styles.quiet}>Marked by price against the S&P 500, not by Claude.</p>
          {checks.map((check) => <Check key={`${check.title} ${check.since}`} check={check} />)}
        </section>
      )}
    </>
  );
}

const Topics = ({ title, topics }: { title: string; topics: readonly TrendTopic[] }) => topics.length > 0 && <section><h2>{title}</h2>{topics.map((topic) => <Topic key={topic.title} topic={topic} />)}</section>;

const DIRECTIONS = { up: ['up', 'Rising'], down: ['down', 'Falling'], mixed: ['flat', 'Mixed'] } as const;
const READINGS = { helping: ['up', 'Helping'], neutral: ['flat', 'Neutral'], hurting: ['down', 'Hurting'] } as const;
const RESULTS = { right: ['up', 'Right'], unclear: ['flat', 'Unclear'], wrong: ['down', 'Wrong'] } as const;

/** One word at the end of a line. */
const Mark = ({ of: [direction, word] }: { of: readonly ['up' | 'down' | 'flat', string] }) => <Move direction={direction}>{word}</Move>;

function Topic({ topic: { title, direction, more, wrongIf, link } }: { topic: TrendTopic }) {
  return (
    <More title={title} end={<Mark of={DIRECTIONS[direction]} />}>
      <p><Amounts>{more}</Amounts></p>
      <Point name="What would prove this wrong">{wrongIf}</Point>
      <StoryLink link={link} />
    </More>
  );
}

function Sign({ sign: { title, reading, more, against, link } }: { sign: TrendSign }) {
  return (
    <More title={title} end={<Mark of={READINGS[reading]} />}>
      <p><Amounts>{more}</Amounts></p>
      <Point name="The case against">{against}</Point>
      <StoryLink link={link} />
    </More>
  );
}

function Idea({ idea: { title, evidence, against, priced, watchFor, yardstick, link } }: { idea: TrendIdea }) {
  return (
    <More title={title} isPlain>
      <Point name="So far">{evidence}</Point>
      <Point name="The case against">{against}</Point>
      <Point name="Already in the price">{priced}</Point>
      <Point name="Watch for">{watchFor}</Point>
      <StoryLink link={link} />
      <p className={styles.quiet}>Later looks check it by the price of {yardstick}.</p>
    </More>
  );
}

const Check = ({ check: { title, since, result, more } }: { check: TrendCheck }) => (
  <More title={title} isPlain end={<Mark of={RESULTS[result]} />}>
    <p><Amounts>{more}</Amounts></p>
    <p className={styles.quiet}>From {formatDate(since)}.</p>
  </More>
);

const Point = ({ name, children }: { name: string; children: string }) => <p><strong>{name}:</strong> <Amounts>{children}</Amounts></p>;

const Percent = ({ change }: { change: number | null }) => <Move direction={moveColour(change)}>{formatPercent(change)}</Move>;

const PERIODS = [['month', '1 month'], ['quarter', '3 months'], ['half', '6 months'], ['year', '12 months']] as const;

const Changes = ({ changes }: { changes: TrendChanges }) => (
  <dl className={styles.changes}>{PERIODS.map(([period, name]) => <div key={period}><dt>{name}</dt><dd><Percent change={changes[period]} /></dd></div>)}</dl>
);
