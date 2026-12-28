import { expect, it } from 'vitest';
import { readSignInAnswer, signInAddress } from './googleSignIn';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const answer = (fields: Record<string, string>) => readSignInAnswer(`#${new URLSearchParams(fields)}`);

it('asks only for files the app made, and never for a client secret', () => {
  const query = new URL(signInAddress({ clientId: 'demo', returnAddress: 'https://example.com/app/', state: 's', isSilent: true, email: null })).searchParams;
  expect(Object.fromEntries(query)).toEqual({ client_id: 'demo', redirect_uri: 'https://example.com/app/', response_type: 'token', scope: SCOPE, state: 's', prompt: 'none' });
});

it('reads a pass, and refuses one without the permission', () => {
  expect(answer({ state: 's', access_token: 't', scope: `openid ${SCOPE}`, expires_in: '3599' })).toEqual({ ok: true, state: 's', token: 't', lastsSeconds: 3_599 });
  expect(answer({ state: 's', access_token: 't', scope: 'openid' })).toMatchObject({ ok: false, reason: 'no-permission' });
});

it.each([['access_denied', 'cancelled'], ['interaction_required', 'needs-user'], ['server_error', 'refused']])('says why there is no pass: %s', (error, reason) => {
  expect(answer({ state: 's', error })).toMatchObject({ ok: false, reason });
});

it('leaves the app’s own addresses alone', () => {
  expect(readSignInAnswer('#/stock/stock%3ADEMO1')).toBeNull();
});
