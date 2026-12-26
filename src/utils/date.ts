/**
 * Centralized date formatting utilities.
 * Ensures consistent DD/MM/YYYY formatting across the entire website.
 */

export function formatDate(val: string | number | Date | null | undefined, fallback = '—'): string {
  if (!val) return fallback;

  if (typeof val === 'string') {
    const trimmed = val.trim();
    // Already DD/MM/YYYY: Date() would read it as MM/DD/YYYY and swap day and month.
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
    // Fast path for YYYY-MM-DD to avoid timezone shifting
    const matchYMD = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
    if (matchYMD && !trimmed.includes('T')) {
      const [, y, m, d] = matchYMD;
      return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    }
  }

  const d = val instanceof Date ? val : new Date(val);
  if (isNaN(d.getTime())) return typeof val === 'string' && val.length > 0 ? val : fallback;

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Typed DD/MM/YYYY (or DDMMYYYY) to YYYY-MM-DD; '' when incomplete or not a real date. */
export function parseDateInput(text: string): string {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim()) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(text.trim());
  if (!m) return '';
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : '';
}

export function formatDateTime(val: string | number | Date | null | undefined, fallback = '—'): string {
  if (!val) return fallback;
  const d = val instanceof Date ? val : new Date(val);
  if (isNaN(d.getTime())) return typeof val === 'string' && val.length > 0 ? val : fallback;

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${day}/${month}/${year}, ${time}`;
}

