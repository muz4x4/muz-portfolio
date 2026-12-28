/**
 * Signing in to Google by sending the whole page there and back. Pop-ups are unreliable
 * in Home Screen apps, and Google's own script would have to be loaded from Google.
 *
 * The app's OAuth client ID. It is public by design: Google accepts it only from this
 * app's address. A copy of the app at another address needs its own.
 * Without one, Google Drive isn't offered.
 */
export const GOOGLE_CLIENT_ID: string = '143859906877-jutrdhuapac5icq971h96i8s9rpmcoi8.apps.googleusercontent.com';

/** Reaches only the files this app made, and nothing else in the user's Drive. */
const PERMISSION = 'https://www.googleapis.com/auth/drive.file';
const SIGN_IN_PAGE = 'https://accounts.google.com/o/oauth2/v2/auth';

export interface SignInRequest {
  clientId: string;
  /** Must match an address listed in the Google project exactly. */
  returnAddress: string;
  /** Comes back unchanged, which proves the answer belongs to this request. */
  state: string;
  /** Renews without showing anything, and fails if Google needs to ask the user. */
  isSilent: boolean;
  email: string | null;
}

export function signInAddress({ clientId, returnAddress, state, isSilent, email }: SignInRequest): string {
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: returnAddress,
    response_type: 'token',
    scope: PERMISSION,
    state,
    prompt: isSilent ? 'none' : 'select_account',
  });
  if (email) query.set('login_hint', email);
  return `${SIGN_IN_PAGE}?${query}`;
}

export type SignInAnswer =
  | { ok: true; state: string; token: string; lastsSeconds: number }
  | { ok: false; state: string; reason: 'cancelled' | 'no-permission' | 'needs-user' | 'refused' };

/** Reads the part of the address after `#` when Google sends the user back. Null if this isn't an answer from Google. */
export function readSignInAnswer(hash: string): SignInAnswer | null {
  const answer = new URLSearchParams(hash.replace(/^#/, ''));
  const state = answer.get('state');
  const token = answer.get('access_token');
  const error = answer.get('error');
  if (!state || (!token && !error)) return null;
  if (token) {
    // The user can untick a permission on Google's page and still carry on.
    if (!(answer.get('scope') ?? '').split(' ').includes(PERMISSION)) return { ok: false, state, reason: 'no-permission' };
    return { ok: true, state, token, lastsSeconds: Number(answer.get('expires_in')) || 3_600 };
  }
  if (error === 'access_denied') return { ok: false, state, reason: 'cancelled' };
  const needsUser = ['interaction_required', 'login_required', 'consent_required', 'account_selection_required'].includes(error ?? '');
  return { ok: false, state, reason: needsUser ? 'needs-user' : 'refused' };
}
