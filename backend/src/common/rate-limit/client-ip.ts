import type { IncomingMessage } from 'http';

/**
 * Resolves the address a request should be rate limited by.
 *
 * `trustedProxyHops` is the number of reverse proxies in front of this server
 * (0 = clients connect directly). Each proxy appends the address it received
 * the request from to X-Forwarded-For, so with N trusted hops the client is the
 * N-th entry from the right. Entries further left are supplied by the client
 * and are never trusted, which keeps the limit from being bypassed by sending
 * a forged header.
 */
export function clientIp(request: IncomingMessage | undefined, trustedProxyHops: number): string {
  const remote = normalise(request?.socket?.remoteAddress);
  if (!request || trustedProxyHops <= 0) return remote;

  const header = request.headers['x-forwarded-for'];
  const chain = (Array.isArray(header) ? header.join(',') : header ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const forwarded = chain[chain.length - trustedProxyHops];
  return forwarded ? normalise(forwarded) : remote;
}

function normalise(address: string | undefined): string {
  if (!address) return 'unknown';
  return address.startsWith('::ffff:') ? address.slice(7) : address;
}
