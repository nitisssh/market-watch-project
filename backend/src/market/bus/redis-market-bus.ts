import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { Quote, TickBatch } from '../domain/quote';
import { MarketBus, TickHandler } from './market-bus';

const TICK_CHANNEL = 'market:ticks';
const QUOTES_HASH = 'market:quotes';

export class RedisMarketBus implements MarketBus {
  private readonly logger = new Logger(RedisMarketBus.name);
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly handlers: TickHandler[] = [];

  constructor(url: string) {
    this.pub = new Redis(url);
    this.sub = new Redis(url);
    this.pub.on('error', (e) => this.logger.error(`publisher: ${e.message}`));
    this.sub.on('error', (e) => this.logger.error(`subscriber: ${e.message}`));

    this.sub.subscribe(TICK_CHANNEL).catch((e: Error) => this.logger.error(`subscribe failed: ${e.message}`));
    this.sub.on('message', (_channel, payload) => {
      let batch: TickBatch;
      try {
        batch = JSON.parse(payload) as TickBatch;
      } catch {
        return;
      }
      for (const handler of this.handlers) handler(batch);
    });
  }

  publish(batch: TickBatch): void {
    this.pub.publish(TICK_CHANNEL, JSON.stringify(batch)).catch(() => undefined);
  }

  subscribe(handler: TickHandler): void {
    this.handlers.push(handler);
  }

  storeQuotes(quotes: Quote[]): void {
    if (quotes.length === 0) return;
    const pipeline = this.pub.pipeline();
    for (const quote of quotes) pipeline.hset(QUOTES_HASH, quote.symbol, JSON.stringify(quote));
    pipeline.exec().catch(() => undefined);
  }

  async loadQuotes(): Promise<Quote[]> {
    const raw = await this.pub.hvals(QUOTES_HASH);
    return raw.map((json) => JSON.parse(json) as Quote);
  }

  async close(): Promise<void> {
    this.handlers.length = 0;
    await Promise.allSettled([this.pub.quit(), this.sub.quit()]);
  }
}
