import { useCallback, useEffect, useRef } from 'react';
import { MarketSocket } from '../services/marketSocket';

export function useMarketFeed(symbols: readonly string[]): { refresh: () => void } {
  const socketRef = useRef<MarketSocket | null>(null);
  const symbolsRef = useRef(symbols);
  symbolsRef.current = symbols;

  useEffect(() => {
    const socket = new MarketSocket();
    socketRef.current = socket;
    socket.setSymbols(symbolsRef.current);
    socket.connect();
    return () => {
      socket.dispose();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    socketRef.current?.setSymbols(symbols);
  }, [symbols]);

  const refresh = useCallback(() => socketRef.current?.refresh(), []);
  return { refresh };
}
