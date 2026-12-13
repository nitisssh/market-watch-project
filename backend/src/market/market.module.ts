import { Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { InMemoryMarketBus } from './bus/in-memory-market-bus';
import { MARKET_BUS, MarketBus } from './bus/market-bus';
import { RedisMarketBus } from './bus/redis-market-bus';
import { StockCatalog } from './domain/stock-catalog';
import { QuotesController } from './http/quotes.controller';
import { StocksController } from './http/stocks.controller';
import { QuoteCacheService } from './quotes/quote-cache.service';
import { MarketGateway } from './realtime/market.gateway';
import { SubscriptionRegistry } from './realtime/subscription-registry';
import { MarketSimulatorService } from './simulator/market-simulator.service';

@Module({
  controllers: [StocksController, QuotesController],
  providers: [
    {
      provide: MARKET_BUS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): MarketBus => {
        const logger = new Logger('MarketBus');
        if (config.redisUrl) {
          logger.log('Using Redis bus (multi-instance mode)');
          return new RedisMarketBus(config.redisUrl);
        }
        logger.log('Using in-memory bus (single-process mode)');
        return new InMemoryMarketBus();
      },
    },
    StockCatalog,
    QuoteCacheService,
    SubscriptionRegistry,
    MarketSimulatorService,
    MarketGateway,
  ],
  exports: [SubscriptionRegistry, StockCatalog],
})
export class MarketModule implements OnApplicationShutdown {
  constructor(@Inject(MARKET_BUS) private readonly bus: MarketBus) {}

  async onApplicationShutdown(): Promise<void> {
    await this.bus.close();
  }
}
