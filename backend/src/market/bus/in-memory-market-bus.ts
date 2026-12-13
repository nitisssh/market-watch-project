import { Quote, TickBatch } from '../domain/quote';
import { MarketBus, TickHandler } from './market-bus';

export class InMemoryMarketBus implements MarketBus {
  private readonly handlers: TickHandler[] = [];

  publish(batch: TickBatch): void {
    for (const handler of this.handlers) handler(batch);
  }

  subscribe(handler: TickHandler): void {
    this.handlers.push(handler);
  }

  storeQuotes(_quotes: Quote[]): void {
  }

  async loadQuotes(): Promise<Quote[]> {
    return [];
  }

  async close(): Promise<void> {
    this.handlers.length = 0;
  }
}
