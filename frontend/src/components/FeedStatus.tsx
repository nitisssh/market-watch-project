import { memo, useState } from 'react';
import { useStoreValue } from '../hooks/useStoreValue';
import { connectionStatusStore, lastUpdateStore } from '../store/feedStore';
import type { ConnectionStatus } from '../types/market';
import { formatTimestamp } from '../utils/format';
import { RefreshIcon } from './icons';

const LABEL: Record<ConnectionStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
};

const LastUpdated = memo(function LastUpdated() {
  const ts = useStoreValue(lastUpdateStore);
  return <time className="feed-status__time">{ts ? formatTimestamp(ts) : '—'}</time>;
});

const StatusLabel = memo(function StatusLabel() {
  const status = useStoreValue(connectionStatusStore);
  return (
    <span className={`feed-status__state feed-status__state--${status}`} role="status">
      <span className="feed-status__dot" />
      {LABEL[status]}
    </span>
  );
});

export const FeedStatus = memo(function FeedStatus({ onRefresh }: { onRefresh: () => void }) {
  const [spin, setSpin] = useState(0);
  return (
    <div className="feed-status">
      <StatusLabel />
      <span className="feed-status__divider" aria-hidden>
        |
      </span>
      <LastUpdated />
      <button
        type="button"
        className="refresh-button"
        aria-label="Refresh market data"
        title="Refresh"
        onClick={() => {
          setSpin((n) => n + 1);
          onRefresh();
        }}
      >
        <RefreshIcon key={spin} className={spin ? 'refresh-button__icon--spin' : undefined} />
      </button>
    </div>
  );
});
