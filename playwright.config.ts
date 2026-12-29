import { defineConfig, devices } from '@playwright/test';

/**
 * The built app in real browsers. WebKit is Safari's engine, which every browser on an iPhone
 * or iPad uses. A pass here is still no proof for a real device.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173/muz-portfolio/', locale: 'en-AU', timezoneId: 'Australia/Brisbane', trace: 'off' },
  projects: [
    { name: 'chromium-phone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'webkit-phone', use: { ...devices['iPhone 13'] } },
    { name: 'webkit-tablet', use: { ...devices['iPad (gen 7) landscape'] } },
  ],
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/muz-portfolio/', reuseExistingServer: false },
});
