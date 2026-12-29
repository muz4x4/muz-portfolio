import { describe, expect, it } from 'vitest';
import { installReason, installSteps } from './installSteps';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1';

describe('installSteps', () => {
  it.each([
    ['an iPhone', IPHONE, 5, 'Add to Home Screen'],
    ['an iPad, which says it is a Mac', MAC, 5, 'Add to Home Screen'],
    ['Safari on a Mac', MAC, 0, 'Add to Dock'],
    ['Android', 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36', 5, 'Add to Home screen'],
    ['a Samsung browser', 'Mozilla/5.0 (Linux; Android 14) SamsungBrowser/25.0 Chrome/121.0', 5, 'Add page to'],
    ['Chrome on Windows', 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36', 0, 'press Ctrl D'],
    ['Firefox on Windows', 'Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko Firefox/130.0', 0, 'press Ctrl D'],
  ])('fits %s', (_, ua, touchPoints, words) => {
    expect(installSteps(ua, touchPoints, false).join(' ')).toContain(words);
  });

  it.each([
    ['an iPhone', IPHONE, 5, true],
    ['an iPad, which says it is a Mac', MAC, 5, true],
    ['Safari on a Mac', MAC, 0, true],
    ['Android, where the icon shares the browser’s data', 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36', 5, false],
    ['Chrome on Windows', 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36', 0, false],
  ])('says data is kept apart only where it is: %s', (_, ua, touchPoints, isApart) => {
    expect(installReason(ua, touchPoints).why.includes('apart from the browser')).toBe(isApart);
  });

  it('has nothing to ask for once opened from its own icon', () => {
    expect(installSteps(IPHONE, 5, true)).toEqual([]);
  });
});
