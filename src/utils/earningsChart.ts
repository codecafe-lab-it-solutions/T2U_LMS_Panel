import { formatDate } from './date';

export type ChartRange = '7days' | '30days' | 'all';

/** Daily earning totals, oldest first, for commissions inside the chosen range. */
export function buildEarningsChart(
  commissions: { amount: number | string; created_at: string }[],
  range: ChartRange,
  now = new Date(),
) {
  // Start of the first day, so "7 days" is today plus the six before it.
  const days = range === '7days' ? 7 : 30;
  const from = range === 'all' ? -Infinity : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime();
  const totals = new Map<string, number>();
  [...commissions]
    .filter(c => new Date(c.created_at).getTime() >= from)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .forEach(c => {
      const day = formatDate(new Date(c.created_at));
      totals.set(day, (totals.get(day) ?? 0) + Number(c.amount));
    });
  return [...totals].map(([date, earnings]) => ({ date, earnings, referrals: 0 }));
}
