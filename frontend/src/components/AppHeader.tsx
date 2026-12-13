import { memo } from 'react';
import { ChartIcon } from './icons';

export const AppHeader = memo(function AppHeader() {
  return (
    <header className="app-header">
      <ChartIcon width={26} height={26} className="app-header__icon" />
      <h1 className="app-header__title">Market Watch</h1>
    </header>
  );
});
