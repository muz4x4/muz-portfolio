import { expect, it } from 'vitest';
import { lengthOf, named } from './riskText';

it('says how long, never more than there is', () => {
  expect([0, 1, 23, 24, 35, 131, null].map(lengthOf)).toEqual(['0 months', '1 month', '23 months', 'About 2 years', 'About 2 years', 'About 10 years', 'Over 50 years']);
});

it('names a list', () => {
  expect([named(['DEMO1']), named(['DEMO1', 'DEMO2', 'DEMO3'])]).toEqual(['DEMO1', 'DEMO1, DEMO2 and DEMO3']);
});
