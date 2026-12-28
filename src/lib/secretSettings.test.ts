import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeSetting, encodeSetting } from './secretSettings.ts';

test('without a secret, values are stored as they are', () => {
  delete process.env.TIDELINE_SECRET_KEY;
  assert.equal(encodeSetting('radarr_api_key', 'abc'), 'abc');
  assert.equal(decodeSetting('radarr_api_key', 'abc'), 'abc');
});

test('with a secret, only credentials are encrypted', () => {
  process.env.TIDELINE_SECRET_KEY = 'secret-a';
  const stored = encodeSetting('radarr_api_key', 'abc');
  assert.notEqual(stored, 'abc');
  assert.equal(decodeSetting('radarr_api_key', stored), 'abc');
  assert.equal(encodeSetting('site_url', 'abc'), 'abc');
  assert.equal(encodeSetting('webhook_url', ''), '');
});

test('a value saved before the secret was set still reads', () => {
  process.env.TIDELINE_SECRET_KEY = 'secret-a';
  assert.equal(decodeSetting('sonarr_api_key', 'abc'), 'abc');
});

test('a changed or missing secret reads as unavailable', () => {
  process.env.TIDELINE_SECRET_KEY = 'secret-a';
  const stored = encodeSetting('sonarr_api_key', 'abc');
  process.env.TIDELINE_SECRET_KEY = 'secret-b';
  assert.equal(decodeSetting('sonarr_api_key', stored), null);
  delete process.env.TIDELINE_SECRET_KEY;
  assert.equal(decodeSetting('sonarr_api_key', stored), null);
});
