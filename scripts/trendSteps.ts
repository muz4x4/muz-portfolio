import { specialDays } from '../src/domain/marketCalendar.ts';
import type { TrendsKind } from '../src/domain/trends.ts';

/**
 * What an assistant is told to do when Trends are due. It is printed only then, so on other days it costs
 * nothing, and a better version reaches everyone's task without new words to paste.
 */
export function trendSteps(kind: TrendsKind, lastMonth: string | null, now = Date.now()): string {
  const isMonth = kind === 'month';
  return `${isMonth ? 'The longer look is due: Trends over the past 6 to 12 months.' : 'Trends are due: what changed this week, and how it fits the past one to three months.'} Do these steps, and keep them as short and cheap as they allow.

A. ${isMonth && lastMonth ? `In the sheet "Insights", read only the row whose key is ${lastMonth}. From its contents you need "signs", "ideas" and "checks".` : 'Read nothing more from the sheet.'}
B. In the app's code, run this with a path outside that code, and what I hold, without units or costs:
   NODE_USE_ENV_PROXY=1 node scripts/get-trend-figures.ts /tmp/trends.json ${kind} DEMO1 coin:BTC${isMonth && lastMonth ? ` --ideas XLU:${lastMonth.slice(-24, -14)} --signs helping:${lastMonth.slice(-24, -14)}` : ''}
${isMonth && lastMonth ? `   After --ideas, give the "yardstick" and day of each idea in that row, with ${lastMonth.slice(-24, -14)} as the day, and of each of its "checks" that has a yardstick and is less than a year old, with its own "since". After --signs, give the reading most of its signs had: helping, neutral or hurting.
` : ''}   It prints how far everything has moved, and the shares to look up.
C. Find out why. Send searches together, and pages together. For each share to look up, do one web search on why it has risen or fallen over the past ${isMonth ? 'three to six months' : 'one to three months'}, with the month and year in the search, then open the one page most likely to say why. Ask it only for its date and the reason. One search and page can cover several that moved for the same reason, such as coins. ${isMonth
    ? 'For everything else, use at most 9 searches and open at most 8 pages. One search is for the newest global M2 figure, and each idea needs a page you have opened.'
    : 'For the topics, use at most 3 searches and open at most 3 pages, each from the past two weeks.'} For "dates", open https://www.nyse.com/trade/hours-calendars and ask it for every closure and early close in the next month. Then use at most 3 more searches and open at most 3 more pages, for the next Federal Reserve decision, the next US inflation (CPI) and jobs figures, and the next profit reports of what I hold. Choose news agencies, the companies’ own results and official figures before stock-tip blogs and coin news sites. Never open a browser or an app. Search shows only titles, and a title isn't proof, so link only to a page you opened that says it. For figures the app's code printed as the Federal Reserve's, you can link to https://fred.stlouisfed.org. If a page won't open, try one other at most. Use null for a link you don't have, except where step D asks for one. News finds a neat reason for every move, and it is often wrong. So say "likely", not "because", and write "No clear reason found" when that is the truth.
D. Save only the words as a JSON file, outside the app's code, in this layout:

${isMonth ? MONTH_LAYOUT : WEEK_LAYOUT}

   "topics" are the US and world economy, then tech and AI, then crypto. "direction" is up, down or mixed${isMonth ? ', over 6 to 12 months' : ''}. "wrongIf" is one thing that could be seen in the coming months and would prove it wrong, with a figure or a date. "notes" has one for each share to look up, and no others.
   "dates" are up to 12 dates in the next month, soonest first: Federal Reserve decisions, inflation and jobs figures ("economy"), and profit reports or other big days for what I hold ("shares"). Put only dates that a page you opened gives, and never work one out from last year's. "date" and "time" are New York's, just as the source gives them, because the app changes them to my time. Use null for "time" when only the day is known, and say in "title" if it's before the open or after the close. "hours" is for a US stock market closure or early close that the app doesn't expect. It expects these in the next month: ${usualDays(now)}. Add one only if the exchange's page, or its own announcement, gives a day that isn't in that list, and link to that page. Never add an expected one. "calendarChecked" is true only if you opened the exchange's page and it gave its dates. With no dates at all, give an empty list.${isMonth ? monthRules(lastMonth !== null) : ''}
   Copy figures from what was printed. A title or reason is at most 150 characters, and anything else at most ${isMonth ? '500' : '350'}. Write short, plain Australian English. Don't cheer me on: where most of what I hold depends on the same trend, say so. Never write my units, or what anything of mine is worth or has made. Never tell me to buy or sell.
   In the same command, run "node scripts/check-trends.ts" with the path of your words and then /tmp/trends.json. It prints a row as JSON, with version, key and contents. If it says something is wrong, fix that.
E. In the sheet "Insights", put the row under its three headings, each value exactly as printed, as plain text. If there are fewer than 6 rows whose key starts with "trends-", use the next empty row. If there are 6, write over the oldest of those 6. Change nothing else. Read it back and check that every value is the same as what was printed.`;
}

