import type { QuoteField } from '../../types/market';

export type ColumnKey = 'symbol' | 'company' | QuoteField;

export interface Column {
  key: ColumnKey;
  label: string;
  align?: 'right';
  sticky?: boolean;
  sortable?: boolean;
}

export const COLUMNS: readonly Column[] = [
  { key: 'symbol', label: 'Symbol', sticky: true, sortable: true },
  { key: 'company', label: 'Company', sticky: true },
  { key: 'ltp', label: 'LTP', sticky: true, sortable: true, align: 'right' },
  { key: 'changePct', label: 'Change %', sortable: true },
  { key: 'dayHigh', label: 'Day High' },
  { key: 'dayLow', label: 'Day Low' },
  { key: 'volume', label: 'Volume' },
  { key: 'high52w', label: '52W High' },
  { key: 'low52w', label: '52W Low' },
];

export const columnClass = (column: Column): string =>
  [`col-${column.key}`, column.sticky ? 'is-sticky' : '', column.align === 'right' ? 'is-right' : '']
    .filter(Boolean)
    .join(' ');

export const ROW_HEIGHT = 48;
