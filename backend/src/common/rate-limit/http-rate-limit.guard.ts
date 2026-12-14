import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  OnModuleDestroy,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { clientIp } from './client-ip';
import { KeyedRateLimiter } from './token-bucket';

const SKIP_RATE_LIMIT = 'rate-limit:skip';

/** Exempts a controller or handler from the HTTP rate limit (e.g. health probes). */
export const SkipRateLimit = (): MethodDecorator & ClassDecorator => SetMetadata(SKIP_RATE_LIMIT, true);

/**
 * Global per-IP rate limit for the REST API (token bucket).
 * Responds 429 with Retry-After once a client exceeds HTTP_RATE_LIMIT requests
 * per HTTP_RATE_WINDOW_MS. WebSocket traffic is limited in MarketGateway.
 */
@Injectable()
export class HttpRateLimitGuard implements CanActivate, OnModuleDestroy {
  private readonly limiter: KeyedRateLimiter;
  private readonly sweeper: NodeJS.Timeout;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly reflector: Reflector,
  ) {
    this.limiter = new KeyedRateLimiter(config.httpRateLimit, config.httpRateWindowMs);
    this.sweeper = setInterval(() => this.limiter.sweep(), config.httpRateWindowMs);
    this.sweeper.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.config.rateLimitEnabled || context.getType() !== 'http') return true;
    if (this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT, [context.getHandler(), context.getClass()])) {
      return true;
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const decision = this.limiter.take(clientIp(req, this.config.trustedProxyHops));
    res.setHeader('X-RateLimit-Limit', this.limiter.limit);
    res.setHeader('X-RateLimit-Remaining', decision.remaining);
    if (decision.allowed) return true;

    const retryAfterSeconds = Math.max(1, Math.ceil(decision.retryAfterMs / 1000));
    res.setHeader('Retry-After', retryAfterSeconds);
    throw new HttpException(
      `Too many requests. Retry in ${retryAfterSeconds} s.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
