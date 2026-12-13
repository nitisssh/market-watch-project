const priceFormat = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

export const EMPTY = '—';

export const formatPrice = (value: number | undefined): string =>
  value === undefined ? EMPTY : `₹${priceFormat.format(value)}`;

export const formatChange = (value: number | undefined): string =>
  value === undefined ? EMPTY : `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;

export function formatVolume(value: number | undefined): string {
  if (value === undefined) return EMPTY;
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return String(value);
}

export const formatTimestamp = (ms: number): string => `${dateFormat.format(ms)} ${timeFormat.format(ms)}`;
