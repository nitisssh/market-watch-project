const env = import.meta.env;

export const API_BASE: string = (env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export const WS_URL: string =
  (env.VITE_WS_URL as string | undefined) ??
  `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;

export const DEFAULT_SELECTION_SIZE = 9;

export const SELECTION_STORAGE_KEY = 'market-watch:selection:v1';
