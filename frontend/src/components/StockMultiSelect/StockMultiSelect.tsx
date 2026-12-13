import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDownIcon, CloseIcon, SearchIcon } from '../icons';
import './StockMultiSelect.css';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface Props {
  options: readonly SelectOption[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  maxChips?: number;
  disabled?: boolean;
  labelledBy?: string;
}

const MAX_RENDERED = 200;

export const StockMultiSelect = memo(function StockMultiSelect({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  maxChips = 3,
  disabled = false,
  labelledBy,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const selected = useMemo(() => new Set(value), [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q));
  }, [options, query]);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, close]);

  const toggle = (symbol: string) => {
    onChange(selected.has(symbol) ? value.filter((v) => v !== symbol) : [...value, symbol]);
  };

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
    }
  };

  const chips = value.slice(0, maxChips);
  const overflow = value.length - chips.length;

  return (
    <div
      className={`multi-select${open ? ' multi-select--open' : ''}`}
      ref={rootRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          close(true);
        }
      }}
    >
      <div
        ref={triggerRef}
        className="multi-select__trigger"
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-labelledby={labelledBy}
        aria-disabled={disabled}
        onClick={() => !disabled && (open ? close(false) : setOpen(true))}
        onKeyDown={onTriggerKeyDown}
      >
        <div className="multi-select__chips">
          {value.length === 0 && <span className="multi-select__placeholder">{placeholder}</span>}
          {chips.map((symbol) => (
            <span className="chip" key={symbol}>
              {symbol}
              <button
                type="button"
                className="chip__remove"
                aria-label={`Remove ${symbol}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(symbol);
                }}
              >
                <CloseIcon />
              </button>
            </span>
          ))}
          {overflow > 0 && <span className="multi-select__more">+{overflow}</span>}
        </div>
        <ChevronDownIcon className="multi-select__chevron" />
      </div>

      {open && (
        <div className="multi-select__panel">
          <div className="multi-select__search">
            <SearchIcon />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol or company"
              aria-label="Search stocks"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <ul className="multi-select__list" id={listId} role="listbox" aria-multiselectable>
            {filtered.slice(0, MAX_RENDERED).map((option) => {
              const checked = selected.has(option.value);
              return (
                <li key={option.value} role="option" aria-selected={checked}>
                  <label className="multi-select__option">
                    <input type="checkbox" checked={checked} onChange={() => toggle(option.value)} />
                    <span className="multi-select__option-label">{option.label}</span>
                    {option.hint && <span className="multi-select__option-hint">{option.hint}</span>}
                  </label>
                </li>
              );
            })}
            {filtered.length === 0 && <li className="multi-select__empty">No stocks match “{query}”</li>}
            {filtered.length > MAX_RENDERED && (
              <li className="multi-select__empty">
                Showing {MAX_RENDERED} of {filtered.length} — type to narrow down
              </li>
            )}
          </ul>

          <div className="multi-select__footer">
            <span>{value.length} selected</span>
            <button type="button" onClick={() => onChange([])} disabled={value.length === 0}>
              Clear all
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
