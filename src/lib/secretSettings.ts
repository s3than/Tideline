// Encrypts the settings that hold credentials, when TIDELINE_SECRET_KEY is set.
import type { Database } from 'better-sqlite3';
import { seal, unseal } from './sessionCrypto.ts';

// The webhook URL is included because Discord and Slack URLs carry a token.
const SECRET_SETTINGS = ['jellyfin_api_key', 'radarr_api_key', 'sonarr_api_key', 'webhook_url'];
const PREFIX = 'enc:v1:';

export function encodeSetting(key: string, value: string): string {
  const secret = process.env.TIDELINE_SECRET_KEY;
  if (!secret || !value || !SECRET_SETTINGS.includes(key)) return value;
  return PREFIX + seal(secret, value);
}

// Returns null for an encrypted value that the current secret can't read.
export function decodeSetting(key: string, stored: string): string | null {
  if (!SECRET_SETTINGS.includes(key) || !stored.startsWith(PREFIX)) return stored;
  const secret = process.env.TIDELINE_SECRET_KEY;
  const value = secret ? unseal(secret, stored.slice(PREFIX.length)) : null;
  if (value == null) {
    console.error(`[settings] cannot decrypt ${key}: check TIDELINE_SECRET_KEY`);
  }
  return value;
}

// Encrypts values saved before the secret was set, then scrubs the plaintext
// from the database's free pages and WAL.
export function encryptStoredSecrets(db: Database): void {
  if (!process.env.TIDELINE_SECRET_KEY) return;
  const rows = db
    .prepare(
      `SELECT key, value FROM settings WHERE key IN (${SECRET_SETTINGS.map(() => '?').join(',')})`,
    )
    .all(...SECRET_SETTINGS) as { key: string; value: string }[];
  const plain = rows.filter((row) => row.value && !row.value.startsWith(PREFIX));
  if (plain.length === 0) return;

  const update = db.prepare('UPDATE settings SET value = ? WHERE key = ?');
  db.transaction(() => {
    for (const row of plain) update.run(encodeSetting(row.key, row.value), row.key);
  })();
  db.exec('VACUUM');
  db.pragma('wal_checkpoint(TRUNCATE)');
}
