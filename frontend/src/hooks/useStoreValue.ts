import { useSyncExternalStore } from 'react';
import type { ValueStore } from '../store/valueStore';

export function useStoreValue<T>(store: ValueStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}
