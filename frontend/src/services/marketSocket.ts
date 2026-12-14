import { WS_URL } from '../config';
import { connectionStatusStore, lastUpdateStore } from '../store/feedStore';
import { quoteStore } from '../store/quoteStore';
import type { QuoteDelta, ServerMessage } from '../types/market';

const BACKOFF_BASE_MS = 500;
const BACKOFF_MAX_MS = 10_000;

export class MarketSocket {
  private ws: WebSocket | null = null;
  private desired = new Set<string>();
  private acknowledged = new Set<string>();
  private attempts = 0;
  private reconnectTimer: number | undefined;
  private disposed = false;

  private pending = new Map<string, QuoteDelta>();
  private pendingTs = 0;
  private frame = 0;

  connect(): void {
    if (this.disposed) return;
    window.clearTimeout(this.reconnectTimer);
    connectionStatusStore.set(this.attempts === 0 ? 'connecting' : 'reconnecting');

    const ws = new WebSocket(WS_URL);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.attempts = 0;
      this.acknowledged = new Set();
      connectionStatusStore.set('live');
      this.sync();
    };
    ws.onmessage = (event) => {
      if (this.ws === ws && typeof event.data === 'string') this.handle(event.data);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  setSymbols(symbols: readonly string[]): void {
    this.desired = new Set(symbols);
    this.sync();
  }

  refresh(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      if (this.desired.size > 0) this.send('subscribe', [...this.desired]);
    } else if (this.ws?.readyState !== WebSocket.CONNECTING) {
      this.attempts = 0;
      this.connect();
    }
  }

  dispose(): void {
    this.disposed = true;
    window.clearTimeout(this.reconnectTimer);
    cancelAnimationFrame(this.frame);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  private sync(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const add: string[] = [];
    const remove: string[] = [];
    for (const s of this.desired) if (!this.acknowledged.has(s)) add.push(s);
    for (const s of this.acknowledged) if (!this.desired.has(s)) remove.push(s);

    if (remove.length > 0) {
      this.send('unsubscribe', remove);
      for (const s of remove) {
        this.acknowledged.delete(s);
        this.pending.delete(s);
      }
      quoteStore.evict(remove);
    }
    if (add.length > 0) {
      this.send('subscribe', add);
      for (const s of add) this.acknowledged.add(s);
    }
  }

  private send(event: 'subscribe' | 'unsubscribe', symbols: string[]): void {
    this.ws?.send(JSON.stringify({ event, data: { symbols } }));
  }

  private handle(raw: string): void {
    let message: ServerMessage;
    try {
      message = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }
    switch (message.event) {
      case 'snapshot':
      case 'tick':
        this.enqueue(message.data.quotes, message.data.ts);
        break;
      case 'error':
        console.warn(`[market] ${message.data.code}: ${message.data.message}`);
        // The server dropped one of our subscribe/unsubscribe frames, so its
        // view of this connection no longer matches `acknowledged`. Reconnecting
        // (with backoff) starts from a clean slate and re-sends the full set.
        if (message.data.code === 'RATE_LIMITED') this.ws?.close();
        break;
      default:
        break;
    }
  }

  private enqueue(quotes: readonly QuoteDelta[], ts: number): void {
    for (const delta of quotes) {
      if (!this.desired.has(delta.symbol)) continue;
      const queued = this.pending.get(delta.symbol);
      this.pending.set(delta.symbol, queued ? { ...queued, ...delta } : delta);
    }
    this.pendingTs = Math.max(this.pendingTs, ts);
    if (!this.frame) this.frame = requestAnimationFrame(this.flush);
  }

  private flush = (): void => {
    this.frame = 0;
    if (this.pending.size === 0) return;
    const batch = [...this.pending.values()];
    this.pending = new Map();
    quoteStore.apply(batch);
    lastUpdateStore.set(this.pendingTs);
  };

  private scheduleReconnect(): void {
    if (this.disposed) return;
    connectionStatusStore.set(this.attempts >= 3 ? 'offline' : 'reconnecting');
    const delay = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** this.attempts) * (0.75 + Math.random() * 0.5);
    this.attempts++;
    this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
  }
}
