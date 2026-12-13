import { useCallback, useSyncExternalStore } from 'react';
import { quoteStore } from '../store/quoteStore';
import type { QuoteField } from '../types/market';

export function useQuoteNumber(symbol: string, field: QuoteField): number | undefined {
  const subscribe = useCallback((cb: () => void) => quoteStore.subscribe(symbol, field, cb), [symbol, field]);
  return useSyncExternalStore(subscribe, () => quoteStore.get(symbol, field));
}

export function useQuoteText(symbol: string, field: QuoteField, format: (value: number | undefined) => string): string {
  const subscribe = useCallback((cb: () => void) => quoteStore.subscribe(symbol, field, cb), [symbol, field]);
  return useSyncExternalStore(subscribe, () => format(quoteStore.get(symbol, field)));
}
