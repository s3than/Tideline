import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsNewKey } from './keyGuard.ts';

const stored = {
  currentUrl: 'http://radarr:7878',
  nextUrl: 'http://other:7878',
  newKey: false,
  storedKey: true,
  envKey: false,
};

test('a new host, port or scheme needs the key again', () => {
  for (const nextUrl of ['http://other:7878', 'http://radarr:80', 'https://radarr:7878']) {
    assert.equal(needsNewKey({ ...stored, nextUrl }), true, nextUrl);
  }
  assert.equal(needsNewKey({ ...stored, newKey: true }), false);
});

test('a path change on the same host does not', () => {
  assert.equal(needsNewKey({ ...stored, nextUrl: 'http://radarr:7878/radarr' }), false);
});

test('clearing a URL is allowed, but setting one over a stored key is not', () => {
  assert.equal(needsNewKey({ ...stored, nextUrl: '' }), false);
  assert.equal(needsNewKey({ ...stored, currentUrl: '' }), true);
});

test('with an environment key the host cannot be changed or cleared', () => {
  const env = { ...stored, storedKey: false, envKey: true, newKey: true };
  assert.equal(needsNewKey(env), true);
  assert.equal(needsNewKey({ ...env, nextUrl: '' }), true);
  assert.equal(needsNewKey({ ...env, currentUrl: '' }), false);
});
