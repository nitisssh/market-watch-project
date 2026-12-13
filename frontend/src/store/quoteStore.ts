import { QUOTE_FIELDS, type Quote, type QuoteDelta, type QuoteField } from '../types/market';

type Listener = () => void;

class QuoteStore {
  private readonly quotes = new Map<string, Partial<Quote>>();
  private readonly listeners = new Map<string, Set<Listener>>();

  private static key(symbol: string, field: QuoteField): string {
    return `${symbol}|${field}`;
  }

  get(symbol: string, field: QuoteField): number | undefined {
    return this.quotes.get(symbol)?.[field];
  }

  subscribe(symbol: string, field: QuoteField, listener: Listener): () => void {
    const key = QuoteStore.key(symbol, field);
    let set = this.listeners.get(key);
    if (!set) this.listeners.set(key, (set = new Set()));
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(key);
    };
  }

  apply(deltas: readonly QuoteDelta[]): void {
    const dirty: Set<Listener>[] = [];

    for (const delta of deltas) {
      let quote = this.quotes.get(delta.symbol);
      if (!quote) this.quotes.set(delta.symbol, (quote = { symbol: delta.symbol }));

      for (const field of QUOTE_FIELDS) {
        const next = delta[field];
        if (next === undefined || next === quote[field]) continue;
        quote[field] = next;
        const set = this.listeners.get(QuoteStore.key(delta.symbol, field));
        if (set) dirty.push(set);
      }
    }

    for (const set of dirty) set.forEach((l) => l());
  }

  evict(symbols: Iterable<string>): void {
    for (const symbol of symbols) this.quotes.delete(symbol);
  }
}

export const quoteStore = new QuoteStore();
