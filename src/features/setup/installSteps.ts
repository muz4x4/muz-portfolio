type Place = 'apple-home-screen' | 'mac-dock' | 'android-home-screen' | 'bookmark';

function placeFor(ua: string, touchPoints: number): Place {
  const isMac = ua.includes('Mac');
  if (/iPhone|iPad/.test(ua) || (isMac && touchPoints > 1)) return 'apple-home-screen';
  if (ua.includes('Android')) return 'android-home-screen';
  return isMac && !/Chrome|Firefox/.test(ua) ? 'mac-dock' : 'bookmark';
}

const SEPARATE = 'Do this first. The browser and the icon keep separate data, so always open it the same way.';

/**
 * Why it's worth doing. Only Apple keeps an icon's data apart from the browser's: on Android they share it, so
 * clearing the browser's data clears the app's too.
 */
const REASONS: Record<Place, { why: string; intro: string }> = {
  'apple-home-screen': { why: 'Gives you the full screen, and keeps your data apart from the browser, where it can be cleared.', intro: SEPARATE },
  'mac-dock': { why: 'Gives the app its own window, and keeps your data apart from the browser, where it can be cleared.', intro: SEPARATE },
  'android-home-screen': { why: 'Gives you the full screen, and an icon of its own.', intro: 'Do this first, then always open the app from its icon.' },
  bookmark: { why: 'Makes the app easy to find again.', intro: 'Do this first. Your data stays in this browser, so always open the app here.' },
};

export const installReason = (ua: string, touchPoints: number) => REASONS[placeFor(ua, touchPoints)];

/** The reason for this device. */
export const installReasonHere = () => installReason(navigator.userAgent, navigator.maxTouchPoints);

/**
 * How to keep the app handy, for the device and browser it is open in. Empty once it is opened from its own
 * icon. An iPad says it is a Mac, but only an iPad has a touch screen.
 */
export function installSteps(ua: string, touchPoints: number, hasOwnIcon: boolean): string[] {
  const open = 'Open the app from its new icon, and carry on there';
  if (hasOwnIcon) return [];
  const place = placeFor(ua, touchPoints);
  if (place === 'apple-home-screen') {
    return [
      'Tap Share. It may be behind the three dots',
      'Tap Add to Home Screen. If it isn’t there, open this page in Safari first',
      open,
    ];
  }
  if (ua.includes('SamsungBrowser')) return ['Tap the ☰ menu', 'Tap Add page to, then Home screen', open];
  if (ua.includes('Android')) return ['Tap the ⋮ menu', 'Tap Add to Home screen', open];
  if (place === 'mac-dock') return ['Choose File, then Add to Dock', open];
  return [`Bookmark this page: press ${ua.includes('Mac') ? '⌘' : 'Ctrl'} D`];
}

/** The steps for this device. */
export const installStepsHere = (): string[] =>
  installSteps(
    navigator.userAgent,
    navigator.maxTouchPoints,
    window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && navigator.standalone === true),
  );
