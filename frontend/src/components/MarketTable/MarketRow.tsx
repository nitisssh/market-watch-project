import { memo } from 'react';
import { formatPrice, formatVolume } from '../../utils/format';
import { ChangeCell, LtpCell, TextCell } from './cells';

interface Props {
  symbol: string;
  company: string;
}

export const MarketRow = memo(function MarketRow({ symbol, company }: Props) {
  return (
    <tr>
      <th scope="row" className="col-symbol is-sticky is-strong">
        {symbol}
      </th>
      <td className="col-company is-sticky" title={company}>
        {company}
      </td>
      <LtpCell symbol={symbol} />
      <ChangeCell symbol={symbol} />
      <TextCell symbol={symbol} field="dayHigh" format={formatPrice} />
      <TextCell symbol={symbol} field="dayLow" format={formatPrice} />
      <TextCell symbol={symbol} field="volume" format={formatVolume} />
      <TextCell symbol={symbol} field="high52w" format={formatPrice} />
      <TextCell symbol={symbol} field="low52w" format={formatPrice} />
    </tr>
  );
});
