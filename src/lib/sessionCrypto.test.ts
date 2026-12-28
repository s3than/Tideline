import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceIdFor, hashToken, seal, unseal } from './sessionCrypto.ts';

test('only the cookie that sealed a value can read it', () => {
  const sealed = seal('cookie-a', 'jellyfin-token');
  assert.equal(unseal('cookie-a', sealed), 'jellyfin-token');
  assert.equal(unseal('cookie-b', sealed), null);
  assert.equal(unseal(hashToken('cookie-a'), sealed), null);
  assert.equal(sealed.includes('jellyfin-token'), false);
});

test('rejects altered or unsealed values', () => {
  const [iv, tag, data] = seal('cookie-a', 'jellyfin-token').split('.');
  const flipped = (data[0] === 'A' ? 'B' : 'A') + data.slice(1);
  assert.equal(unseal('cookie-a', [iv, tag, flipped].join('.')), null);
  assert.equal(unseal('cookie-a', 'plaintext-token'), null);
});

test('a device id is stable per browser and user', () => {
  assert.equal(deviceIdFor('browser-a', 'Tim'), deviceIdFor('browser-a', 'tim'));
  assert.notEqual(deviceIdFor('browser-a', 'tim'), deviceIdFor('browser-b', 'tim'));
  assert.notEqual(deviceIdFor('browser-a', 'tim'), deviceIdFor('browser-a', 'sam'));
});
