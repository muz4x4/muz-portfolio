import type { IndicatorProblem } from '../../services';

/** Why an indicator has no level: in a few words where the level would be, and in full where its graph would be. */
export const PROBLEM_WORDS: Record<IndicatorProblem, { short: string; full: string }> = {
  'not-covered': { short: 'Not in your plan', full: 'Financial Modeling Prep refused this index, which means your plan doesn’t include it. Try another, such as the S&P 500.' },
  empty: { short: 'No level sent', full: 'Financial Modeling Prep answered, but sent no level for this index. It may not know the symbol.' },
  'too-many-requests': { short: 'Limit reached', full: 'Financial Modeling Prep says it has had too many requests on your key for now. The app tries again after a minute, then every 20 minutes. The free plan allows 250 a day.' },
  unreachable: { short: 'No connection', full: 'Financial Modeling Prep can’t be reached. The app tries again every minute.' },
  'key-refused': { short: 'Key refused', full: 'Financial Modeling Prep refused your key. Check it in Settings, Price keys.' },
};
