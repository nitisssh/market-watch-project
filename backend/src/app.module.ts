import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app.config';
import { HealthController } from './health/health.controller';
import { MarketModule } from './market/market.module';

@Module({
  imports: [AppConfigModule, MarketModule],
  controllers: [HealthController],
})
export class AppModule {}
