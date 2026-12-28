import { openDb } from './connection';
import type { LeavingSoonEntry } from './types';
import { clearNominations } from './nominations';
import { todayStr } from '../format';
import { getSetting } from './settings';
import { addDays, daysLeft, resolveEntry } from '../leavingDays';

export function leavingSoonExpiry(days: number): LeavingSoonEntry {
  const today = todayStr();
  return { firstSeen: today, expiresOn: addDays(today, days) };
}

export function getLeavingSoonEntry(itemId: string): LeavingSoonEntry | null {
  const row = openDb()
    .prepare('SELECT first_seen, expires_on FROM leaving_soon WHERE item_id = ?')
    .get(itemId) as { first_seen: string; expires_on: string } | undefined;

  return row ? { firstSeen: row.first_seen, expiresOn: row.expires_on } : null;
}

export function upsertLeavingSoon(itemId: string, entry: LeavingSoonEntry): void {
  openDb()
    .prepare(
      'INSERT OR REPLACE INTO leaving_soon (item_id, first_seen, expires_on, last_seen) VALUES (?, ?, ?, ?)',
    )
    .run(itemId, entry.firstSeen, entry.expiresOn, todayStr());
}

export function fallbackDays(): number {
  const n = parseInt(getSetting('leaving_soon_days_fallback', '30'), 10);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

/**
 * Days left for a leaving-soon item, creating or correcting its row as needed.
 * `tagDays` is the lv-N value if the item has one; `parentId` is a season's series.
 */
export function resolveDaysLeft(
  itemId: string,
  tagDays: number | null,
  parentId?: string | null,
): number {
  const today = todayStr();
  const { entry, changed } = resolveEntry({
    stored: getLeavingSoonEntry(itemId),
    parent: parentId ? getLeavingSoonEntry(parentId) : null,
    tagDays,
    fallbackDays: fallbackDays(),
    today,
  });
  if (changed) upsertLeavingSoon(itemId, entry);
  return daysLeft(entry.expiresOn, today);
}

export function tagItemLeavingSoon(itemId: string, entry: LeavingSoonEntry): void {
  openDb().transaction(() => {
    clearNominations(itemId);
    upsertLeavingSoon(itemId, entry);
  })();
}

export function removeLeavingSoon(itemId: string): void {
  openDb().prepare('DELETE FROM leaving_soon WHERE item_id = ?').run(itemId);
}

// Days an entry may be absent from the synced media set before it is deleted.
// Deleting immediately loses first_seen/expires_on (the countdown) whenever a sync
// transiently misses an item, so absent entries get a grace period instead.
const PRUNE_GRACE_DAYS = 7;

export function pruneStaleLeavingSoon(): void {
  const db = openDb();
  db.transaction(() => {
    // Refresh last_seen for everything currently tagged leaving-soon
    db.prepare(
      `
      UPDATE leaving_soon SET last_seen = ?
      WHERE item_id IN (SELECT jellyfin_id FROM media WHERE leaving_soon = 1)
    `,
    ).run(todayStr());

    db.prepare(
      `
      DELETE FROM leaving_soon
      WHERE item_id NOT IN (
        SELECT jellyfin_id FROM media WHERE leaving_soon = 1
      )
      AND COALESCE(last_seen, ?) < date(?, '-' || ? || ' days')
      AND EXISTS (
        SELECT 1 FROM media WHERE leaving_soon = 1
      )
    `,
    ).run(todayStr(), todayStr(), PRUNE_GRACE_DAYS);
  })();
}
