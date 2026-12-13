import { Quote, QuoteDelta } from '../domain/quote';

export const ClientEvent = { Subscribe: 'subscribe', Unsubscribe: 'unsubscribe' } as const;
export const ServerEvent = {
  Ready: 'ready',
  Snapshot: 'snapshot',
  Tick: 'tick',
  Unsubscribed: 'unsubscribed',
  Error: 'error',
} as const;

export interface Envelope<E extends string, D> {
  event: E;
  data: D;
}

export type SnapshotMessage = Envelope<'snapshot', { ts: number; quotes: Quote[]; rejected: string[] }>;
export type TickMessage = Envelope<'tick', { ts: number; quotes: QuoteDelta[] }>;
export type UnsubscribedMessage = Envelope<'unsubscribed', { symbols: string[] }>;
export type ErrorMessage = Envelope<'error', { code: string; message: string }>;

const MAX_SYMBOLS_PER_MESSAGE = 5000;

export function parseSymbols(body: unknown): string[] | null {
  if (!body || typeof body !== 'object') return null;
  const symbols = (body as { symbols?: unknown }).symbols;
  if (!Array.isArray(symbols) || symbols.length > MAX_SYMBOLS_PER_MESSAGE) return null;
  const unique = new Set<string>();
  for (const s of symbols) {
    if (typeof s !== 'string' || s.length === 0 || s.length > 32) return null;
    unique.add(s.toUpperCase());
  }
  return [...unique];
}
