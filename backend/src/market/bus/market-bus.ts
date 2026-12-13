import { Quote, TickBatch } from '../domain/quote';

export const MARKET_BUS = Symbol('MARKET_BUS');

export type TickHandler = (batch: TickBatch) => void;

export interface MarketBus {
  publish(batch: TickBatch): void;
  subscribe(handler: TickHandler): void;
  storeQuotes(quotes: Quote[]): void;
  loadQuotes(): Promise<Quote[]>;
  close(): Promise<void>;
}
