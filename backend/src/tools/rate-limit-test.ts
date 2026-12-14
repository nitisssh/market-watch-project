import { WebSocket } from 'ws';

/**
 * Verifies the rate limits against a running backend with default settings:
 *   npm run rate-limit-test            (from ./backend, or the repo root)
 *   npm run rate-limit-test -- --api=http://localhost:3000
 */

const api = /^--api=(.*)$/.exec(process.argv.find((a) => a.startsWith('--api=')) ?? '')?.[1] ?? 'http://localhost:3000';
const wsUrl = `${api.replace(/^http/, 'ws')}/ws`;
const results: Array<[name: string, pass: boolean, detail: string]> = [];

async function httpFlood(): Promise<void> {
  const total = 400;
  const responses = await Promise.all(
    Array.from({ length: total }, () => fetch(`${api}/api/v1/stocks?limit=1`).then((r) => r)),
  );
  const ok = responses.filter((r) => r.status === 200).length;
  const limited = responses.filter((r) => r.status === 429);
  const retryAfter = limited[0]?.headers.get('retry-after') ?? null;
  results.push(['REST flood is cut off with 429', limited.length > 0 && ok > 0, `${ok} x 200, ${limited.length} x 429`]);
  results.push(['429 carries Retry-After', retryAfter !== null, `Retry-After: ${retryAfter}`]);

  const health = await Promise.all(Array.from({ length: 50 }, () => fetch(`${api}/api/v1/health`)));
  results.push(['Health probe is exempt', health.every((r) => r.status === 200), `${health.filter((r) => r.status === 200).length}/50 x 200`]);
}

function wsFlood(): Promise<void> {
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    let snapshots = 0;
    let notices = 0;
    let closeCode = 0;
    const sent = 2000;
    const done = setTimeout(() => ws.terminate(), 8000);

    ws.on('open', () => {
      for (let i = 0; i < sent; i++) ws.send(JSON.stringify({ event: 'subscribe', data: { symbols: ['TCS'] } }));
    });
    ws.on('message', (raw: Buffer) => {
      const msg = JSON.parse(raw.toString()) as { event: string; data: { code?: string } };
      if (msg.event === 'snapshot') snapshots++;
      if (msg.event === 'error' && msg.data.code === 'RATE_LIMITED') notices++;
    });
    ws.on('close', (code) => {
      closeCode = code;
      clearTimeout(done);
      results.push(['WS flood: only the burst is processed', snapshots > 0 && snapshots < 100, `${snapshots}/${sent} frames answered`]);
      results.push(['WS flood: client is told to slow down', notices >= 1 && notices <= 10, `${notices} RATE_LIMITED notice(s)`]);
      results.push(['WS flood: connection is closed (1008)', closeCode === 1008, `close code ${closeCode}`]);
      resolve();
    });
    ws.on('error', () => undefined);
  });
}

function wsPolite(): Promise<void> {
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    let snapshots = 0;
    let notices = 0;
    const sends = 15;
    ws.on('open', () => {
      let i = 0;
      const timer = setInterval(() => {
        ws.send(JSON.stringify({ event: 'subscribe', data: { symbols: ['INFY'] } }));
        if (++i === sends) {
          clearInterval(timer);
          setTimeout(() => ws.close(), 500);
        }
      }, 150);
    });
    ws.on('message', (raw: Buffer) => {
      const msg = JSON.parse(raw.toString()) as { event: string; data: { code?: string } };
      if (msg.event === 'snapshot') snapshots++;
      if (msg.event === 'error' && msg.data.code === 'RATE_LIMITED') notices++;
    });
    ws.on('close', () => {
      results.push(['WS normal use is unaffected', snapshots === sends && notices === 0, `${snapshots}/${sends} answered, ${notices} notices`]);
      resolve();
    });
    ws.on('error', () => undefined);
  });
}

function wsConnectionFlood(): Promise<void> {
  return new Promise((resolve) => {
    const total = 400;
    let rejected = 0;
    let closed = 0;
    const sockets: WebSocket[] = [];
    for (let i = 0; i < total; i++) {
      const ws = new WebSocket(wsUrl);
      sockets.push(ws);
      ws.on('close', (code) => {
        if (code === 1008) rejected++;
        if (++closed === total) {
          results.push(['WS connection flood is rejected (1008)', rejected > 0 && rejected < total, `${total - rejected} accepted, ${rejected} rejected`]);
          resolve();
        }
      });
      ws.on('error', () => undefined);
    }
    setTimeout(() => sockets.forEach((ws) => ws.close()), 2500);
  });
}

async function main(): Promise<void> {
  await wsPolite();
  await wsFlood();
  await wsConnectionFlood();
  await httpFlood();

  console.log('');
  for (const [name, pass, detail] of results) console.log(`${pass ? 'PASS' : 'FAIL'}  ${name.padEnd(42)} ${detail}`);
  const pass = results.every(([, ok]) => ok);
  console.log(`\nRESULT: ${pass ? 'PASS' : 'FAIL'}`);
  process.exit(pass ? 0 : 1);
}

main().catch((e) => {
  console.error(`Rate-limit test failed: ${(e as Error).message}`);
  console.error('Is the backend running with default limits? (npm run dev:backend)');
  process.exit(1);
});
