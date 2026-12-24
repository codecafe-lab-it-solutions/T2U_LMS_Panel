import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCourseDuration } from '../../src/utils/courseDuration.ts';
import { getReferralCode } from '../../src/lib/publicRoutes.ts';

test('formatCourseDuration: one rule for every public page', () => {
  assert.equal(formatCourseDuration(null), 'Self-paced');
  assert.equal(formatCourseDuration(4), '4 hrs');
  assert.equal(formatCourseDuration('50'), '17 weeks');
  assert.equal(formatCourseDuration(80), '4 months');
});

test('getReferralCode: survives navigation that drops the query string', () => {
  const store = new Map<string, string>();
  const g = globalThis as any;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
  g.window = { location: { search: '?ref=t2ustu001' } };
  assert.equal(getReferralCode(), 'T2USTU001');
  g.window.location.search = '';
  assert.equal(getReferralCode(), 'T2USTU001');
});
