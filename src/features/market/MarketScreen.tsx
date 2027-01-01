import { addDays, exchangeDate, keyDatesAhead, marketStatus, momentOf, nextClockChange, hoursWarning, specialDays, type KeyDate, type TrendsView } from '../../domain';
import { Actions, Amounts, Button, formatTime, formatWeekdayTime, Message, ScreenHeader } from '../../ui';
import { useNow, useStore, useWorkspace } from '../hooks';
import page from '../insights/insights.module.css';
import { More, StoryLink } from '../insights/insightsParts';
import { go, goBack } from '../router';
import styles from './market.module.css';
import { hoursInWords, marketInWords } from './marketWords';
import { useKeyDates } from './useKeyDates';

/** About a year of holidays and early closes. */
const SPECIAL_DAYS = 11;

/** When the US market trades, in the user's own time, and what is ahead. */
export function MarketScreen() {
  const now = useNow(60_000);
  const status = marketStatus(now);
  const { day } = status;
  const { title, detail, early } = marketInWords(status, now);
  const { ahead, calendarCheckedAt } = useKeyDates();
  const warning = hoursWarning(ahead?.dates ?? [], day);
  const change = nextClockChange(now);
  return (
    <>
      <ScreenHeader title="US market" subtitle="All in your own time" onBack={goBack} />
      <article className={page.page}>
        <section>
          <h2>{title}</h2>
          <p>{detail}.</p>
          {early && <p className={styles.warning}>{early}</p>}
          <dl className={styles.times}>
            <div><dt>Early trading</dt><dd>{hoursInWords({ opens: day.preOpens, closes: day.opens })}</dd></div>
            <div><dt>Main session</dt><dd>{hoursInWords(day)}</dd></div>
            <div><dt>After hours</dt><dd>{hoursInWords({ opens: day.closes, closes: day.afterEnds })}</dd></div>
          </dl>
          {change && <p className={page.quiet}>From {formatWeekdayTime(change.opens)}, the main session is {formatTime(change.opens)} to {formatTime(change.closes)}, because clocks change.</p>}
        </section>
        {warning && <Message tone="warning"><strong>{warning.title}.</strong> {warning.more} This is from Insights, not the exchange’s calendar, so check it: <StoryLink link={warning.link} /></Message>}
        <KeyDates ahead={ahead} now={now} />
        <section>
          <h2>Holidays and early closes</h2>
          <p className={page.quiet}>The days are New York’s. Where you live, that session may run into the next day.</p>
          <dl className={styles.times}>
            {specialDays(now, SPECIAL_DAYS).map(({ date, name, closes }) => (
              <div key={date}><dt>{name.charAt(0).toUpperCase() + name.slice(1)}</dt><dd>{dayOf(date, now)}{closes !== null && <><br />closes {formatTime(closes)} {weekdayAt(closes)}</>}</dd></div>
            ))}
          </dl>
          {calendarCheckedAt !== null && <p className={page.quiet}>Insights last checked the exchange’s own page on {formatWeekdayTime(calendarCheckedAt)}.</p>}
        </section>
        <footer className={page.quiet}>
          <p>The app works out hours and holidays by the New York Stock Exchange’s rules. Insights, once set up, also reads the exchange’s own page each week, about a month ahead. A sudden closure may still not show. Coins trade all the time, and some brokers trade US shares outside these hours.</p>
        </footer>
      </article>
    </>
  );
}

/** With the year only when it isn't this one. */
const dayOf = (date: string, now: number) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC', ...(date.startsWith(exchangeDate(now).slice(0, 4)) ? {} : { year: 'numeric' }) });
const weekdayAt = (time: number) => new Date(time).toLocaleDateString(undefined, { weekday: 'short' });

function KeyDates({ ahead, now }: { ahead: TrendsView['ahead']; now: number }) {
  const { showsInsights } = useStore(useWorkspace().choices);
  const dates = keyDatesAhead(ahead?.dates ?? [], now);
  const week = addDays(exchangeDate(now), 7);
  const [soon, later] = [dates.filter(({ date }) => date <= week), dates.filter(({ date }) => date > week)];
  return (
    <section>
      <h2>Key dates</h2>
      {dates.length === 0 && (showsInsights
        ? <p>None yet. Insights adds them on its first run after the US market closes on Friday.</p>
        : <><p>Interest rate decisions, inflation figures and your companies’ profit reports show here once you set up Insights.</p><Actions><Button look="plain" onClick={() => go({ screen: 'insights-setup' })}>Set up Insights</Button></Actions></>)}
      <Dates title="Next 7 days" dates={soon} now={now} />
      <Dates title="Later" dates={later} now={now} />
      {ahead && dates.length > 0 && <p className={page.quiet}>Found by Claude on {formatWeekdayTime(ahead.writtenAt)}, so check any that matter to you. There may be others, and dates can move.</p>}
    </section>
  );
}

function Dates({ title, dates, now }: { title: string; dates: readonly KeyDate[]; now: number }) {
  if (dates.length === 0) return null;
  return (
    <>
      <h3 className={page.quiet}>{title}</h3>
      {dates.map((each) => {
        const time = momentOf(each);
        return (
          <More key={`${each.date} ${each.title}`} title={each.title} isPlain detail={time === null ? `${dayOf(each.date, now)}, New York’s day` : formatWeekdayTime(time)}>
            <p><Amounts>{each.more}</Amounts></p>
            <StoryLink link={each.link} />
          </More>
        );
      })}
    </>
  );
}
