import { openDb } from './connection';
import { decodeSetting, encodeSetting } from '../secretSettings';

export function getSetting(key: string, fallback: string): string {
  const row = openDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    { value: string } | undefined;
  return (row && decodeSetting(key, row.value)) ?? fallback;
}

export function setSetting(key: string, value: string): void {
  openDb()
    .prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    .run(key, encodeSetting(key, value));
}
