import type { ConnectionStatus } from '../types/market';
import { createValueStore } from './valueStore';

export const connectionStatusStore = createValueStore<ConnectionStatus>('connecting');

export const lastUpdateStore = createValueStore<number | null>(null);
