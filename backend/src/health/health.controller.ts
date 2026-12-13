import { Controller, Get, Inject } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { StockCatalog } from '../market/domain/stock-catalog';
import { SubscriptionRegistry } from '../market/realtime/subscription-registry';

@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly registry: SubscriptionRegistry,
    private readonly catalog: StockCatalog,
  ) {}

  @Get()
  check() {
    const memory = process.memoryUsage();
    return {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      mode: this.config.redisUrl ? 'redis' : 'in-memory',
      simulator: this.config.simulatorEnabled,
      stocks: this.catalog.all().length,
      tickIntervalMs: this.config.tickIntervalMs,
      connections: this.registry.clientCount,
      subscriptions: this.registry.subscriptionCount,
      watchedSymbols: this.registry.watchedSymbolCount,
      memoryMb: { rss: Math.round(memory.rss / 1048576), heapUsed: Math.round(memory.heapUsed / 1048576) },
    };
  }
}
