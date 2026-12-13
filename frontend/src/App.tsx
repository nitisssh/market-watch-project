import { useId, useMemo } from 'react';
import { AppHeader } from './components/AppHeader';
import { FeedStatus } from './components/FeedStatus';
import { MarketTable } from './components/MarketTable/MarketTable';
import { StockMultiSelect, type SelectOption } from './components/StockMultiSelect/StockMultiSelect';
import { useMarketFeed } from './hooks/useMarketFeed';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useStockCatalog } from './hooks/useStockCatalog';
import { useStockSelection } from './hooks/useStockSelection';

export function App() {
  const { stocks, loading, error, retry } = useStockCatalog();
  const [selected, setSelected] = useStockSelection(stocks);
  const { refresh } = useMarketFeed(selected);
  const isPhone = useMediaQuery('(max-width: 480px)');
  const labelId = useId();

  const options = useMemo<SelectOption[]>(
    () => stocks.map((s) => ({ value: s.symbol, label: s.symbol, hint: s.company })),
    [stocks],
  );
  const companyBySymbol = useMemo(() => new Map(stocks.map((s) => [s.symbol, s.company])), [stocks]);

  const emptyMessage = loading
    ? 'Loading stocks…'
    : error
      ? 'Stocks could not be loaded.'
      : 'No stocks selected. Pick one or more from “Select Stocks”.';

  return (
    <div className="page">
      <section className="card">
        <AppHeader />

        <div className="toolbar">
          <div className="toolbar__select">
            <span className="toolbar__label" id={labelId}>
              Select Stocks
            </span>
            <StockMultiSelect
              options={options}
              value={selected}
              onChange={setSelected}
              placeholder={loading ? 'Loading…' : 'Select stocks'}
              maxChips={isPhone ? 2 : 3}
              disabled={loading || !!error}
              labelledBy={labelId}
            />
          </div>
          <FeedStatus onRefresh={refresh} />
        </div>

        {error && (
          <div className="banner" role="alert">
            <span>{error}. Is the backend running on port 3000?</span>
            <button type="button" onClick={retry}>
              Retry
            </button>
          </div>
        )}

        <MarketTable symbols={selected} companyBySymbol={companyBySymbol} emptyMessage={emptyMessage} />
      </section>
    </div>
  );
}
