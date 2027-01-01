import { useState } from 'react';
import { addDays, exchangeDate, isWeekend, type TrendChanges, type TrendsView } from '../../domain';
import { usePortfolio, useSummary } from '../hooks';

const REASONS = ['Likely a run of made-up profit reports', 'Likely a made-up new product', 'No clear reason found'];
/** Made up, and different for each so the page looks real. */
const changesFor = (index: number): TrendChanges => {
  const step = index % 5;
  return { month: 3.1 - step * 2.4, quarter: 12.4 - step * 6.3, half: 18.2 - step * 7.1, year: step === 3 ? null : 31.5 - step * 9.2 };
};

function weekdayAfter(time: number, days: number): string {
  let date = addDays(exchangeDate(time), days);
  while (isWeekend(date)) date = addDays(date, 1);
  return date;
}

/** Made-up trends on what the demo holds. */
export function useDemoTrends(): TrendsView {
  const { holdings } = useSummary('1D');
  const { instruments } = usePortfolio();
  const [trends] = useState((): TrendsView => {
    const writtenAt = Date.now();
    const symbols = holdings.map(({ instrument }) => instrument).filter(({ id }) => instruments[id]).map(({ symbol }) => symbol);
    const shares = symbols.map((symbol, index) => ({ symbol, changes: changesFor(index), note: { reason: REASONS[index % REASONS.length] ?? '', more: 'This is where you’d read more, with a link to the story.', link: null } }));
    const newest: TrendsView['newest'] = {
      kind: 'month', writtenAt, shares,
      summary: 'Made-up tech companies led for six months, and most of what you hold went with them. If they turn, so will most of your shares.',
      markets: [{ name: 'Demo 500', changes: changesFor(1) }, { name: 'Demo Tech', changes: changesFor(0) }],
      topics: [
        { title: 'US and world economy', direction: 'mixed', more: 'Made-up growth has slowed while prices keep rising.', wrongIf: 'Two made-up months of rising sales.', link: null },
        { title: 'Tech and AI', direction: 'up', more: 'Made-up spending on computers is still growing.', wrongIf: 'A big made-up buyer cuts its spending.', link: null },
        { title: 'Crypto', direction: 'down', more: 'Made-up money has been leaving it for three months.', wrongIf: 'It climbs back over its made-up yearly average.', link: null },
      ],
      dates: [
        { date: weekdayAfter(writtenAt, 5), time: '14:00', kind: 'economy', title: 'Made-up interest rate decision', more: 'It says why the date matters to you.', link: null },
        { date: weekdayAfter(writtenAt, 20), time: null, kind: 'shares', title: `${symbols[0] ?? 'DEMO1'} reports its profit, after the close`, more: 'It says why the date matters to you.', link: null },
        { date: weekdayAfter(writtenAt, 27), time: '08:30', kind: 'economy', title: 'Made-up inflation figures', more: 'It says why the date matters to you.', link: null },
      ],
      isCalendarChecked: true,
      signs: [
        { title: 'Global money supply (M2)', reading: 'helping', more: 'A made-up figure rose 5% in a year.', against: 'There is no official figure, and a falling US dollar raises it by itself.', link: null },
        { title: 'US presidential cycle', reading: 'neutral', more: 'Made-up year three.', against: 'It rests on about 24 cycles, which is few.', link: null },
      ],
      ideas: [{
        title: 'Made-up water works', evidence: 'Made-up cities have doubled their orders.', against: 'Budgets could be cut.', priced: 'Some of it: the shares are up already.', watchFor: 'Whether orders keep growing.', yardstick: 'DEMO9', link: null,
      }],
      checks: [{ title: 'Made-up shipping would recover', since: '2026-06-06', yardstick: 'DEMO8', result: 'wrong', more: 'It fell further behind the market.' }],
    };
    return { newest, month: newest, ahead: { dates: newest.dates, writtenAt }, calendarCheckedAt: writtenAt, shares: shares.map((share) => ({ ...share, note: { ...share.note, writtenAt } })) };
  });
  return trends;
}
