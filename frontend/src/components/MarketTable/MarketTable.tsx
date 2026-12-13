import { memo, useMemo, useRef, useState } from 'react';
import { quoteStore } from '../../store/quoteStore';
import { SortIcon } from '../icons';
import { COLUMNS, ROW_HEIGHT, columnClass, type Column, type ColumnKey } from './columns';
import { MarketRow } from './MarketRow';
import { useVirtualRows } from './useVirtualRows';
import './MarketTable.css';

interface Props {
  symbols: readonly string[];
  companyBySymbol: ReadonlyMap<string, string>;
  emptyMessage: string;
}

interface Sort {
  key: ColumnKey;
  direction: 'asc' | 'desc';
}

function sortSymbols(symbols: readonly string[], sort: Sort | null): readonly string[] {
  if (!sort) return symbols;
  const sign = sort.direction === 'asc' ? 1 : -1;
  const { key } = sort;
  if (key === 'symbol' || key === 'company') {
    return [...symbols].sort((a, b) => sign * a.localeCompare(b));
  }
  return [...symbols].sort((a, b) => {
    const x = quoteStore.get(a, key);
    const y = quoteStore.get(b, key);
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    return sign * (x - y);
  });
}

function nextSort(current: Sort | null, key: ColumnKey): Sort | null {
  if (current?.key !== key) return { key, direction: 'asc' };
  return current.direction === 'asc' ? { key, direction: 'desc' } : null;
}

const HeaderCell = memo(function HeaderCell({
  column,
  direction,
  onSort,
}: {
  column: Column;
  direction: 'asc' | 'desc' | null;
  onSort: (key: ColumnKey) => void;
}) {
  return (
    <th
      scope="col"
      className={columnClass(column)}
      aria-sort={direction ? (direction === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      {column.sortable ? (
        <button type="button" className="sort-button" onClick={() => onSort(column.key)}>
          {column.label}
          <SortIcon direction={direction} />
        </button>
      ) : (
        column.label
      )}
    </th>
  );
});

export const MarketTable = memo(function MarketTable({ symbols, companyBySymbol, emptyMessage }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<Sort | null>(null);
  const ordered = useMemo(() => sortSymbols(symbols, sort), [symbols, sort]);
  const { start, end } = useVirtualRows(scrollRef, ordered.length, ROW_HEIGHT);

  const onSort = useRef((key: ColumnKey) => setSort((current) => nextSort(current, key))).current;
  const padTop = start * ROW_HEIGHT;
  const padBottom = (ordered.length - end) * ROW_HEIGHT;

  return (
    <div className="market-table__scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="Market watch table">
      <table className="market-table">
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <HeaderCell
                key={column.key}
                column={column}
                direction={sort?.key === column.key ? sort.direction : null}
                onSort={onSort}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {padTop > 0 && (
            <tr className="market-table__spacer" aria-hidden style={{ height: padTop }}>
              <td colSpan={COLUMNS.length} />
            </tr>
          )}
          {ordered.slice(start, end).map((symbol) => (
            <MarketRow key={symbol} symbol={symbol} company={companyBySymbol.get(symbol) ?? ''} />
          ))}
          {padBottom > 0 && (
            <tr className="market-table__spacer" aria-hidden style={{ height: padBottom }}>
              <td colSpan={COLUMNS.length} />
            </tr>
          )}
        </tbody>
      </table>
      {ordered.length === 0 && <p className="market-table__empty">{emptyMessage}</p>}
    </div>
  );
});
