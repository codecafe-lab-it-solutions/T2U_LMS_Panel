import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEarningsChart } from '../../src/utils/earningsChart';

test('earnings chart filters by range, totals each day and runs oldest first', () => {
  const now = new Date(2026, 5, 30, 12);
  const at = (day: number, month = 5) => new Date(2026, month, day, 10).toISOString();
  const rows = [
    { amount: '10.50', created_at: at(30) },
    { amount: 5, created_at: at(30) },
    { amount: 20, created_at: at(24) },
    { amount: 30, created_at: at(23) },
    { amount: 40, created_at: at(1, 3) },
  ];
  const pick = (range: '7days' | '30days' | 'all') => buildEarningsChart(rows, range, now).map(p => [p.date, p.earnings]);
  assert.deepEqual(pick('7days'), [['24/06/2026', 20], ['30/06/2026', 15.5]]);
  assert.deepEqual(pick('30days').map(p => p[0]), ['23/06/2026', '24/06/2026', '30/06/2026']);
  assert.deepEqual(pick('all')[0], ['01/04/2026', 40]);
  assert.deepEqual(buildEarningsChart([], 'all', now), []);
});
