import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { HttpRateLimitGuard } from './common/rate-limit/http-rate-limit.guard';
import { AppConfigModule } from './config/app.config';
import { HealthController } from './health/health.controller';
import { MarketModule } from './market/market.module';

@Module({
  imports: [AppConfigModule, MarketModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: HttpRateLimitGuard }],
})
export class AppModule {}
