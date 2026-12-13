import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SELECTION_SIZE, SELECTION_STORAGE_KEY } from '../config';
import type { Stock } from '../types/market';

function readStored(): string[] | null {
  try {
    const raw = localStorage.getItem(SELECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((s) => typeof s === 'string') ? (parsed as string[]) : null;
  } catch {
    return null;
  }
}

export function useStockSelection(stocks: readonly Stock[]): [string[], (next: string[]) => void] {
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (stocks.length === 0) return;
    const known = new Set(stocks.map((s) => s.symbol));
    const stored = readStored();
    setSelected(
      stored ? stored.filter((s) => known.has(s)) : stocks.slice(0, DEFAULT_SELECTION_SIZE).map((s) => s.symbol),
    );
  }, [stocks]);

  const update = useCallback((next: string[]) => {
    setSelected(next);
    try {
      localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(next));
    } catch {
    }
  }, []);

  return [selected, update];
}
