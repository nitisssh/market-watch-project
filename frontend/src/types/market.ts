export interface Stock {
  symbol: string;
  company: string;
}

export interface Quote {
  symbol: string;
  ltp: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  high52w: number;
  low52w: number;
}

export type QuoteField = Exclude<keyof Quote, 'symbol'>;

export const QUOTE_FIELDS: readonly QuoteField[] = [
  'ltp',
  'changePct',
  'dayHigh',
  'dayLow',
  'volume',
  'high52w',
  'low52w',
];

export type QuoteDelta = Pick<Quote, 'symbol'> & Partial<Omit<Quote, 'symbol'>>;

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export type ServerMessage =
  | { event: 'ready'; data: { tickIntervalMs: number; maxSymbols: number } }
  | { event: 'snapshot'; data: { ts: number; quotes: Quote[]; rejected: string[] } }
  | { event: 'tick'; data: { ts: number; quotes: QuoteDelta[] } }
  | { event: 'unsubscribed'; data: { symbols: string[] } }
  | { event: 'error'; data: { code: string; message: string; retryAfterMs?: number } };
