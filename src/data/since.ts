const DAY = 24 * 60 * 60 * 1000;

/**
 * How long ago an ISO date (YYYY-MM-DD) was, in words: "today", "yesterday", "5 days ago",
 * "3 weeks ago", "4 months ago", "2 years ago". Null for a date in the future or one that
 * cannot be read, so the view shows only the date itself.
 */
export function timeSince(iso: string, now: Date = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const then = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today - then) / DAY);
  if (Number.isNaN(days) || days < 0) return null;
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return plural(Math.floor(days / 7), 'week');
  if (days < 365) return plural(Math.floor(days / 30.44), 'month');
  return plural(Math.floor(days / 365.25), 'year');
}

function plural(n: number, unit: string): string {
  return n === 1 ? `a ${unit} ago` : `${n} ${unit}s ago`;
}
