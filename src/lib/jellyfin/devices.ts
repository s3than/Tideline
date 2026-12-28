import { jellyfinBase, makeHeaders } from './client';
import { getSetting, setSetting } from '../db/settings';

// Removing a device revokes its access token. Uses the API key, so it works
// when the user isn't making the request. Best effort: failures are logged.
// Returns false if any device may still hold a live token.
export async function revokeDevices(deviceIds: string[]): Promise<boolean> {
  let revoked = true;
  for (const id of deviceIds) {
    try {
      const resp = await fetch(`${jellyfinBase()}/Devices?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: makeHeaders(),
        signal: AbortSignal.timeout(10_000),
      });
      // 400 means Jellyfin no longer knows the device.
      if (!resp.ok && resp.status !== 400) {
        console.error(`[jellyfin] could not revoke a device: ${resp.status}`);
        revoked = false;
      }
    } catch (e) {
      console.error('[jellyfin]', e instanceof Error ? e.message : String(e));
      revoked = false;
    }
  }
  return revoked;
}

// Older builds put every login on one shared device and stored its token in the
// clear. Revoke it once; a failure is retried at the next start.
export async function revokeLegacyDevice(): Promise<void> {
  if (getSetting('legacy_device_revoked', '') === '1') return;
  if (await revokeDevices(['tideline-server'])) setSetting('legacy_device_revoked', '1');
}
