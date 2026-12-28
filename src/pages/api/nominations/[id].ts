import type { APIRoute } from 'astro';
import { addNomination, removeNomination, getLibraries } from '../../../lib/db';
import { resolveNominationTarget } from '../../../lib/nominationTarget';
import { sendNotification } from '../../../lib/notifications';
import { json, ITEM_ID_RE, absolutePosterUrl } from '../../../lib/response';

export const PUT: APIRoute = async ({ params, locals, request }) => {
  if (!locals.user) return json({ error: 'Unauthorized' }, 401);

  const { id } = params;
  if (!id || !ITEM_ID_RE.test(id)) return json({ error: 'Bad request' }, 400);

  const target = await resolveNominationTarget(id, locals.jellyfinToken);
  if (!target) return json({ error: 'Item not found' }, 404);
  const { name: itemName, librarySlug, item } = target;

  if (!addNomination(id, locals.user.jellyfinId, itemName, librarySlug)) {
    return json({ ok: true });
  }

  const libraryLabel = librarySlug
    ? (getLibraries().find((l) => l.slug === librarySlug)?.label ?? librarySlug)
    : 'unknown library';

  sendNotification({
    type: 'nominated',
    itemName,
    libraryLabel,
    nominatedBy: locals.user.name,
    year: item?.year ?? undefined,
    overview: item?.overview ?? undefined,
    posterUrl: item?.posterTag ? absolutePosterUrl(request, id, item.posterTag) : undefined,
  });

  return json({ ok: true });
};

export const DELETE: APIRoute = ({ params, locals }) => {
  if (!locals.user) return json({ error: 'Unauthorized' }, 401);

  const { id } = params;
  if (!id || !ITEM_ID_RE.test(id)) return json({ error: 'Bad request' }, 400);

  removeNomination(id, locals.user.jellyfinId);
  return json({ ok: true });
};
