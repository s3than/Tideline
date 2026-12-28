import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceIdFor } from './sessionCrypto.ts';

test('a device id is stable per browser and user', () => {
  assert.equal(deviceIdFor('browser-a', 'Tim'), deviceIdFor('browser-a', 'tim'));
  assert.notEqual(deviceIdFor('browser-a', 'tim'), deviceIdFor('browser-b', 'tim'));
  assert.notEqual(deviceIdFor('browser-a', 'tim'), deviceIdFor('browser-a', 'sam'));
});