const WEEK_LAYOUT = `{
  "summary": "One to three sentences: what changed this week, and whether it fits the longer trend.",
  "topics": [{ "title": "US and world economy", "direction": "mixed", "more": "Two or three sentences.", "wrongIf": "One sentence.", "link": { "title": "Who published it", "url": "https://…" } }],
  "dates": [{ "date": "2099-01-28", "time": "14:00", "kind": "economy", "title": "US Federal Reserve decides on interest rates", "more": "One sentence on why it matters to what I hold.", "link": { "title": "Who published it", "url": "https://…" } }],
  "calendarChecked": true,
  "notes": [{ "symbol": "DEMO1", "reason": "The likely reason in a few words", "more": "One or two sentences.", "link": { "title": "Who published it", "url": "https://…" } }]
}`;

const MONTH_LAYOUT = `{
  "summary": "Two or three sentences: the main trends of the past 6 to 12 months, and what has changed since the last longer look, if there was one.",
  "topics": [{ "title": "US and world economy", "direction": "mixed", "more": "Two to four sentences.", "wrongIf": "One sentence.", "link": { "title": "Who published it", "url": "https://…" } }],
  "dates": [{ "date": "2099-01-28", "time": "14:00", "kind": "economy", "title": "US Federal Reserve decides on interest rates", "more": "One sentence on why it matters to what I hold.", "link": { "title": "Who published it", "url": "https://…" } }],
  "calendarChecked": true,
  "notes": [{ "symbol": "DEMO1", "reason": "The likely reason in a few words", "more": "One or two sentences.", "link": { "title": "Who published it", "url": "https://…" } }],
  "signs": [{ "title": "Global money supply (M2)", "reading": "neutral", "more": "One to three sentences, with the figure and its date.", "against": "Why some experts give it little weight.", "link": { "title": "Who published it", "url": "https://…" } }],
  "ideas": [{ "title": "A trend to look into", "evidence": "What has happened so far.", "against": "The case against it.", "priced": "How much is probably in the price already.", "watchFor": "What would show it is growing or fading.", "yardstick": "XLU", "link": { "title": "Who published it", "url": "https://…" } }],
  "checks": [{ "title": "What was said", "since": "2027-01-02", "yardstick": "XLU", "more": "One or two sentences on how it went." }]
}`;

/** Claude looks this far ahead (owner, 1 January 2027), and a few days more, so the next look comes before it runs out. */
const AHEAD = 38 * 86_400_000;

/** What the app already expects, so that only a difference needs writing down. */
function usualDays(now: number): string {
  const days = specialDays(now, 12).filter(({ date }) => Date.parse(date) < now + AHEAD).map(({ date, name, closes }) => `${date} ${closes === null ? 'closed' : 'closes at 13:00'} (${name})`);
  return days.length > 0 ? days.join(', ') : 'none';
}

/** Checked against their sources on 31 December 2026. The averages by year are worked out from the index's closes, 1928 to 2025. */
const monthRules = (hasLast: boolean) => `
   "signs" are these five, and "reading" is helping, neutral or hurting, for shares now:
   1. Global money supply (M2). Nobody publishes an official figure. Trackers add up countries they choose, in US dollars, so a falling dollar raises the total with no new money. Name the source, its date and what it counts, and say what the dollar did over the same time. Then give US M2, which is official. Raoul Pal and others hold that bitcoin follows global M2 by 10 to 12 weeks. That failed in 2025 and 2026, so never use it to date a move.
   2. The US Federal Reserve: its interest rate, its balance sheet and the 10-year bond yield.
   3. The US dollar. A stronger one tends to weigh on world liquidity, but raises what US shares are worth in Australian dollars.
   4. The US presidential cycle. The S&P 500 has moved +7.0%, +3.3%, +14.0% and +8.1% on average in years one to four of a term since 1928, before dividends, so pages that count them give more. 2025 was year one, so 2027 is year three. That is only about 24 cycles, year three fell hard in 1931 and 1939, its lead over year one has been small since 1990, and no cause is proven.
   5. Bitcoin's halving cycle. The last was on 20 April 2024, and the next is due about April 2028. Four halvings are too few to prove anything.
   In "against", give the sceptical economists' view fairly. A cycle that only says "usually" is "neutral" unless something else backs it.
   "ideas" are two or three trends that I may be missing and that I don't already hold much of. At least one is outside tech, AI and crypto. Each needs evidence that isn't only a rising price, such as orders, spending, laws or earnings. They are trends to look into, never shares to buy, so "yardstick" is the symbol of a US-listed fund or index that stands for the trend. Don't repeat ${hasLast ? 'an idea or a check from the row you read in step A' : 'what I mostly hold'}. If nothing is worth it, give fewer.
   ${hasLast ? '"checks" has one for each idea and for the signs that were printed as marked, with the same "yardstick" and "since", and null as the yardstick for the signs. Its title for the signs is "The signs, taken together". The marks are added for you. Say plainly what went wrong, and never explain a miss away.' : 'There is no earlier look, so "checks" is an empty list.'}`;
