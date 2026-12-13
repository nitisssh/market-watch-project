import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { MARKET_BUS, MarketBus } from '../bus/market-bus';
import { Quote, TickBatch } from '../domain/quote';

@Injectable()
export class QuoteCacheService implements OnModuleInit {
  private readonly logger = new Logger(QuoteCacheService.name);
  private readonly quotes = new Map<string, Quote>();
  private readonly updates = new Subject<TickBatch>();

  constructor(@Inject(MARKET_BUS) private readonly bus: MarketBus) {}

  async onModuleInit(): Promise<void> {
    this.bus.subscribe((batch) => this.apply(batch));
    try {
      for (const quote of await this.bus.loadQuotes()) {
        if (!this.quotes.has(quote.symbol)) this.quotes.set(quote.symbol, quote);
      }
    } catch (e) {
      this.logger.warn(`Could not load persisted quotes: ${(e as Error).message}`);
    }
  }

  get updates$(): Observable<TickBatch> {
    return this.updates.asObservable();
  }

  get(symbol: string): Quote | undefined {
    return this.quotes.get(symbol);
  }

  getMany(symbols: Iterable<string>): Quote[] {
    const out: Quote[] = [];
    for (const symbol of symbols) {
      const quote = this.quotes.get(symbol);
      if (quote) out.push(quote);
    }
    return out;
  }

  private apply(batch: TickBatch): void {
    for (const delta of batch.quotes) {
      const current = this.quotes.get(delta.symbol);
      if (current) Object.assign(current, delta);
      else this.quotes.set(delta.symbol, { ...(delta as Quote) });
    }
    this.updates.next(batch);
  }
}
