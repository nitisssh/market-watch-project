import { memo, useEffect, useRef } from 'react';
import { useQuoteNumber, useQuoteText } from '../../hooks/useQuoteField';
import type { QuoteField } from '../../types/market';
import { formatChange, formatPrice } from '../../utils/format';

interface CellProps {
  symbol: string;
}

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const LtpCell = memo(function LtpCell({ symbol }: CellProps) {
  const value = useQuoteNumber(symbol, 'ltp');
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef<number | undefined>(undefined);

  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (before === undefined || value === undefined || before === value) return;
    if (prefersReducedMotion()) return;
    ref.current?.animate?.(
      [{ backgroundColor: value > before ? 'rgba(22, 163, 74, 0.24)' : 'rgba(220, 38, 38, 0.22)' }, { backgroundColor: 'transparent' }],
      { duration: 650, easing: 'ease-out' },
    );
  }, [value]);

  return (
    <td className="col-ltp is-sticky is-right is-strong">
      <span ref={ref} className="flash">
        {formatPrice(value)}
      </span>
    </td>
  );
});

export const ChangeCell = memo(function ChangeCell({ symbol }: CellProps) {
  const value = useQuoteNumber(symbol, 'changePct');
  const tone = value === undefined || value === 0 ? 'flat' : value > 0 ? 'up' : 'down';
  return (
    <td className={`col-changePct change change--${tone}`}>
      {tone !== 'flat' && (
        <span className="change__arrow" aria-hidden>
          {tone === 'up' ? '▲' : '▼'}
        </span>
      )}
      {formatChange(value)}
    </td>
  );
});

interface TextCellProps extends CellProps {
  field: QuoteField;
  format: (value: number | undefined) => string;
}

export const TextCell = memo(function TextCell({ symbol, field, format }: TextCellProps) {
  return <td className={`col-${field}`}>{useQuoteText(symbol, field, format)}</td>;
});
