import { WebSocket } from 'ws';

interface Args {
  clients: number;
  duration: number;
  url: string;
  api: string;
  minSymbols: number;
  maxSymbols: number;
}

function parseArgs(): Args {
  const raw = new Map<string, string>();
  for (const arg of process.argv.slice(2)) {
    const match = /^--([^=]+)=(.*)$/.exec(arg);
    if (match) raw.set(match[1], match[2]);
  }
  const api = raw.get('api') ?? 'http://localhost:3000';
  return {
    clients: Number(raw.get('clients') ?? 50),
    duration: Number(raw.get('duration') ?? 10),
    api,
    url: raw.get('url') ?? `${api.replace(/^http/, 'ws')}/ws`,
    minSymbols: Number(raw.get('min') ?? 5),
    maxSymbols: Number(raw.get('max') ?? 15),
  };
}

interface ClientStats {
  connected: boolean;
  snapshot: boolean;
  ticks: number;
  quotes: number;
  bytes: number;
  leaks: number;
  latencies: number[];
}

async function fetchSymbols(api: string): Promise<string[]> {
  const symbols: string[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${api}/api/v1/stocks?page=${page}&limit=1000`);
    if (!res.ok) throw new Error(`GET /api/v1/stocks -> ${res.status}`);
    const body = (await res.json()) as { data: { symbol: string }[]; meta: { totalPages: number } };
    symbols.push(...body.data.map((s) => s.symbol));
    if (page >= body.meta.totalPages) break;
  }
  return symbols;
}

function pick(all: string[], count: number): string[] {
  const chosen = new Set<string>();
  while (chosen.size < Math.min(count, all.length)) chosen.add(all[Math.floor(Math.random() * all.length)]);
  return [...chosen];
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

async function main(): Promise<void> {
  const args = parseArgs();
  const symbols = await fetchSymbols(args.api);
  console.log(`Catalog: ${symbols.length} stocks | clients: ${args.clients} | duration: ${args.duration}s | ${args.url}`);

  const stats: ClientStats[] = [];
  const sockets: WebSocket[] = [];

  for (let i = 0; i < args.clients; i++) {
    const mine = new Set(pick(symbols, args.minSymbols + Math.floor(Math.random() * (args.maxSymbols - args.minSymbols + 1))));
    const s: ClientStats = { connected: false, snapshot: false, ticks: 0, quotes: 0, bytes: 0, leaks: 0, latencies: [] };
    stats.push(s);

    const ws = new WebSocket(args.url, { perMessageDeflate: false });
    sockets.push(ws);
    ws.on('open', () => {
      s.connected = true;
      ws.send(JSON.stringify({ event: 'subscribe', data: { symbols: [...mine] } }));
    });
    ws.on('message', (raw: Buffer) => {
      const now = Date.now();
      s.bytes += raw.length;
      const msg = JSON.parse(raw.toString()) as { event: string; data: { ts: number; quotes?: { symbol: string }[] } };
      if (msg.event === 'snapshot') s.snapshot = true;
      if (msg.event !== 'tick' && msg.event !== 'snapshot') return;
      for (const q of msg.data.quotes ?? []) if (!mine.has(q.symbol)) s.leaks++;
      if (msg.event === 'tick') {
        s.ticks++;
        s.quotes += msg.data.quotes?.length ?? 0;
        s.latencies.push(now - msg.data.ts);
      }
    });
    ws.on('error', () => undefined);
    if (i % 100 === 99) await new Promise((r) => setTimeout(r, 50));
  }

  await new Promise((r) => setTimeout(r, args.duration * 1000));
  for (const ws of sockets) ws.close();

  const connected = stats.filter((s) => s.connected).length;
  const withSnapshot = stats.filter((s) => s.snapshot).length;
  const withTicks = stats.filter((s) => s.ticks > 0).length;
  const leaks = stats.reduce((n, s) => n + s.leaks, 0);
  const ticks = stats.reduce((n, s) => n + s.ticks, 0);
  const quotes = stats.reduce((n, s) => n + s.quotes, 0);
  const bytes = stats.reduce((n, s) => n + s.bytes, 0);
  const latencies = stats.flatMap((s) => s.latencies).sort((a, b) => a - b);

  console.log('');
  console.log(`Connected            ${connected}/${args.clients}`);
  console.log(`Got snapshot         ${withSnapshot}/${args.clients}`);
  console.log(`Receiving ticks      ${withTicks}/${args.clients}`);
  console.log(`Tick frames          ${ticks} (${(ticks / args.duration).toFixed(0)}/s)`);
  console.log(`Quote updates        ${quotes} (${(quotes / args.duration).toFixed(0)}/s)`);
  console.log(`Data received        ${(bytes / 1024).toFixed(0)} KiB`);
  console.log(`Latency ms (same host) p50=${percentile(latencies, 50)} p95=${percentile(latencies, 95)} p99=${percentile(latencies, 99)} max=${latencies[latencies.length - 1] ?? 0}`);
  console.log(`Isolation violations ${leaks}`);

  const pass = connected === args.clients && withSnapshot === args.clients && withTicks === args.clients && leaks === 0;
  console.log(`\nRESULT: ${pass ? 'PASS' : 'FAIL'}`);
  process.exit(pass ? 0 : 1);
}

main().catch((e) => {
  console.error(`Load test failed: ${(e as Error).message}`);
  console.error('Is the backend running? (npm run start:dev in ./backend)');
  process.exit(1);
});
