import { useCallback, useEffect, useRef, useState } from 'react';
import {
  POLL_BACKOFF,
  POLL_INITIAL_MS,
  POLL_MAX_FAILURES,
  POLL_MAX_MS,
  type JobStatus,
} from './studioUtils';

interface PollMeta {
  delay: number;
  failures: number;
  inFlight: boolean;
  nextAt: number;
  stopped: boolean;
}

interface UseStudioPollingOptions<T extends { status: JobStatus }> {
  token: string | null;
  activeIdsKey: string;
  fetchJob: (id: string, token: string) => Promise<T>;
  onJobData: (id: string, data: T) => void;
  resetKey?: string;
}

export function useStudioPolling<T extends { status: JobStatus }>({
  token,
  activeIdsKey,
  fetchJob,
  onJobData,
  resetKey = '',
}: UseStudioPollingOptions<T>) {
  const [pollErrors, setPollErrors] = useState<Record<string, boolean>>({});
  const [retryTick, setRetryTick] = useState(0);
  const metaRef = useRef<Map<string, PollMeta>>(new Map());
  const fetchRef = useRef(fetchJob);
  fetchRef.current = fetchJob;
  const onDataRef = useRef(onJobData);
  onDataRef.current = onJobData;

  useEffect(() => {
    metaRef.current.clear();
    setPollErrors({});
  }, [resetKey]);

  const registerJob = useCallback((id: string, initialDelayMs = POLL_INITIAL_MS) => {
    metaRef.current.set(id, {
      delay: POLL_INITIAL_MS,
      failures: 0,
      inFlight: false,
      nextAt: Date.now() + initialDelayMs,
      stopped: false,
    });
    setPollErrors((prev) => (prev[id] ? { ...prev, [id]: false } : prev));
  }, []);

  const stopJob = useCallback((id: string) => {
    metaRef.current.set(id, {
      delay: POLL_INITIAL_MS,
      failures: 0,
      inFlight: false,
      nextAt: Date.now(),
      stopped: true,
    });
    setPollErrors((prev) => (prev[id] ? { ...prev, [id]: false } : prev));
  }, []);

  const retryJob = useCallback((id: string) => {
    metaRef.current.set(id, {
      delay: POLL_INITIAL_MS,
      failures: 0,
      inFlight: false,
      nextAt: Date.now(),
      stopped: false,
    });
    setPollErrors((prev) => ({ ...prev, [id]: false }));
    setRetryTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!token || !activeIdsKey) return;

    let disposed = false;
    let timerId: number | null = null;

    const scheduleTick = () => {
      if (disposed) return;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (document.visibilityState !== 'visible') return;

      const activeIds = activeIdsKey.split(',').filter(Boolean);
      let earliest = Infinity;
      const now = Date.now();
      for (const id of activeIds) {
        let meta = metaRef.current.get(id);
        if (!meta) {
          meta = { delay: POLL_INITIAL_MS, failures: 0, inFlight: false, nextAt: now, stopped: false };
          metaRef.current.set(id, meta);
        }
        if (meta.stopped || meta.inFlight) continue;
        earliest = Math.min(earliest, meta.nextAt);
      }
      if (earliest === Infinity) return;
      timerId = window.setTimeout(runDuePolls, Math.max(0, earliest - now));
    };

    const runDuePolls = () => {
      if (disposed || document.visibilityState !== 'visible') return;
      const now = Date.now();
      const activeIds = activeIdsKey.split(',').filter(Boolean);

      for (const id of activeIds) {
        let meta = metaRef.current.get(id);
        if (!meta) {
          meta = { delay: POLL_INITIAL_MS, failures: 0, inFlight: false, nextAt: now, stopped: false };
          metaRef.current.set(id, meta);
        }
        if (meta.stopped || meta.inFlight || meta.nextAt > now) continue;

        meta.inFlight = true;
        fetchRef
          .current(id, token)
          .then((data) => {
            if (disposed) return;
            const cur = metaRef.current.get(id);
            if (cur) {
              cur.inFlight = false;
              cur.failures = 0;
              cur.delay = Math.min(POLL_MAX_MS, Math.round(cur.delay * POLL_BACKOFF));
              cur.nextAt = Date.now() + cur.delay;
              if (data.status === 'done' || data.status === 'failed') {
                cur.stopped = true;
              }
            }
            setPollErrors((prev) => (prev[id] ? { ...prev, [id]: false } : prev));
            onDataRef.current(id, data);
          })
          .catch(() => {
            if (disposed) return;
            const cur = metaRef.current.get(id);
            if (cur) {
              cur.inFlight = false;
              cur.failures += 1;
              if (cur.failures >= POLL_MAX_FAILURES) {
                cur.stopped = true;
                setPollErrors((prev) => ({ ...prev, [id]: true }));
              } else {
                cur.delay = Math.min(POLL_MAX_MS, Math.round(cur.delay * POLL_BACKOFF));
                cur.nextAt = Date.now() + cur.delay;
              }
            }
          })
          .finally(() => {
            scheduleTick();
          });
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        for (const id of activeIdsKey.split(',').filter(Boolean)) {
          const meta = metaRef.current.get(id);
          if (meta && !meta.stopped) meta.nextAt = now;
        }
        runDuePolls();
      } else if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    runDuePolls();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [token, activeIdsKey, retryTick]);

  return { pollErrors, registerJob, stopJob, retryJob };
}
