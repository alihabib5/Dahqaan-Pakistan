import 'server-only';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { AppError } from './errors';

/** Google sign-in: authorization code with PKCE; the ID token's signature, issuer, audience and expiry are checked. */
export class GoogleSignIn {
  private readonly client: OAuth2Client;

  constructor(
    private readonly clientId: string,
    clientSecret: string,
    redirectUri: string,
  ) {
    this.client = new OAuth2Client({ clientId, clientSecret, redirectUri });
  }

  /** With drive: also asks to save receipts in that account's Drive (only files the app makes). */
  url(p: { state: string; nonce: string; codeChallenge: string; drive?: boolean }) {
    return this.client.generateAuthUrl({
      scope: p.drive
        ? ['openid', 'email', 'https://www.googleapis.com/auth/drive.file']
        : ['openid', 'email', 'profile'],
      state: p.state,
      nonce: p.nonce,
      code_challenge: p.codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      ...(p.drive ? { access_type: 'offline', prompt: 'consent' } : { prompt: 'select_account' }),
    });
  }

  async identity(code: string, codeVerifier: string, nonce: string) {
    const { tokens } = await this.client.getToken({ code, codeVerifier });
    if (!tokens.id_token) throw new AppError('NOT_SIGNED_IN', 'Google did not return an identity.');
    const p = (
      await this.client.verifyIdToken({ idToken: tokens.id_token, audience: this.clientId })
    ).getPayload();
    if (!p?.email || p.email_verified !== true || p.nonce !== nonce)
      throw new AppError('NOT_SIGNED_IN', 'Google could not confirm this email address.');
    return {
      email: p.email.toLowerCase(),
      name: p.name ?? p.email,
      refreshToken: tokens.refresh_token ?? '',
      scopes: tokens.scope ?? '',
    };
  }
}
