import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientIp } from '../common/rate-limit/client-ip';
import { SkipRateLimit } from '../common/rate-limit/http-rate-limit.guard';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { StockCatalog } from '../market/domain/stock-catalog';
import { SubscriptionRegistry } from '../market/realtime/subscription-registry';

@SkipRateLimit()
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly registry: SubscriptionRegistry,
    private readonly catalog: StockCatalog,
  ) {}

  @Get()
  check(@Req() req: Request) {
    const memory = process.memoryUsage();
    return {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      mode: this.config.redisUrl ? 'redis' : 'in-memory',
      simulator: this.config.simulatorEnabled,
      stocks: this.catalog.all().length,
      tickIntervalMs: this.config.tickIntervalMs,
      rateLimit: this.config.rateLimitEnabled,
      // The address this request is rate limited by. After deploying behind a
      // proxy it must be your own public IP; if not, adjust TRUSTED_PROXY_HOPS.
      clientIp: clientIp(req, this.config.trustedProxyHops),
      connections: this.registry.clientCount,
      subscriptions: this.registry.subscriptionCount,
      watchedSymbols: this.registry.watchedSymbolCount,
      memoryMb: { rss: Math.round(memory.rss / 1048576), heapUsed: Math.round(memory.heapUsed / 1048576) },
    };
  }
}
