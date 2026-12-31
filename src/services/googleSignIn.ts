import { GOOGLE_CLIENT_ID, readSignInAnswer, signInAddress, type SignInAnswer } from '../backup';
import type { GoogleSession, SettingsStore } from '../storage';

/** A pass this close to its end counts as finished, so it can't run out half-way through a save. */
const MARGIN = 60_000;
/** After a renewal that didn't work, leaves it a while. Trying at once could go round for ever. */
const RENEW_AFTER = 10 * 60_000;
const PENDING = 'muz-portfolio.google-sign-in';

export type SignInProblem = Extract<SignInAnswer, { ok: false }>['reason'];

/** The user's Google sign-in. Google's page takes over the window and sends them back with a pass that lasts about an hour. */
export interface GoogleSignIn {
  isOffered: boolean;
  /** The pass to send with each request, or null if a new one is needed. */
  token(): string | null;
  email(): string | null;
  /** Whether a new pass is needed that the app can't get by itself. */
  needsUser(): boolean;
  setEmail(email: string): Promise<void>;
  /** Whether Google answers, whatever the device says about its connection. */
  canReach(): Promise<boolean>;
  /** Leaves for Google's page. Stays, and gives false, if Google can't be reached. */
  begin(): Promise<boolean>;
  /** Goes to Google and straight back for a new pass, if one is needed and `mayLeave` still says so at the last moment. */
  renewQuietly(mayLeave: () => boolean): Promise<void>;
  /** Forgets a pass that can't be used. For the wrong account, only the user can get the next one, or renewing could bring it straight back. */
  dropToken(isWrongAccount?: boolean): Promise<void>;
  forget(): Promise<void>;
}

/** Call it before the screens read the address, because Google's answer comes back in it. */
export async function openGoogleSignIn(settings: SettingsStore): Promise<{ signIn: GoogleSignIn; justSignedIn: boolean; problem: SignInProblem | null }> {
  let session = await settings.get('googleSession');

  async function keep(next: GoogleSession): Promise<void> {
    session = next;
    await settings.set('googleSession', next);
  }

  let isLeaving = false;
  async function leave(isSilent: boolean): Promise<void> {
    isLeaving = true;
    const state = crypto.randomUUID();
    sessionStorage.setItem(PENDING, JSON.stringify({ state, hash: location.hash }));
    // Takes this page's place, so Back can't return to it as it was before.
    location.replace(signInAddress({ clientId: GOOGLE_CLIENT_ID, returnAddress: returnAddress(), state, isSilent, email: session?.email ?? null }));
  }

  const token = () => (session?.token && Date.now() < session.expiresAt - MARGIN ? session.token : null);

  const answer = takeAnswer();
  if (answer?.ok) {
    await keep({ token: answer.token, expiresAt: Date.now() + answer.lastsSeconds * 1_000, email: session?.email ?? null, mustAsk: false, renewedAt: session?.renewedAt ?? 0 });
  } else if (answer && session) {
    await keep({ ...session, token: '', mustAsk: true });
  }

  return {
    justSignedIn: answer?.ok ?? false,
    problem: answer && !answer.ok ? answer.reason : null,
    signIn: {
      isOffered: GOOGLE_CLIENT_ID !== '',
      token,
      email: () => session?.email ?? null,
      needsUser: () => !isLeaving && session !== undefined && token() === null && (session.mustAsk || Date.now() - session.renewedAt <= RENEW_AFTER),
      async setEmail(email) {
        if (session && session.email !== email) await keep({ ...session, email });
      },
      canReach: canReachGoogle,
      async begin() {
        // An app on the Home Screen has no back button, so it must never leave for a page that won't load.
        if (!(await canReachGoogle())) return false;
        await leave(false);
        return true;
      },
      async renewQuietly(mayLeave) {
        const isDue = session?.email && !session.mustAsk && !token() && Date.now() - session.renewedAt > RENEW_AFTER;
        if (!isDue || !session || !(await canReachGoogle()) || !mayLeave()) return;
        await keep({ ...session, renewedAt: Date.now() });
        await leave(true);
      },
      async dropToken(isWrongAccount = false) {
        if (session) await keep({ ...session, token: '', mustAsk: session.mustAsk || isWrongAccount });
      },
      async forget() {
        session = undefined;
        await settings.remove('googleSession');
      },
    },
  };
}

/** Reads Google's answer and puts the address back as it was, so the pass never stays in it. */
function takeAnswer(): SignInAnswer | null {
  const answer = readSignInAnswer(location.hash);
  if (!answer) return null;
  const pending = JSON.parse(sessionStorage.getItem(PENDING) ?? '{}') as { state?: string; hash?: string };
  sessionStorage.removeItem(PENDING);
  history.replaceState(null, '', `${location.pathname}${location.search}${pending.hash ?? ''}`);
  // An answer this app didn't ask for could be for someone else's account.
  return answer.state === pending.state ? answer : null;
}

/** Must match an address listed in the Google project exactly. */
function returnAddress(): string {
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

async function canReachGoogle(): Promise<boolean> {
  try {
    // The answer can't be read from here, but getting one at all is enough.
    await fetch('https://www.googleapis.com/generate_204', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5_000) });
    return true;
  } catch {
    return false;
  }
}
