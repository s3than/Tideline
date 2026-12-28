import type { APIRoute } from 'astro';
import { deleteSessionById } from '../../../../lib/db';
import { json, requireAdmin } from '../../../../lib/response';

export const DELETE: APIRoute = ({ params, locals }) => {
  const deny = requireAdmin(locals);
  if (deny) return deny;

  const { id } = params;
  if (!id) return json({ error: 'Missing id' }, 400);

  deleteSessionById(id);
  return json({ ok: true });
};
