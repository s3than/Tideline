import { createHash } from 'node:crypto';

// Only the hash is stored, so reading the database or the admin session list
// does not yield a usable cookie. Tokens are 256 random bits: no salt needed.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
