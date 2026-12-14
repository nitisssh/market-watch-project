# Real-Time Market Watch

Live, continuously updating stock prices in a table.

| Layer     | Stack                                                                 |
|-----------|-----------------------------------------------------------------------|
| Frontend  | React 18 + Vite + TypeScript. No table library, no state library.     |
| Backend   | NestJS 10 + TypeScript, native WebSockets (`ws`), versioned REST API.  |
| Streaming | WebSocket, JSON frames, per-connection subscriptions, delta updates.  |
| Scale-out | Optional Redis pub/sub bus so any number of gateway instances can run. |

## Run it locally

Requires **Node.js 18.17+** (20 LTS recommended). Nothing else: Redis is optional.

```bash
# 1. install (once)
npm run install:all

# 2. terminal A - backend on http://localhost:3000
npm run dev:backend

# 3. terminal B - frontend on http://localhost:5173
npm run dev:frontend
```

Open <http://localhost:5173>. To try it on a phone, open `http://<your-LAN-IP>:5173`
(the Vite dev server proxies `/api` and `/ws` to the backend, so one origin is enough).

Production build: `npm run build`, then `npm --prefix backend start` and
`npm --prefix frontend run preview`.

## Configuration

All backend settings are environment variables (see `backend/.env.example`):

| Variable                 | Default | Meaning                                              |
|--------------------------|---------|------------------------------------------------------|
| `STOCK_COUNT`            | 50      | **N** stocks to simulate (1 to 100,000)              |
| `TICK_INTERVAL_MS`       | 1000    | Interval between price updates                       |
| `UPDATE_PROBABILITY`     | 0.6     | Chance a given stock moves on a tick                 |
| `VOLATILITY`             | 0.0015  | Max move per tick as a fraction of price             |
| `MAX_SYMBOLS_PER_CLIENT` | 500     | Subscription cap per connection                      |
| `MAX_CONNECTIONS`        | 0       | Connection cap per instance (0 = unlimited)          |
| `RATE_LIMIT_ENABLED`     | true    | Master switch for the limits in [Rate limiting](#rate-limiting) |
| `TRUSTED_PROXY_HOPS`     | 0       | Reverse proxies in front of the server (2 on Render) |
| `REDIS_URL`              | (unset) | Enables multi-instance mode                          |
| `SIMULATOR_ENABLED`      | true    | Set `false` on extra gateway instances               |

Example: `STOCK_COUNT=2000 TICK_INTERVAL_MS=250 npm run dev:backend`

## Proving concurrency

With the backend running:

```bash
npm run load-test                                   # 50 users, 10 s
npm run load-test -- --clients=2000 --duration=20   # go well beyond the requirement
```

The load generator opens every connection from one IP address, so runs above
200 users trip the per-IP limits by design. For those, start the backend with
`RATE_LIMIT_ENABLED=false` (or raise `WS_CONNECT_LIMIT` and `MAX_CONNECTIONS_PER_IP`).

Each simulated user subscribes to its own random set of 5-15 stocks. The run
**passes** only if every user connects, every user receives data, and no user
ever receives a symbol it did not subscribe to.

Measured on a 2-core cloud sandbox, single Node process, 50 stocks, 1 s ticks
(load generator on the same machine, so latency includes its own CPU time):

| Users | Result | Frames/s | Quote updates/s | p50 / p99 latency | Isolation violations |
|-------|--------|----------|-----------------|-------------------|----------------------|
| 50    | PASS   | 50       | ~300            | 1 ms / 3 ms       | 0                    |
| 2000  | PASS   | ~2000    | ~12,500         | 17 ms / 50 ms     | 0                    |

There is no hard-coded user limit. A single process is bounded by CPU and file
descriptors; beyond that, add gateway instances (next section).

## Rate limiting

Enabled by default, implemented with a token bucket (`common/rate-limit`), no
extra dependency. Every limit is an environment variable.

| What                         | Default                      | Key        | When exceeded                                   | Variables |
|------------------------------|------------------------------|------------|-------------------------------------------------|-----------|
| REST requests                | 120 per 60 s                 | IP         | `429` with `Retry-After`, `X-RateLimit-*` headers | `HTTP_RATE_LIMIT`, `HTTP_RATE_WINDOW_MS` |
| WebSocket frames (inbound)   | burst 20, then 10 per second | connection | Frame dropped, one `error` / `RATE_LIMITED` notice per second with `retryAfterMs`; closed with `1008` after 50 dropped frames | `WS_MESSAGE_BURST`, `WS_MESSAGES_PER_SECOND`, `WS_MAX_VIOLATIONS` |
| New WebSocket connections    | 200 per 10 s                 | IP         | Closed with `1008`                              | `WS_CONNECT_LIMIT`, `WS_CONNECT_WINDOW_MS` |
| Open WebSocket connections   | 200                          | IP         | Closed with `1008`                              | `MAX_CONNECTIONS_PER_IP` |

* Every inbound frame is metered, including malformed JSON and unknown events.
* `GET /api/v1/health` is exempt so uptime probes never get a 429.
* The browser client reconnects (with backoff) and re-subscribes if it is ever
  told `RATE_LIMITED`, so the table cannot drift from the server's view.
* Behind a reverse proxy set `TRUSTED_PROXY_HOPS` to the number of proxies,
  otherwise all users share the proxy's address and therefore one budget. The
  client is taken as the N-th `X-Forwarded-For` entry from the right, so a
  forged header cannot be used to dodge the limit. `GET /api/v1/health` returns
  `clientIp`; it must show your own public IP.
* Limits are kept in memory per instance. With several gateways behind a load
  balancer the effective limit is multiplied by the instance count; a shared
  (Redis) counter would be the next step if exact global limits matter.

With the backend running on default settings, `npm run rate-limit-test` floods
REST, one socket and the connection endpoint and checks each limit engages
while a normally behaving client is untouched. It uses up the local REST
budget, so wait a minute before the next page load or load test.

## Deploying (Vercel + Render)

**Backend on Render.** `render.yaml` in the repo root describes the service:
New → Blueprint → pick the repo. Or create a Web Service by hand with root
directory `backend`, build command `npm ci --include=dev && npm run build`,
start command `node dist/main.js`, health check path `/api/v1/health` and
`TRUSTED_PROXY_HOPS=2`. Do not set `PORT`; Render injects it.

**Frontend on Vercel.** Import the repo, set the root directory to `frontend`
(framework preset: Vite) and add two environment variables, then deploy:

```
VITE_API_URL=https://<your-service>.onrender.com
VITE_WS_URL=wss://<your-service>.onrender.com/ws
```

They are baked in at build time, so redeploy after changing them.

**Keeping the free Render instance awake.** Free web services stop after 15
minutes without inbound traffic and take about a minute to start again. Have
something request `https://<your-service>.onrender.com/api/v1/health` every 10
minutes: a free monitor such as UptimeRobot or cron-job.org, or the included
GitHub Actions workflow (`.github/workflows/keep-alive.yml`; set the repository
variable `BACKEND_URL` to the Render URL). One always-awake service fits in the
750 free instance hours per month; a second one would not.

## Scaling horizontally

```
                     ┌────────────────┐   publish deltas    ┌───────┐
                     │  Simulator     │────────────────────▶│ Redis │
                     │ (one instance) │   latest quotes     │pub/sub│
                     └────────────────┘   in a hash         │+ hash │
                                                            └───┬───┘
                 ┌──────────────────────────────┬───────────────┘
                 ▼                              ▼
        ┌─────────────────┐            ┌─────────────────┐
        │ Gateway #1      │   ...      │ Gateway #N      │   stateless apart from
        │ REST + WS       │            │ REST + WS       │   their own sockets
        └────────┬────────┘            └────────┬────────┘
                 └────────── load balancer ─────┘
                              browsers
```

```bash
# producer (also serves clients)
REDIS_URL=redis://localhost:6379 PORT=3000 npm --prefix backend start
# any number of extra gateways
REDIS_URL=redis://localhost:6379 PORT=3001 SIMULATOR_ENABLED=false npm --prefix backend start
```

Subscriptions live in the memory of the instance that owns the socket, so no
sticky-session or shared-state problem exists: a reconnecting browser simply
re-subscribes wherever it lands. Without `REDIS_URL` the same code runs on an
in-memory bus, which is why nothing needs installing for local use.

## API

### REST (`/api/v1`)

| Method & path                         | Purpose                                             |
|---------------------------------------|-----------------------------------------------------|
| `GET /stocks?search=&page=1&limit=50` | Paginated catalog `{ data, meta: { page, limit, total, totalPages } }` |
| `GET /stocks/:symbol`                 | One stock with its latest quote (404 if unknown)    |
| `GET /quotes?symbols=TCS,INFY`        | Point-in-time snapshot                              |
| `GET /health`                         | Liveness + connections, subscriptions, memory       |

Input is validated (`class-validator`); every error has one shape:
`{ error: { status, code, message, details? }, path, timestamp }`.

### WebSocket (`ws://localhost:3000/ws`)

Every frame is `{ "event": string, "data": object }`.

| Direction | Event          | Data                                  |
|-----------|----------------|---------------------------------------|
| C → S     | `subscribe`    | `{ symbols: string[] }` (additive)    |
| C → S     | `unsubscribe`  | `{ symbols: string[] }`               |
| S → C     | `ready`        | `{ tickIntervalMs, maxSymbols }`      |
| S → C     | `snapshot`     | `{ ts, quotes: Quote[], rejected: string[] }` |
| S → C     | `tick`         | `{ ts, quotes: QuoteDelta[] }` - changed fields only |
| S → C     | `unsubscribed` | `{ symbols }`                         |
| S → C     | `error`        | `{ code, message, retryAfterMs? }`    |

## Design decisions

### Frontend: only changed cells re-render

* Live quotes live **outside React** in `quoteStore`, keyed by `(symbol, field)`.
* Every cell is its own memoised component that subscribes to exactly one key
  with `useSyncExternalStore`. A tick notifies only the listeners of fields
  whose value changed. Rows and the table never re-render on price updates.
* Formatted cells subscribe to the *displayed text*: volume moving from
  12,500,100 to 12,503,400 is still "12.5M", so React bails out.
* Rows are `memo`'d with primitive props and keyed by symbol, so selecting or
  deselecting one stock mounts/unmounts that row only.
* Incoming frames are coalesced into **one store update per animation frame**.
* The price flash uses the Web Animations API - no state, no re-render.
* Above 60 rows the table **virtualises** (fixed 48 px rows): only rows near
  the viewport are mounted and subscribed.
* The socket sends subscription **diffs**, reconnects with exponential backoff
  and jitter, and re-subscribes automatically.

You can verify this with React DevTools → Profiler → "Highlight updates", or
with a `MutationObserver` on `<tbody>`: only LTP / Change % cells (and Day
High/Low or Volume when their text actually changes) mutate.

### Frontend: table without a library

A semantic `<table>` inside one scroll container. The first three columns use
`position: sticky` with fixed widths from CSS variables (narrower on phones);
the header is sticky vertically. No JS is involved in scrolling.

### Backend

* `MarketSimulatorService` - random walk on a 0.05 tick size, ±10 % circuit
  limit, emits **deltas** (only fields that changed).
* `MarketBus` (interface) - `InMemoryMarketBus` or `RedisMarketBus`. The
  simulator only knows the bus, which is what decouples producing from serving.
* `QuoteCacheService` - per-instance read model for snapshots and REST.
* `SubscriptionRegistry` - two indexes (`client → symbols`, `symbol → clients`).
  It is the reason users cannot interfere with each other and why fan-out is
  `O(changed quotes × their subscribers)` instead of `O(clients × stocks)`.
* `MarketGateway` - each delta is serialised **once** and shared by all its
  watchers; every client gets at most one frame per tick. Slow consumers are
  protected by backpressure (`bufferedAmount` threshold): their ticks are
  skipped, then they are resynced with one snapshot. Ping/pong heartbeats
  reap dead sockets. Compression is off (CPU matters more than bytes here).

### Trade-offs worth knowing

* Sorting (Symbol, LTP, Change %) orders rows by the values at click time and
  does not re-sort on every tick; a table that reshuffles each second is
  unreadable. Click again to re-sort.
* Company names are single-line with ellipsis (full name on hover) to keep the
  row height fixed, which is what makes virtualisation cheap.
* JSON was chosen over a binary protocol for debuggability; the delta format
  keeps frames small (about 100 bytes per changed quote).
* Not included: authentication (every route and the socket are public by
  design), automated unit tests, Docker files.

## Project layout

```
backend/src
  config/            typed, validated env config
  common/            error filter, pagination DTO, rate limiting (token bucket, HTTP guard)
  health/            GET /api/v1/health
  market/
    domain/          Quote types, deterministic stock catalog
    bus/             MarketBus interface + in-memory and Redis implementations
    simulator/       price generator
    quotes/          latest-quote read model
    realtime/        WebSocket gateway, protocol, subscription registry
    http/            REST controllers + DTOs
  tools/             load-test.ts (concurrency + isolation), rate-limit-test.ts
frontend/src
  store/             quoteStore (field-level), small value stores
  services/          WebSocket client, REST client
  hooks/             useQuoteField, useMarketFeed, useStockSelection, ...
  components/        MarketTable (rows, cells, virtualisation), StockMultiSelect, FeedStatus
```
