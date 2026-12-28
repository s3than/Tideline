import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysLeft, parseLvDays, resolveEntry, soonest } from './leavingDays.ts';

const today = '2026-12-28';
const base = { tagDays: null, fallbackDays: 30, today, stored: null };

test('parseLvDays reads only well formed tags', () => {
  assert.equal(parseLvDays(['leaving-soon', 'lv-14']), 14);
  assert.equal(parseLvDays(['lv-1.5', 'lv-x']), null);
});

test('daysLeft never goes negative and crosses year boundaries', () => {
  assert.equal(daysLeft('2026-12-01', today), 0);
  assert.equal(daysLeft(addDays(today, 10), today), 10);
});

test('a new item uses its tag, else the fallback', () => {
  assert.equal(resolveEntry({ ...base, tagDays: 5 }).entry.expiresOn, '2027-01-02');
  assert.equal(resolveEntry(base).entry.expiresOn, addDays(today, 30));
});

test('a changed tag moves the expiry but keeps the start date', () => {
  const stored = { firstSeen: '2026-12-20', expiresOn: '2027-01-19' };
  const { entry, changed } = resolveEntry({ ...base, stored, tagDays: 10 });
  assert.equal(changed, true);
  assert.deepEqual(entry, { firstSeen: '2026-12-20', expiresOn: '2026-12-30' });
});

test('a stored entry without a tag is left alone', () => {
  const stored = { firstSeen: '2026-12-20', expiresOn: '2026-12-25' };
  assert.equal(resolveEntry({ ...base, stored }).changed, false);
});

test('a season starts when its series did', () => {
  const parent = { firstSeen: '2026-12-01', expiresOn: '2026-12-31' };
  assert.deepEqual(resolveEntry({ ...base, parent }).entry, parent);
  assert.equal(resolveEntry({ ...base, parent, tagDays: 40 }).entry.expiresOn, '2027-01-10');
});

test('soonest ignores unknown values', () => {
  assert.equal(soonest([null, 29, 4, undefined]), 4);
  assert.equal(soonest([null]), null);
});
