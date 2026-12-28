import type { APIRoute } from 'astro';
import { getSetting, setSetting } from '../../../lib/db';
import { verifyRadarr, resolveRadarrInternalUrl } from '../../../lib/arr/radarr';
import { verifySonarr, resolveSonarrInternalUrl } from '../../../lib/arr/sonarr';
import { needsNewKey } from '../../../lib/keyGuard';
import { json, requireAdmin, validHttpUrl, toErrorMessage } from '../../../lib/response';

export const PATCH: APIRoute = async ({ request, locals }) => {
  const deny = requireAdmin(locals);
  if (deny) return deny;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  const radarrUrl = typeof body.radarrUrl === 'string' ? body.radarrUrl.trim() : null;
  const radarrInternalUrl =
    typeof body.radarrInternalUrl === 'string' ? body.radarrInternalUrl.trim() : null;
  const radarrApiKey = typeof body.radarrApiKey === 'string' ? body.radarrApiKey.trim() : null;
  const sonarrUrl = typeof body.sonarrUrl === 'string' ? body.sonarrUrl.trim() : null;
  const sonarrInternalUrl =
    typeof body.sonarrInternalUrl === 'string' ? body.sonarrInternalUrl.trim() : null;
  const sonarrApiKey = typeof body.sonarrApiKey === 'string' ? body.sonarrApiKey.trim() : null;

  for (const [label, url] of [
    ['Radarr URL', radarrUrl],
    ['Radarr internal URL', radarrInternalUrl],
    ['Sonarr URL', sonarrUrl],
    ['Sonarr internal URL', sonarrInternalUrl],
  ] as const) {
    if (url !== null && url !== '' && !validHttpUrl(url)) {
      return json({ error: `Invalid ${label}` }, 400);
    }
  }

  for (const arr of [
    {
      label: 'Radarr',
      currentUrl: resolveRadarrInternalUrl(),
      internal: radarrInternalUrl,
      external: radarrUrl,
      newKey: radarrApiKey,
      envInternal: process.env.RADARR_INTERNAL_URL,
      envExternal: process.env.RADARR_URL,
      envKey: process.env.RADARR_API_KEY,
      prefix: 'radarr',
    },
    {
      label: 'Sonarr',
      currentUrl: resolveSonarrInternalUrl(),
      internal: sonarrInternalUrl,
      external: sonarrUrl,
      newKey: sonarrApiKey,
      envInternal: process.env.SONARR_INTERNAL_URL,
      envExternal: process.env.SONARR_URL,
      envKey: process.env.SONARR_API_KEY,
      prefix: 'sonarr',
    },
  ]) {
    // What the server would call after this save: environment first, then the body.
    const nextUrl =
      arr.envInternal ||
      (arr.internal ?? getSetting(`${arr.prefix}_internal_url`, '')) ||
      arr.envExternal ||
      (arr.external ?? getSetting(`${arr.prefix}_url`, ''));
    if (
      needsNewKey({
        currentUrl: arr.currentUrl,
        nextUrl,
        newKey: !!arr.newKey,
        storedKey: !!getSetting(`${arr.prefix}_api_key`, ''),
        envKey: !!arr.envKey,
      })
    ) {
      const error = arr.envKey
        ? `${arr.label}: the API key comes from the environment, so set the new URL there too`
        : `${arr.label}: enter the API key again to change the host`;
      return json({ error }, 400);
    }
  }

  // Verify using the internal URL when set (it's the one used for API calls); fall back to external
  const radarrVerifyUrl = radarrInternalUrl || radarrUrl;
  const sonarrVerifyUrl = sonarrInternalUrl || sonarrUrl;

  try {
    if (radarrVerifyUrl && radarrApiKey) {
      const result = await verifyRadarr(radarrVerifyUrl, radarrApiKey);
      if (!result.ok) return json({ error: `Radarr: ${result.error}` }, 422);
    }

    if (sonarrVerifyUrl && sonarrApiKey) {
      const result = await verifySonarr(sonarrVerifyUrl, sonarrApiKey);
      if (!result.ok) return json({ error: `Sonarr: ${result.error}` }, 422);
    }

    if (radarrUrl !== null) setSetting('radarr_url', radarrUrl);
    if (radarrInternalUrl !== null) setSetting('radarr_internal_url', radarrInternalUrl);
    if (radarrApiKey) setSetting('radarr_api_key', radarrApiKey);
    if (sonarrUrl !== null) setSetting('sonarr_url', sonarrUrl);
    if (sonarrInternalUrl !== null) setSetting('sonarr_internal_url', sonarrInternalUrl);
    if (sonarrApiKey) setSetting('sonarr_api_key', sonarrApiKey);

    return json({ ok: true });
  } catch (e: unknown) {
    return json({ error: toErrorMessage(e) }, 502);
  }
};
