import { useCallback, useEffect, useState } from 'react';
import { fetchStockCatalog } from '../services/stockApi';
import type { Stock } from '../types/market';

interface CatalogState {
  stocks: Stock[];
  loading: boolean;
  error: string | null;
}

export function useStockCatalog(): CatalogState & { retry: () => void } {
  const [state, setState] = useState<CatalogState>({ stocks: [], loading: true, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchStockCatalog(controller.signal)
      .then((stocks) => setState({ stocks, loading: false, error: null }))
      .catch((e: Error) => {
        if (controller.signal.aborted) return;
        setState({ stocks: [], loading: false, error: e.message || 'Could not reach the server' });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
