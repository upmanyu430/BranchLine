export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat().format(n);
}

export function formatCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) {
    const k = abs / 1_000;
    if (k >= 999.95) return `${sign}1M`;
    return `${sign}${k.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return formatNumber(n);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  const rule = new Intl.PluralRules().select(count);
  return rule === 'one' ? singular : plural;
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  const diffSec = Math.round((ts - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) return diffSec < 0 ? 'just now' : 'in a moment';
  if (absSec < 3600) {
    return rtf.format(Math.round(diffSec / 60), 'minute');
  }
  if (absSec < 86400) {
    return rtf.format(Math.round(diffSec / 3600), 'hour');
  }
  const diffDays = Math.round(diffSec / 86400);
  if (Math.abs(diffDays) < 30) {
    return rtf.format(diffDays, 'day');
  }
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) {
    return rtf.format(diffMonths, 'month');
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ts));
}

export function formatResetTime(timestampMs: number | null | undefined): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 'shortly';
  const diffSec = Math.round((timestampMs - Date.now()) / 1000);
  if (diffSec <= 30) return 'shortly';
  if (diffSec < 60) return `in ${diffSec}s`;
  const diffMin = Math.ceil(diffSec / 60);
  if (diffMin < 60) return `in ${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `in ${diffHr}h`;
  return `in ${Math.round(diffHr / 24)}d`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const rounded = Math.round(seconds);
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 48) return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${formatNumber(days)}d ${remHrs}h` : `${formatNumber(days)}d`;
}

export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${hours.toFixed(1).replace(/\.0$/, '')}h`;
  return `${(hours / 24).toFixed(1).replace(/\.0$/, '')}d`;
}

export function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178C6',
  JavaScript: '#EAB308',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#DEA584',
  CSS: '#6366F1',
  HTML: '#E34C26',
  Shell: '#16A34A',
  Java: '#B07219',
  'C++': '#F34B7D',
  C: '#64748B',
  Ruby: '#CC342D',
  Vue: '#41B883',
  Svelte: '#FF3E00',
  MDX: '#2563EB',
  SCSS: '#C6538C',
};

export function languageColor(lang: string | null | undefined): string {
  if (!lang) return '#64748B';
  return LANGUAGE_COLORS[lang] || '#64748B';
}
