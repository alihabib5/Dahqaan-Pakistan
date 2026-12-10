import { pbkdf2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(pbkdf2);
// OWASP's figure for PBKDF2-HMAC-SHA256; the Scraping Hub panel uses the same scheme with fewer rounds.
const ROUNDS = 600_000;
const KEY_BYTES = 32;

/** Stored as pbkdf2-sha256$rounds$salt$hash (base64url), so rounds can rise later without breaking old hashes. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, ROUNDS, KEY_BYTES, 'sha256');
  return ['pbkdf2-sha256', ROUNDS, salt.toString('base64url'), hash.toString('base64url')].join(
    '$',
  );
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, rounds, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2-sha256' || !rounds || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = await derive(
    password,
    Buffer.from(salt, 'base64url'),
    Number(rounds),
    expected.length,
    'sha256',
  );
  return timingSafeEqual(actual, expected);
}

/** Checked when the email is unknown, so a wrong email takes as long as a wrong password. */
export const DUMMY_HASH = `pbkdf2-sha256$${ROUNDS}$${'A'.repeat(22)}$${'A'.repeat(43)}`;
