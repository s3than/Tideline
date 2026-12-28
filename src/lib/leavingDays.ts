// The single place leaving-soon dates are calculated. Kept free of imports so it
// can be tested with `node --test`.

export interface LeavingSoonDates {
  firstSeen: string; // YYYY-MM-DD
  expiresOn: string; // YYYY-MM-DD
}

export function parseLvDays(tags: string[]): number | null {
  const tag = tags.find((t) => /^lv-\d+$/.test(t));
  return tag ? parseInt(tag.slice(3), 10) : null;
}

export function addDays(date: string, days: number): string {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000);
}

export function daysLeft(expiresOn: string, today: string): number {
  return Math.max(0, daysBetween(today, expiresOn));
}

export function soonest(values: (number | null | undefined)[]): number | null {
  const known = values.filter((v): v is number => v != null);
  return known.length ? Math.min(...known) : null;
}

/**
 * Works out the dates an item should have. An explicit lv-N tag sets the
 * duration. A new season starts counting when its series did.
 */
export function resolveEntry(input: {
  stored: LeavingSoonDates | null;
  parent?: LeavingSoonDates | null;
  tagDays: number | null;
  fallbackDays: number;
  today: string;
}): { entry: LeavingSoonDates; changed: boolean } {
  const { stored, parent, tagDays, fallbackDays, today } = input;

  if (stored) {
    if (tagDays == null || daysBetween(stored.firstSeen, stored.expiresOn) === tagDays) {
      return { entry: stored, changed: false };
    }
    const expiresOn = addDays(stored.firstSeen, tagDays);
    return { entry: { firstSeen: stored.firstSeen, expiresOn }, changed: true };
  }

  if (parent && tagDays == null) return { entry: { ...parent }, changed: true };

  const firstSeen = parent?.firstSeen ?? today;
  return {
    entry: { firstSeen, expiresOn: addDays(firstSeen, tagDays ?? fallbackDays) },
    changed: true,
  };
}
