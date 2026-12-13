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

export type QuoteDelta = Pick<Quote, 'symbol'> & Partial<Omit<Quote, 'symbol'>>;

export interface TickBatch {
  ts: number;
  quotes: QuoteDelta[];
}

export interface SeedStock extends Stock {
  quote: Quote;
  prevClose: number;
}
