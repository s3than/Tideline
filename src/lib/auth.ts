import { deleteSessionsForUser, updateUserPolicy, type UserRow } from './db';
import { fetchJson, JellyfinApiError } from './jellyfin/client';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const checks = new Map<string, { at: number; result: Promise<UserRow | null> }>();

async function check(user: UserRow): Promise<UserRow | null> {
  try {
    const { Policy } = await fetchJson<{
      Policy?: {
        IsAdministrator?: boolean;
        IsDisabled?: boolean;
        EnableMediaPlayback?: boolean;
      };
    }>(`/Users/${encodeURIComponent(user.jellyfinId)}`);
    if (!Policy?.IsDisabled) {
      const updated = {
        ...user,
        isAdministrator: Policy?.IsAdministrator ?? false,
        enableMediaPlayback: Policy?.EnableMediaPlayback ?? true,
      };
      updateUserPolicy(updated);
      return updated;
    }
  } catch (e) {
    // Jellyfin being unreachable must not sign everyone out.
    if (!(e instanceof JellyfinApiError && e.status === 404)) return user;
  }
  deleteSessionsForUser(user.jellyfinId);
  checks.delete(user.jellyfinId);
  return null;
}

/**
 * Re-reads a signed-in user's policy from Jellyfin at most every few minutes.
 * Returns null, and drops their sessions, if the account is disabled or gone.
 */
export function revalidateUser(user: UserRow): Promise<UserRow | null> {
  const cached = checks.get(user.jellyfinId);
  if (cached && Date.now() - cached.at < CHECK_INTERVAL_MS) {
    // Within the window the database row is already current.
    return cached.result.then((result) => (result ? user : null));
  }
  const result = check(user);
  checks.set(user.jellyfinId, { at: Date.now(), result });
  return result;
}
