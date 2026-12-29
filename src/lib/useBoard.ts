import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api.ts';
import type { PublicBoard } from '../../shared/types.ts';

export type LiveStatus = 'connecting' | 'live' | 'polling';

export interface UseBoardResult {
  board: PublicBoard | null;
  setBoard: (board: PublicBoard) => void;
  loading: boolean;
  notFound: boolean;
  error: string | null;
  live: LiveStatus;
  refresh: () => Promise<void>;
}

const POLL_INTERVAL_MS = 2500;

/**
 * Loads a public board and keeps it fresh.
 *
 * Primary transport is Server-Sent Events (`board-updated` events carry only a
 * version; the client refetches the small board document). If SSE fails twice
 * or the browser cannot use it, we fall back to polling.
 */
export function useBoard(code: string | undefined, enabled = true): UseBoardResult {
  const [board, setBoardState] = useState<PublicBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<LiveStatus>('connecting');
  const versionRef = useRef(0);

  const applyBoard = useCallback((next: PublicBoard) => {
    versionRef.current = next.version;
    setBoardState(next);
    setNotFound(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      const next = await api.getBoard(code);
      applyBoard(next);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof Error ? err.message : 'Could not load this board.');
      }
    } finally {
      setLoading(false);
    }
  }, [code, applyBoard]);

  useEffect(() => {
    if (!code || !enabled) return;

    let disposed = false;
    let source: EventSource | null = null;
    let pollTimer: number | null = null;
    let failures = 0;

    setLoading(true);
    setLive('connecting');
    setNotFound(false);
    setError(null);
    void refresh();

    const stopPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = () => {
      if (disposed || pollTimer !== null) return;
      setLive('polling');
      pollTimer = window.setInterval(() => {
        void refresh();
      }, POLL_INTERVAL_MS);
    };

    if (typeof EventSource !== 'undefined') {
      source = new EventSource(`/api/boards/${encodeURIComponent(code)}/events`);

      source.onopen = () => {
        failures = 0;
        stopPolling();
        if (!disposed) setLive('live');
      };

      source.addEventListener('board-updated', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent<string>).data) as { version?: number };
          if (typeof data.version === 'number' && data.version === versionRef.current) return;
        } catch {
          // fall through and refresh anyway
        }
        void refresh();
      });

      source.onerror = () => {
        failures += 1;
        if (source && source.readyState === EventSource.CLOSED) {
          startPolling();
        } else if (failures >= 2) {
          startPolling();
        }
      };
    } else {
      startPolling();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      source?.close();
      stopPolling();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [code, enabled, refresh]);

  return { board, setBoard: applyBoard, loading, notFound, error, live, refresh };
}
