import { Inject, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Subscription } from 'rxjs';
import { WebSocket } from 'ws';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { TickBatch } from '../domain/quote';
import { StockCatalog } from '../domain/stock-catalog';
import { QuoteCacheService } from '../quotes/quote-cache.service';
import { SubscriptionRegistry } from './subscription-registry';
import {
  ClientEvent,
  ErrorMessage,
  parseSymbols,
  ServerEvent,
  SnapshotMessage,
  UnsubscribedMessage,
} from './ws-protocol';

@WebSocketGateway({ path: '/ws', perMessageDeflate: false, maxPayload: 256 * 1024 })
export class MarketGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketGateway.name);
  private readonly alive = new WeakSet<WebSocket>();
  private readonly lagging = new Set<WebSocket>();
  private updates?: Subscription;
  private heartbeat?: NodeJS.Timeout;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly registry: SubscriptionRegistry<WebSocket>,
    private readonly cache: QuoteCacheService,
    private readonly catalog: StockCatalog,
  ) {}

  onModuleInit(): void {
    this.updates = this.cache.updates$.subscribe((batch) => this.fanOut(batch));
    this.heartbeat = setInterval(() => this.checkHeartbeats(), this.config.heartbeatIntervalMs);
  }

  onModuleDestroy(): void {
    this.updates?.unsubscribe();
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const client of this.registry.clients()) client.close(1001, 'Server shutting down');
  }

  handleConnection(client: WebSocket): void {
    const { maxConnections } = this.config;
    if (maxConnections > 0 && this.registry.clientCount >= maxConnections) {
      client.close(1013, 'Server at capacity');
      return;
    }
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
  }

  @SubscribeMessage(ClientEvent.Subscribe)
  onSubscribe(@ConnectedSocket() client: WebSocket, @MessageBody() body: unknown): SnapshotMessage | ErrorMessage {
    const symbols = parseSymbols(body);
    if (!symbols) return this.error('BAD_REQUEST', 'Expected { symbols: string[] }');

    const current = this.registry.symbolsOf(client);
    if (!current) return this.error('NOT_CONNECTED', 'Connection is not registered');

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
  onUnsubscribe(@ConnectedSocket() client: WebSocket, @MessageBody() body: unknown): UnsubscribedMessage | ErrorMessage {
    const symbols = parseSymbols(body);
    if (!symbols) return this.error('BAD_REQUEST', 'Expected { symbols: string[] }');
    return { event: ServerEvent.Unsubscribed, data: { symbols: this.registry.unsubscribe(client, symbols) } };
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
