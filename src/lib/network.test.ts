import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBlocked } from './network.ts';

const blocked = async (url: string) => (await resolveBlocked(new URL(url).hostname)) !== null;

test('blocks loopback and link-local in every literal form', async () => {
  for (const host of [
    '127.0.0.1',
    '0.0.0.0',
    '[::1]',
    '[fe80::1]',
    '[::ffff:127.0.0.1]',
    '[::ffff:169.254.169.254]',
  ]) {
    assert.equal(await blocked(`http://${host}/`), true, host);
  }
});

test('allows other addresses', async () => {
  assert.equal(await blocked('http://192.168.1.10/'), false);
  assert.equal(await blocked('http://[2001:db8::1]/'), false);
});
