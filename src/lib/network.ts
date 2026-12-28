import { isIP } from 'node:net';
import { lookup as dnsLookup } from 'node:dns/promises';

// Reduces bracketed and IPv4-mapped IPv6 forms to the address actually reached.
function normalise(host: string): string {
  const ip = host.replace(/^\[|\]$/g, '').toLowerCase();
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (mapped) {
    const [high, low] = [parseInt(mapped[1], 16), parseInt(mapped[2], 16)];
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  }
  return ip.replace(/^::ffff:(?=\d+\.)/, '');
}

export function isBlockedAddress(address: string, allowLocalhost = false): boolean {
  const ip = normalise(address);
  if (!allowLocalhost) {
    if (ip === '::1' || ip === '::' || ip === '0.0.0.0' || ip.startsWith('127.')) return true;
  }
  // Link-local always blocked — covers AWS/GCP/Azure IMDS and fe80::/10
  if (ip.startsWith('169.254.')) return true;
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
  return false;
}

export function resolveAllowWebhookLocalhost(): boolean {
  return (
    process.env.ALLOW_WEBHOOK_LOCALHOST === 'true' || process.env.ALLOW_WEBHOOK_LOCALHOST === '1'
  );
}

export async function resolveBlocked(
  hostname: string,
  allowLocalhost = false,
): Promise<string | null> {
  const host = normalise(hostname);
  const addresses = isIP(host)
    ? [host]
    : (await dnsLookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  return addresses.find((ip) => isBlockedAddress(ip, allowLocalhost)) ?? null;
}
