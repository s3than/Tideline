import { jellyfinBase, makeHeaders } from './client';

// Removing a device revokes its access token. Uses the API key, so it works
// when the user isn't making the request. Best effort: failures are logged.
export async function revokeDevices(deviceIds: string[]): Promise<void> {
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
      }
    } catch (e) {
      console.error('[jellyfin]', e instanceof Error ? e.message : String(e));
    }
  }
}
