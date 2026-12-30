/**
 * Says whether Trends are due, and if so, prints what to do. Nothing is looked up or saved.
 *
 *   node scripts/trend-steps.ts Australia/Brisbane trends-month:2027-01-01T21:20:00.000Z trends-week:2027-01-08T21:20:00.000Z
 *
 * After the time zone come the keys in the Insights sheet that start with "trends-", if any.
 */
import { trendsDue } from './trendFigures.ts';
import { trendSteps } from './trendSteps.ts';

const [zone, ...keys] = process.argv.slice(2);
if (!zone) {
  console.error('Give a time zone, such as Australia/Brisbane.');
  process.exit(2);
}
const due = trendsDue(keys, zone, Date.now());
const months = keys.filter((key) => key.startsWith('trends-month:')).sort();
console.log(due ? trendSteps(due, months.at(-1) ?? null) : 'Trends aren’t due.');
