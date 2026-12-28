import { createHash } from 'node:crypto';

// Only the hash is stored, so reading the database or the admin session list
// does not yield a usable cookie. Tokens are 256 random bits: no salt needed.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Jellyfin keeps one access token per (device, user) and revokes the old one on
// each login, so every browser needs its own device id.
export function deviceIdFor(browserId: string, username: string): string {
  const digest = createHash('sha256').update(`${browserId}:${username.toLowerCase()}`);
  return `tideline-${digest.digest('hex').slice(0, 32)}`;
}
