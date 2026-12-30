// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { createMemorySettings, type GoogleSession } from '../storage';
import { openGoogleSignIn } from './googleSignIn';

const LAPSED: GoogleSession = { token: '', expiresAt: 1, email: 'demo-account', mustAsk: false, renewedAt: 1 };
async function needsUser(session?: GoogleSession): Promise<boolean> {
  return (await openGoogleSignIn(createMemorySettings(session ? { googleSession: session } : {}))).signIn.needsUser();
}

it('needs the user only when the app can’t renew the sign-in by itself', async () => {
  expect(await needsUser()).toBe(false);
  expect(await needsUser({ ...LAPSED, token: 'pass', expiresAt: Date.now() + 3_600_000 })).toBe(false);
  expect(await needsUser(LAPSED)).toBe(false);
  expect(await needsUser({ ...LAPSED, mustAsk: true })).toBe(true);
  // It has only just tried.
  expect(await needsUser({ ...LAPSED, renewedAt: Date.now() })).toBe(true);
});
