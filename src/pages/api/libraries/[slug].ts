import type { APIRoute } from 'astro';
import { getLibraries, getMediaPage, isLocalLibrary, toLibraryDisplayItem } from '../../../lib/db';
import {
  getLibraryId,
  getLibraryItems,
  jellyfinItemToDisplayItem,
  unlessExpired,
} from '../../../lib/jellyfin';
import { json } from '../../../lib/response';
import { PAGE_SIZE } from '../../../lib/constants';

export const GET: APIRoute = async ({ params, url, locals }) => {
  if (!locals.user) return json({ error: 'Unauthorized' }, 401);
  const userToken = locals.jellyfinToken;

  const library = getLibraries().find((l) => l.slug === params.slug && l.viewInMenu);
  if (!library) return json({ error: 'Not found' }, 404);

  const page = Math.max(0, parseInt(url.searchParams.get('page') ?? '0', 10) || 0);
  const startIndex = page * PAGE_SIZE;

  if (isLocalLibrary(library)) {
    const local = getMediaPage(library.slug, startIndex, PAGE_SIZE);
    if (local.total > 0) {
      return json({
        items: local.items.map(toLibraryDisplayItem),
        total: local.total,
        page,
        pageSize: PAGE_SIZE,
      });
    }
  }

  const result = await getLibraryId(library.jellyfinName)
    .then((id) =>
      id ? getLibraryItems(id, library.itemType, startIndex, PAGE_SIZE, userToken) : null,
    )
    .catch(unlessExpired(null));
  if (!result) return json({ error: 'Could not load library from Jellyfin' }, 502);
  const { items, total } = result;

  return json({
    items: items.map(jellyfinItemToDisplayItem),
    total,
    page,
    pageSize: PAGE_SIZE,
  });
};
