import { getMediaById, getLibraries, isLocalLibrary, type MediaRow } from './db';
import { getItemDetail } from './jellyfin';

export interface NominationTarget {
  name: string;
  librarySlug: string | null;
  item: MediaRow | null;
}

function localItem(id: string | null | undefined): MediaRow | null {
  const item = id ? getMediaById(id) : null;
  const library = item && getLibraries().find((l) => l.slug === item.librarySlug);
  return library && isLocalLibrary(library) ? item : null;
}

/**
 * Describes a nominated item from server data only. Returns null if the item
 * doesn't exist or this user can't see it.
 */
export async function resolveNominationTarget(
  id: string,
  userToken: string,
): Promise<NominationTarget | null> {
  const item = localItem(id);
  const detail = item ? null : await getItemDetail(id, userToken);
  if (!item && !detail) return null;

  const type = item?.itemType ?? detail?.Type;
  const name = item?.name ?? detail?.Name ?? 'Unknown';
  const seriesName = item?.seriesName ?? detail?.SeriesName;
  const index = item?.indexNumber ?? detail?.IndexNumber;
  return {
    name: type === 'Season' && seriesName ? `${seriesName} : Season ${index ?? '?'}` : name,
    // Untagged seasons aren't stored, so use the parent series' library.
    librarySlug: item?.librarySlug ?? localItem(detail?.SeriesId)?.librarySlug ?? null,
    item,
  };
}
