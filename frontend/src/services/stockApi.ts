import { API_BASE } from '../config';
import type { Stock } from '../types/market';

interface Page<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const PAGE_SIZE = 1000;

export async function fetchStockCatalog(signal?: AbortSignal): Promise<Stock[]> {
  const stocks: Stock[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${API_BASE}/api/v1/stocks?page=${page}&limit=${PAGE_SIZE}`, { signal });
    if (!res.ok) throw new Error(`Could not load stocks (HTTP ${res.status})`);
    const body = (await res.json()) as Page<Stock>;
    stocks.push(...body.data);
    if (page >= body.meta.totalPages) return stocks;
  }
}
