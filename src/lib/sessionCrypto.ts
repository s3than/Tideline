import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

// Only the hash is stored, so reading the database or the admin session list
// does not yield a usable cookie. Tokens are 256 random bits: no salt needed.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// The Jellyfin token is encrypted with a key derived from the session cookie,
// which the server never stores. A copy of the database can't decrypt it.
function cookieKey(token: string): Buffer {
  return Buffer.from(hkdfSync('sha256', token, '', 'tideline-jellyfin-token', 32));
}

export function seal(token: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', cookieKey(token), iv);
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join('.');
}

// Returns null if the value wasn't sealed with this cookie or has been altered.
export function unseal(token: string, sealed: string): string | null {
  const [iv, tag, data] = sealed.split('.').map((part) => Buffer.from(part, 'base64url'));
  if (!iv || !tag || !data || tag.length !== 16) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', cookieKey(token), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

// Jellyfin keeps one access token per (device, user) and revokes the old one on
// each login, so every browser needs its own device id.
export function deviceIdFor(browserId: string, username: string): string {
  const digest = createHash('sha256').update(`${browserId}:${username.toLowerCase()}`);
  return `tideline-${digest.digest('hex').slice(0, 32)}`;
}
