import { randomBytes } from 'node:crypto';
import { openDb } from './connection';
import type { SessionRow, UserRow } from './types';
import { getUserById } from './users';
import { hashToken, seal, unseal } from '../sessionCrypto';
import { revokeDevices } from '../jellyfin/devices';

// Opaque random tokens, never the user's own id — a leaked/guessed token can't
// be derived from anything public, and sessions are individually revocable.

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// Every removal goes through here so the Jellyfin token ends with the session.
function removeSessions(where: string, value: string): void {
  const rows = openDb()
    .prepare(`DELETE FROM sessions WHERE ${where} RETURNING device_id`)
    .all(value) as { device_id: string | null }[];
  void revokeDevices(rows.flatMap((row) => row.device_id ?? []));
}

export function pruneExpiredSessions(): void {
  removeSessions('expires_at <= ?', new Date().toISOString());
}

export function createSession(
  jellyfinId: string,
  jellyfinToken: string,
  ipAddress: string | null,
  userAgent: string | null,
  deviceId: string,
): { token: string; expiresAt: string } {
  const db = openDb();
  // Jellyfin already revoked this device's old token when it issued the new one.
  // Drop those rows first, without revoking, or the new token would go too.
  db.prepare('DELETE FROM sessions WHERE device_id = ?').run(deviceId);
  pruneExpiredSessions();
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare(
    `INSERT INTO sessions (token, jellyfin_id, jellyfin_token, ip_address, user_agent, device_id,
       created_at, last_active_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), ?)`,
  ).run(
    hashToken(token),
    jellyfinId,
    seal(token, jellyfinToken),
    ipAddress,
    userAgent,
    deviceId,
    expiresAt,
  );

  return { token, expiresAt };
}

export function getSessionUser(token: string): { user: UserRow; jellyfinToken: string } | null {
  const db = openDb();
  const row = db
    .prepare('SELECT jellyfin_id, jellyfin_token, expires_at FROM sessions WHERE token = ?')
    .get(hashToken(token)) as
    { jellyfin_id: string; jellyfin_token: string; expires_at: string } | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    deleteSession(token);
    return null;
  }
  const user = getUserById(row.jellyfin_id);
  const jellyfinToken = unseal(token, row.jellyfin_token);
  if (!user || jellyfinToken == null) return null;
  return { user, jellyfinToken };
}

// Only writes if last_active_at is stale by more than 5 minutes to avoid a
// write on every single request.
export function touchSession(token: string): void {
  openDb()
    .prepare(
      `UPDATE sessions SET last_active_at = datetime('now')
       WHERE token = ? AND (last_active_at IS NULL OR last_active_at < datetime('now', '-5 minutes'))`,
    )
    .run(hashToken(token));
}

export function enforceSessionLimit(jellyfinId: string, max: number): void {
  const db = openDb();
  const rows = db
    .prepare('SELECT token FROM sessions WHERE jellyfin_id = ? ORDER BY last_active_at DESC')
    .all(jellyfinId) as { token: string }[];

  if (rows.length > max) {
    const toDelete = rows.slice(max);
    for (const row of toDelete) deleteSessionById(row.token);
  }
}

export function getAllSessions(): SessionRow[] {
  const rows = openDb()
    .prepare(
      `SELECT s.token, s.jellyfin_id, u.name, s.ip_address, s.user_agent,
              s.created_at, s.last_active_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.jellyfin_id = s.jellyfin_id
       WHERE s.expires_at > ?
       ORDER BY s.last_active_at DESC NULLS LAST`,
    )
    .all(new Date().toISOString()) as {
    token: string;
    jellyfin_id: string;
    name: string;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
    last_active_at: string;
    expires_at: string;
  }[];

  return rows.map((r) => ({
    id: r.token,
    jellyfinId: r.jellyfin_id,
    userName: r.name,
    ipAddress: r.ip_address,
    userAgent: r.user_agent,
    createdAt: r.created_at,
    lastActiveAt: r.last_active_at,
    expiresAt: r.expires_at,
  }));
}

export function deleteSession(token: string): void {
  deleteSessionById(hashToken(token));
}

// `id` is the stored hash, as listed to admins.
export function deleteSessionById(id: string): void {
  removeSessions('token = ?', id);
}

export function deleteSessionsForUser(jellyfinId: string): void {
  removeSessions('jellyfin_id = ?', jellyfinId);
}
