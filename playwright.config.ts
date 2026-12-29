import { defineConfig, devices } from '@playwright/test';

/**
 * The built app in real browsers. WebKit is Safari's engine, which every browser on an iPhone
 * or iPad uses. A pass here is still no proof for a real device.
 */
const PHONE = devices['iPhone 13'];
/** Every size, both engines and other countries' settings, for a change that could lose data or money. See `scripts/pick-tests.ts`. */
const isFull = process.env['FULL_TESTS'] === 'yes';

export default defineConfig({
  testDir: 'e2e',
  testIgnore: isFull ? [] : 'full/**',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173/muz-portfolio/', locale: 'en-AU', timezoneId: 'Australia/Brisbane', trace: 'off' },
  projects: [
    { name: 'chromium-phone', use: { ...PHONE, browserName: 'chromium' } },
    { name: 'webkit-phone', use: PHONE },
    { name: 'webkit-tablet', use: { ...devices['iPad (gen 7) landscape'] } },
    ...(isFull ? [
      { name: 'webkit-phone-sideways', use: { ...devices['iPhone 13 landscape'] } },
      { name: 'webkit-tablet-upright', use: { ...devices['iPad (gen 7)'] } },
      { name: 'webkit-desktop', use: { ...devices['Desktop Safari'] } },
      { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
      { name: 'chromium-us', use: { ...PHONE, browserName: 'chromium' as const, locale: 'en-US', timezoneId: 'America/Los_Angeles' } },
    ] : []),
  ],
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/muz-portfolio/', reuseExistingServer: false },
});
