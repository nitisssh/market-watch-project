import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { MARKET_BUS, MarketBus } from '../bus/market-bus';
import { Quote, QuoteDelta } from '../domain/quote';
import { round2, roundToTick, StockCatalog, TICK_SIZE } from '../domain/stock-catalog';

interface Instrument {
  quote: Quote;
  prevClose: number;
}

const CIRCUIT = 0.1;

@Injectable()
export class MarketSimulatorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MarketSimulatorService.name);
  private readonly instruments: Instrument[] = [];
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MARKET_BUS) private readonly bus: MarketBus,
    private readonly catalog: StockCatalog,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.simulatorEnabled) {
      this.logger.log('Simulator disabled on this instance (gateway-only mode)');
      return;
    }
    for (const seed of this.catalog.seedData()) {
      this.instruments.push({ quote: { ...seed.quote }, prevClose: seed.prevClose });
    }
    const opening = this.instruments.map((i) => i.quote);
    this.bus.storeQuotes(opening);
    this.bus.publish({ ts: Date.now(), quotes: opening.map((q) => ({ ...q })) });

    this.timer = setInterval(() => this.tick(), this.config.tickIntervalMs);
    this.logger.log(`Simulating ${this.instruments.length} stocks every ${this.config.tickIntervalMs} ms`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private tick(): void {
    const { updateProbability, volatility } = this.config;
    const deltas: QuoteDelta[] = [];
    const changed: Quote[] = [];

    for (const instrument of this.instruments) {
      if (Math.random() >= updateProbability) continue;
      const delta = this.move(instrument, volatility);
      if (delta) {
        deltas.push(delta);
        changed.push(instrument.quote);
      }
    }

    if (deltas.length === 0) return;
    this.bus.publish({ ts: Date.now(), quotes: deltas });
    this.bus.storeQuotes(changed);
  }

  private move({ quote, prevClose }: Instrument, volatility: number): QuoteDelta | null {
    const drift = (Math.random() * 2 - 1) * volatility;
    let next = roundToTick(quote.ltp * (1 + drift));
    if (next === quote.ltp) next = roundToTick(quote.ltp + (drift >= 0 ? TICK_SIZE : -TICK_SIZE));

    const upper = roundToTick(prevClose * (1 + CIRCUIT));
    const lower = roundToTick(prevClose * (1 - CIRCUIT));
    next = Math.min(upper, Math.max(lower, next));
    if (next === quote.ltp || next <= 0) return null;

    const delta: QuoteDelta = { symbol: quote.symbol, ltp: next };
    quote.ltp = next;

    const changePct = round2(((next - prevClose) / prevClose) * 100);
    if (changePct !== quote.changePct) delta.changePct = quote.changePct = changePct;
    if (next > quote.dayHigh) delta.dayHigh = quote.dayHigh = next;
    if (next < quote.dayLow) delta.dayLow = quote.dayLow = next;
    if (next > quote.high52w) delta.high52w = quote.high52w = next;
    if (next < quote.low52w) delta.low52w = quote.low52w = next;

    quote.volume += 100 + Math.floor(Math.random() * 4900);
    delta.volume = quote.volume;
    return delta;
  }
}
