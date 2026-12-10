import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { AppError } from '../common/app-error';

export interface VerifiedIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  nonce: string | null;
}

/** Port for the sign-in provider, so tests can stand in for Google. */
export interface IdentityProvider {
  authUrl(p: { state: string; nonce: string; codeChallenge: string }): string;
  /** Exchanges the code and returns claims from an ID token whose signature, issuer, audience and expiry were checked. */
  exchange(code: string, codeVerifier: string): Promise<VerifiedIdentity>;
}

export class GoogleIdentityProvider implements IdentityProvider {
  private readonly client: OAuth2Client;

  constructor(
    private readonly clientId: string,
    clientSecret: string,
    redirectUri: string,
  ) {
    this.client = new OAuth2Client({ clientId, clientSecret, redirectUri });
  }

  authUrl({
    state,
    nonce,
    codeChallenge,
  }: {
    state: string;
    nonce: string;
    codeChallenge: string;
  }): string {
    return this.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      prompt: 'select_account',
    });
  }

  async exchange(code: string, codeVerifier: string): Promise<VerifiedIdentity> {
    const { tokens } = await this.client.getToken({ code, codeVerifier });
    if (!tokens.id_token)
      throw new AppError('SIGN_IN_FAILED', 'Google did not return an identity.');
    // verifyIdToken checks the signature against Google's keys, the issuer, the audience and expiry.
    const ticket = await this.client.verifyIdToken({
      idToken: tokens.id_token,
      audience: this.clientId,
    });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email)
      throw new AppError('SIGN_IN_FAILED', 'Google did not return an email address.');
    return {
      sub: p.sub,
      email: p.email.toLowerCase(),
      emailVerified: p.email_verified === true,
      name: p.name ?? p.email,
      nonce: typeof p.nonce === 'string' ? p.nonce : null,
    };
  }
}
