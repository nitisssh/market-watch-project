import { Inject, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { IncomingMessage } from 'http';
import { Subscription } from 'rxjs';
import { WebSocket } from 'ws';
import { clientIp } from '../../common/rate-limit/client-ip';
import { KeyedRateLimiter, TokenBucket } from '../../common/rate-limit/token-bucket';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { TickBatch } from '../domain/quote';
import { StockCatalog } from '../domain/stock-catalog';
import { QuoteCacheService } from '../quotes/quote-cache.service';
import { SubscriptionRegistry } from './subscription-registry';
import {
  ClientEvent,
  CLOSE_POLICY_VIOLATION,
  ErrorCode,
  ErrorMessage,
  parseSymbols,
  ServerEvent,
  SnapshotMessage,
  UnsubscribedMessage,
} from './ws-protocol';

/** Per-connection rate-limit bookkeeping. */
interface ClientState {
  ip: string;
  bucket: TokenBucket;
  /** True while the frame currently being dispatched is over the limit. */
  throttled: boolean;
  violations: number;
  lastViolationAt: number;
  lastNoticeAt: number;
}

/** Violations are forgotten after this much good behaviour. */
const VIOLATION_RESET_MS = 10_000;
/** At most one RATE_LIMITED notice per connection per interval (no amplification). */
const NOTICE_INTERVAL_MS = 1_000;
/** Grace period for the close handshake before a kicked socket is destroyed. */
const KICK_GRACE_MS = 1_000;

@WebSocketGateway({ path: '/ws', perMessageDeflate: false, maxPayload: 256 * 1024 })
export class MarketGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketGateway.name);
  private readonly alive = new WeakSet<WebSocket>();
  private readonly lagging = new Set<WebSocket>();
  private readonly states = new WeakMap<WebSocket, ClientState>();
  private readonly connectionsByIp = new Map<string, number>();
  private readonly connectLimiter: KeyedRateLimiter;
  private updates?: Subscription;
  private heartbeat?: NodeJS.Timeout;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly registry: SubscriptionRegistry<WebSocket>,
    private readonly cache: QuoteCacheService,
    private readonly catalog: StockCatalog,
  ) {
    this.connectLimiter = new KeyedRateLimiter(config.wsConnectLimit, config.wsConnectWindowMs);
  }

  onModuleInit(): void {
    this.updates = this.cache.updates$.subscribe((batch) => this.fanOut(batch));
    this.heartbeat = setInterval(() => {
      this.checkHeartbeats();
      this.connectLimiter.sweep();
    }, this.config.heartbeatIntervalMs);
  }

  onModuleDestroy(): void {
    this.updates?.unsubscribe();
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const client of this.registry.clients()) client.close(1001, 'Server shutting down');
  }

  handleConnection(client: WebSocket, request?: IncomingMessage): void {
    const { maxConnections, maxConnectionsPerIp, rateLimitEnabled } = this.config;
    if (maxConnections > 0 && this.registry.clientCount >= maxConnections) {
      client.close(1013, 'Server at capacity');
      return;
    }

    const ip = clientIp(request, this.config.trustedProxyHops);
    if (rateLimitEnabled) {
      if (maxConnectionsPerIp > 0 && (this.connectionsByIp.get(ip) ?? 0) >= maxConnectionsPerIp) {
        client.close(CLOSE_POLICY_VIOLATION, 'Too many connections from this address');
        return;
      }
      if (!this.connectLimiter.take(ip).allowed) {
        client.close(CLOSE_POLICY_VIOLATION, 'Connection rate limit exceeded');
        return;
      }
    }

    this.states.set(client, {
      ip,
      bucket: new TokenBucket(this.config.wsMessageBurst, this.config.wsMessagesPerSecond / 1000),
      throttled: false,
      violations: 0,
      lastViolationAt: 0,
      lastNoticeAt: 0,
    });
    this.connectionsByIp.set(ip, (this.connectionsByIp.get(ip) ?? 0) + 1);
    // Registered here, i.e. before Nest attaches its own 'message' listener, so
    // every inbound frame (valid, malformed or unknown event) is metered before
    // the handlers below run for it.
    if (rateLimitEnabled) client.on('message', () => this.meter(client));

    this.registry.add(client);
    this.alive.add(client);
    client.on('pong', () => this.alive.add(client));
    client.on('error', () => client.terminate());
    this.send(
      client,
      JSON.stringify({
        event: ServerEvent.Ready,
        data: { tickIntervalMs: this.config.tickIntervalMs, maxSymbols: this.config.maxSymbolsPerClient },
      }),
    );
  }

  handleDisconnect(client: WebSocket): void {
    this.registry.remove(client);
    this.lagging.delete(client);

    // Connections rejected in handleConnection never got a state entry.
    const state = this.states.get(client);
    if (!state) return;
    this.states.delete(client);
    const remaining = (this.connectionsByIp.get(state.ip) ?? 1) - 1;
    if (remaining > 0) this.connectionsByIp.set(state.ip, remaining);
    else this.connectionsByIp.delete(state.ip);
  }

  @SubscribeMessage(ClientEvent.Subscribe)
  onSubscribe(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() body: unknown,
  ): SnapshotMessage | ErrorMessage | undefined {
    if (this.isThrottled(client)) return undefined; // meter() already answered
    const symbols = parseSymbols(body);
    if (!symbols) return this.error(ErrorCode.BadRequest, 'Expected { symbols: string[] }');

    const current = this.registry.symbolsOf(client);
    if (!current) return this.error(ErrorCode.NotConnected, 'Connection is not registered');

    const accepted: string[] = [];
    const rejected: string[] = [];
    let room = this.config.maxSymbolsPerClient - current.size;
    for (const symbol of symbols) {
      if (!this.catalog.has(symbol)) rejected.push(symbol);
      else if (current.has(symbol)) accepted.push(symbol);
      else if (room > 0) {
        accepted.push(symbol);
        room--;
      } else rejected.push(symbol);
    }

    this.registry.subscribe(client, accepted);
    return {
      event: ServerEvent.Snapshot,
      data: { ts: Date.now(), quotes: this.cache.getMany(accepted), rejected },
    };
  }

  @SubscribeMessage(ClientEvent.Unsubscribe)
  onUnsubscribe(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() body: unknown,
  ): UnsubscribedMessage | ErrorMessage | undefined {
    if (this.isThrottled(client)) return undefined; // meter() already answered
    const symbols = parseSymbols(body);
    if (!symbols) return this.error(ErrorCode.BadRequest, 'Expected { symbols: string[] }');
    return { event: ServerEvent.Unsubscribed, data: { symbols: this.registry.unsubscribe(client, symbols) } };
  }

  /**
   * Charges one token for an inbound frame. Frames over the limit are dropped
   * (the handlers check `throttled`), the client is told once per second when
   * it may retry, and a connection that keeps flooding is closed.
   */
  private meter(client: WebSocket): void {
    const state = this.states.get(client);
    if (!state) return;

    const now = Date.now();
    const decision = state.bucket.take(now);
    state.throttled = !decision.allowed;
    if (decision.allowed) return;

    if (now - state.lastViolationAt > VIOLATION_RESET_MS) state.violations = 0;
    state.lastViolationAt = now;
    state.violations++;

    if (state.violations >= this.config.wsMaxViolations) {
      if (client.readyState === WebSocket.OPEN) {
        this.logger.warn(`Closing ${state.ip}: message rate limit exceeded`);
        client.close(CLOSE_POLICY_VIOLATION, 'Message rate limit exceeded');
        setTimeout(() => client.terminate(), KICK_GRACE_MS).unref();
      }
      return;
    }

    if (now - state.lastNoticeAt >= NOTICE_INTERVAL_MS) {
      state.lastNoticeAt = now;
      const notice: ErrorMessage = {
        event: ServerEvent.Error,
        data: {
          code: ErrorCode.RateLimited,
          message: 'Too many messages, slow down',
          retryAfterMs: decision.retryAfterMs,
        },
      };
      this.send(client, JSON.stringify(notice));
    }
  }

  private isThrottled(client: WebSocket): boolean {
    return this.states.get(client)?.throttled === true;
  }

  private fanOut(batch: TickBatch): void {
    if (this.registry.clientCount === 0) return;

    const frames = new Map<WebSocket, string[]>();
    for (const delta of batch.quotes) {
      const watchers = this.registry.subscribersOf(delta.symbol);
      if (!watchers || watchers.size === 0) continue;
      const json = JSON.stringify(delta);
      for (const client of watchers) {
        const parts = frames.get(client);
        if (parts) parts.push(json);
        else frames.set(client, [json]);
      }
    }

    const head = `{"event":"${ServerEvent.Tick}","data":{"ts":${batch.ts},"quotes":[`;
    for (const [client, parts] of frames) {
      if (this.lagging.has(client)) continue;
      if (client.bufferedAmount > this.config.maxBufferedBytes) {
        this.lagging.add(client);
        continue;
      }
      this.send(client, `${head}${parts.join(',')}]}}`);
    }

    if (this.lagging.size > 0) this.recoverLagging();
  }

  private recoverLagging(): void {
    for (const client of this.lagging) {
      if (client.bufferedAmount > this.config.maxBufferedBytes / 2) continue;
      this.lagging.delete(client);
      const symbols = this.registry.symbolsOf(client);
      if (!symbols || symbols.size === 0) continue;
      const message: SnapshotMessage = {
        event: ServerEvent.Snapshot,
        data: { ts: Date.now(), quotes: this.cache.getMany(symbols), rejected: [] },
      };
      this.send(client, JSON.stringify(message));
    }
  }

  private checkHeartbeats(): void {
    for (const client of this.registry.clients()) {
      if (!this.alive.has(client)) {
        client.terminate();
        continue;
      }
      this.alive.delete(client);
      if (client.readyState === WebSocket.OPEN) client.ping();
    }
  }

  private send(client: WebSocket, payload: string): void {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  }

  private error(code: string, message: string): ErrorMessage {
    return { event: ServerEvent.Error, data: { code, message } };
  }
}
