import { Injectable } from '@nestjs/common';

@Injectable()
export class SubscriptionRegistry<C extends object = object> {
  private readonly byClient = new Map<C, Set<string>>();
  private readonly bySymbol = new Map<string, Set<C>>();
  private subscriptions = 0;

  add(client: C): void {
    if (!this.byClient.has(client)) this.byClient.set(client, new Set());
  }

  remove(client: C): void {
    const symbols = this.byClient.get(client);
    if (!symbols) return;
    for (const symbol of symbols) this.detach(symbol, client);
    this.subscriptions -= symbols.size;
    this.byClient.delete(client);
  }

  subscribe(client: C, symbols: Iterable<string>): string[] {
    const mine = this.byClient.get(client);
    if (!mine) return [];
    const added: string[] = [];
    for (const symbol of symbols) {
      if (mine.has(symbol)) continue;
      mine.add(symbol);
      let watchers = this.bySymbol.get(symbol);
      if (!watchers) this.bySymbol.set(symbol, (watchers = new Set()));
      watchers.add(client);
      added.push(symbol);
    }
    this.subscriptions += added.length;
    return added;
  }

  unsubscribe(client: C, symbols: Iterable<string>): string[] {
    const mine = this.byClient.get(client);
    if (!mine) return [];
    const removed: string[] = [];
    for (const symbol of symbols) {
      if (!mine.delete(symbol)) continue;
      this.detach(symbol, client);
      removed.push(symbol);
    }
    this.subscriptions -= removed.length;
    return removed;
  }

  symbolsOf(client: C): ReadonlySet<string> | undefined {
    return this.byClient.get(client);
  }

  subscribersOf(symbol: string): ReadonlySet<C> | undefined {
    return this.bySymbol.get(symbol);
  }

  clients(): IterableIterator<C> {
    return this.byClient.keys();
  }

  get clientCount(): number {
    return this.byClient.size;
  }

  get subscriptionCount(): number {
    return this.subscriptions;
  }

  get watchedSymbolCount(): number {
    return this.bySymbol.size;
  }

  private detach(symbol: string, client: C): void {
    const watchers = this.bySymbol.get(symbol);
    if (!watchers) return;
    watchers.delete(client);
    if (watchers.size === 0) this.bySymbol.delete(symbol);
  }
}
