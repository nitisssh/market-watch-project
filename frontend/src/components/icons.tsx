import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base: IconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export const ChartIcon = (props: IconProps) => (
  <svg {...base} {...props}>
    <path d="M3 3v18h18" />
    <path d="M7 15l4-5 4 3 5-7" />
    <path d="M7 19v-2M11 19v-5M15 19v-3M19 19v-8" strokeWidth={1.6} />
  </svg>
);

export const ChevronDownIcon = (props: IconProps) => (
  <svg {...base} {...props}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const CloseIcon = (props: IconProps) => (
  <svg {...base} width={12} height={12} strokeWidth={2.5} {...props}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const RefreshIcon = (props: IconProps) => (
  <svg {...base} {...props}>
    <path d="M20 11a8 8 0 1 0-2.3 6.2" />
    <path d="M20 4v7h-7" />
  </svg>
);

export const SearchIcon = (props: IconProps) => (
  <svg {...base} {...props}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);

export const SortIcon = ({ direction, ...props }: Omit<IconProps, 'direction'> & { direction: 'asc' | 'desc' | null }) => (
  <svg {...base} width={12} height={12} strokeWidth={2.2} {...props}>
    <path d="M8 9l4-4 4 4" opacity={direction === 'desc' ? 0.3 : 1} />
    <path d="M8 15l4 4 4-4" opacity={direction === 'asc' ? 0.3 : 1} />
  </svg>
);
