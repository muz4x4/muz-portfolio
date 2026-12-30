import { gainPercent, type Insights, type InsightMove, type InsightWatched, type PortfolioSummary, type Timestamp } from '../../domain';

const LINES = 3;

/** A made-up summary from the demo's own figures, so it adds up with the rest of the demo. */
export function demoInsights({ holdings }: PortfolioSummary, watching: InsightWatched[], now: Timestamp): Insights {
  const known = holdings.flatMap(({ instrument, gain, value, position }) => {
    const percent = gain && gainPercent(gain);
    if (!gain || percent === null || value === null) return [];
    const profit = position.costHome > 0 ? { amount: value - position.costHome, percent: ((value - position.costHome) / position.costHome) * 100 } : null;
    return [{ symbol: instrument.symbol, name: instrument.name, percent, change: Math.round(gain.amount), base: gain.base, profit }];
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const change = known.reduce((total, move) => total + move.change, 0);
  const base = known.reduce((total, move) => total + move.base, 0);
  const [first] = known;
  const plain = ({ symbol, percent, change: amount }: InsightMove): InsightMove => ({ symbol, percent, change: amount });
  const watched = [...watching].sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent))[0];
  return {
    writtenAt: now, market: 'closed', holdingsAt: now,
    shares: { change, percent: base > 0 ? (change / base) * 100 : 0 },
    summary: first ? `${first.name} made the biggest difference to you. The rest moved less.` : 'Nothing to show yet.',
    markets: [{ name: 'Demo 500', text: '+0.4%' }, { name: 'Demo Tech', text: '+0.7%' }],
    movers: [...known.slice(0, LINES).map((move, index) => ({
      ...plain(move), profit: move.profit, link: null,
      reason: ['A made-up profit report', 'A made-up new product', 'No clear reason found'][index] ?? '',
      more: `This is where you’d read more about what moved ${move.name}, with a link to the story.`,
    })), ...(watched ? [{
      symbol: watched.symbol, percent: watched.percent, change: null, profit: null, link: null, reason: 'A made-up reason',
      more: 'You only follow this one, so it shows how far it moved, and no dollars.',
    }] : [])].sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent)),
    others: known.slice(LINES).map(plain),
    watching,
    news: [
      { title: 'Made-up tech companies led the market', when: null, link: null, more: 'A few sentences on the biggest story of the day go here, with a link to it.' },
      { title: 'Interest rates stayed the same', when: null, link: null, more: 'It says what happened and how it could affect what you hold.' },
    ],
    comingUp: [{ title: `${first?.name ?? 'A company'} reports its profit`, when: 'Thu 7 am', link: null, more: 'It says why the date matters to you.' }],
    // Few people have this part, so the demo doesn't promise it.
    emails: null,
  };
}
