import type { JellyfinItem } from './types';
import { resolveDaysLeft, fallbackDays } from '../db';
import { parseLvDays } from '../leavingDays';

/**
 * Attach resolvedDays from the stored expiry date so the countdown decreases
 * day by day rather than showing the static tag value.
 */
export function enrichLeavingSoon(items: JellyfinItem[]): JellyfinItem[] {
  // Series before seasons, so a new season can inherit its series' countdown.
  return [...items]
    .sort((a, b) => Number(a.Type === 'Season') - Number(b.Type === 'Season'))
    .map((item) => ({
      ...item,
      resolvedDays: resolveDaysLeft(item.Id, parseLvDays(item.Tags ?? []), item.SeriesId),
    }));
}

export function daysFromTags(tags: string[]): number {
  return parseLvDays(tags) ?? fallbackDays();
}

export function itemDays(item: JellyfinItem): number {
  return item.resolvedDays ?? daysFromTags(item.Tags ?? []);
}

export function sortByDays(items: JellyfinItem[]): JellyfinItem[] {
  return [...items].sort((a, b) => itemDays(a) - itemDays(b));
}
