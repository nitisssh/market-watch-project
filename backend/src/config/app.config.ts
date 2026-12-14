import { Global, Module } from '@nestjs/common';

export interface AppConfig {
  port: number;
  stockCount: number;
  tickIntervalMs: number;
  updateProbability: number;
  volatility: number;
  simulatorEnabled: boolean;
  maxSymbolsPerClient: number;
  maxConnections: number;
  maxBufferedBytes: number;
  heartbeatIntervalMs: number;
  /** Master switch for every limit below. */
  rateLimitEnabled: boolean;
  /** Reverse proxies in front of this server (0 = none); see clientIp(). */
  trustedProxyHops: number;
  /** REST: requests allowed per IP per window. */
  httpRateLimit: number;
  httpRateWindowMs: number;
  /** WebSocket: frames a connection may send in a burst / sustained per second. */
  wsMessageBurst: number;
  wsMessagesPerSecond: number;
  /** WebSocket: rejected frames tolerated before the connection is closed. */
  wsMaxViolations: number;
  /** WebSocket: new connections allowed per IP per window. */
  wsConnectLimit: number;
  wsConnectWindowMs: number;
  /** WebSocket: simultaneous connections per IP (0 = unlimited). */
  maxConnectionsPerIp: number;
  redisUrl?: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

function num(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Invalid ${name}="${raw}" (expected a number between ${min} and ${max})`);
  }
  return value;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return !['false', '0', 'no', 'off'].includes(raw.trim().toLowerCase());
}

export function loadConfig(): AppConfig {
  return {
    port: num('PORT', 3000, 1, 65535),
    stockCount: Math.floor(num('STOCK_COUNT', 50, 1, 100_000)),
    tickIntervalMs: Math.floor(num('TICK_INTERVAL_MS', 1000, 20, 3_600_000)),
    updateProbability: num('UPDATE_PROBABILITY', 0.6, 0, 1),
    volatility: num('VOLATILITY', 0.0015, 0, 0.2),
    simulatorEnabled: bool('SIMULATOR_ENABLED', true),
    maxSymbolsPerClient: Math.floor(num('MAX_SYMBOLS_PER_CLIENT', 500, 1, 100_000)),
    maxConnections: Math.floor(num('MAX_CONNECTIONS', 0, 0, 10_000_000)),
    maxBufferedBytes: Math.floor(num('MAX_BUFFERED_BYTES', 1_048_576, 1024, 1_073_741_824)),
    heartbeatIntervalMs: Math.floor(num('HEARTBEAT_INTERVAL_MS', 30_000, 1000, 3_600_000)),
    rateLimitEnabled: bool('RATE_LIMIT_ENABLED', true),
    trustedProxyHops: Math.floor(num('TRUSTED_PROXY_HOPS', 0, 0, 10)),
    httpRateLimit: Math.floor(num('HTTP_RATE_LIMIT', 120, 1, 1_000_000)),
    httpRateWindowMs: Math.floor(num('HTTP_RATE_WINDOW_MS', 60_000, 1000, 3_600_000)),
    wsMessageBurst: Math.floor(num('WS_MESSAGE_BURST', 20, 1, 100_000)),
    wsMessagesPerSecond: num('WS_MESSAGES_PER_SECOND', 10, 0.1, 100_000),
    wsMaxViolations: Math.floor(num('WS_MAX_VIOLATIONS', 50, 1, 1_000_000)),
    wsConnectLimit: Math.floor(num('WS_CONNECT_LIMIT', 200, 1, 1_000_000)),
    wsConnectWindowMs: Math.floor(num('WS_CONNECT_WINDOW_MS', 10_000, 1000, 3_600_000)),
    maxConnectionsPerIp: Math.floor(num('MAX_CONNECTIONS_PER_IP', 200, 0, 10_000_000)),
    redisUrl: process.env.REDIS_URL?.trim() || undefined,
  };
}

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: loadConfig }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
