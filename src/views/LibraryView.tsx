import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Columns2,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { ModelLogo } from '../components/ModelLogo';
import { StudioDialog } from '../components/ShellChrome';
import { ErrorState, Skeleton } from '../components/States';
import { CornerTicks, staggerStyle } from '../components/ui/CardPrimitives';
import { CREATIVE_MOODS, SCREEN_ART } from '../lib/studioAssets';
import {
  ApiError,
  cancelGeneration,
  cancelVideoJob,
  fetchAuthedMediaBlob,
  formatCreditNumber,
  getGeneration,
  getVideoJob,
  listGenerations,
  listVideoJobs,
} from '../lib/api';
import { aspectRatioToCss } from '../lib/aspect';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { humanizeFieldName, resolveModelDisplayName } from '../lib/schema';
import { getCachedJobPrompt } from '../lib/storage';
import {
  captureVideoPosterFromElement,
  getCachedVideoPoster,
  saveCachedVideoPoster,
} from '../lib/videoPosterCache';
import type {
  CatalogImageModel,
  GenerationItem,
  PromptCacheEntry,
  VideoJobItem,
  VideoModelSummary,
} from '../types/studio';

type LibraryFilter = 'all' | 'video' | 'image';

type UnifiedItem =
  | { kind: 'video'; id: string; createdAt: string; createdMs: number; data: VideoJobItem }
  | { kind: 'image'; id: string; createdAt: string; createdMs: number; data: GenerationItem };

interface LibraryStack {
  key: string;
  representative: UnifiedItem;
  items: UnifiedItem[]; // oldest -> newest (Take 1, Take 2, ...)
  count: number;
}

const PAGE_SIZE = 24;
const MAX_CONCURRENT_MEDIA = 3;
const MISSING_PROMPT_TEXT = 'Prompt isn’t saved on this device';

function isActiveStatus(status: string): boolean {
  return status === 'queued' || status === 'sending' || status === 'running';
}

function parseTimestampMs(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

function extensionFromContentType(contentType: string, fallbackKind: 'video' | 'image'): string {
  const mime = contentType.split(';')[0].trim().toLowerCase();
  const map: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/x-matroska': 'mkv',
    'video/ogg': 'ogv',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
    'image/svg+xml': 'svg',
    'image/bmp': 'bmp',
  };
  if (map[mime]) return map[mime];
  if (mime.startsWith('video/')) return 'mp4';
  if (mime.startsWith('image/')) return 'png';
  return fallbackKind === 'video' ? 'mp4' : 'png';
}

function localDayKey(ms: number): string {
  if (!ms) return 'unknown';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayHeading(ms: number): string {
  if (!ms) return 'Earlier';
  const now = new Date();
  const target = new Date(ms);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);
  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: target.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(target);
}

function formatDateTimeLocal(ms: number): string {
  if (!ms) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ms));
}

function normalizePromptKey(prompt: string): string {
  return prompt.trim().replace(/\s+/g, ' ');
}

function isMediaReady(item: UnifiedItem): boolean {
  return item.kind === 'video'
    ? item.data.status === 'done' && Boolean(item.data.video_key)
    : item.data.status === 'done' && Boolean(item.data.has_asset);
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'sending':
      return 'Starting';
    case 'running':
      return 'Creating';
    case 'done':
      return 'Ready';
    case 'failed':
      return 'Failed';
    default:
      return status;
  }
}

function formatSettingValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.join(', ');
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Shared concurrency-limited media queue (max 3 simultaneous requests).
 * Tracks in-flight AbortControllers and created blob URLs for guaranteed cleanup on unmount.
 */
class MediaFetchQueue {
  private readonly limit: number;
  private running = 0;
  private readonly queue: Array<{
    run: () => void;
    reject: (err: unknown) => void;
    signal: AbortSignal;
    onAbort: () => void;
  }> = [];
  private readonly activeControllers = new Set<AbortController>();
  private readonly liveBlobUrls = new Set<string>();
  private disposed = false;

  constructor(limit = MAX_CONCURRENT_MEDIA) {
    this.limit = limit;
  }

  fetchBlob(
    kind: 'video' | 'asset',
    id: string,
    token: string,
    externalSignal: AbortSignal,
  ): Promise<{ url: string; contentType: string }> {
    return new Promise((resolve, reject) => {
      if (this.disposed || externalSignal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }

      const start = () => {
        if (this.disposed || externalSignal.aborted) {
          this.drain();
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        this.running += 1;
        const inner = new AbortController();
        this.activeControllers.add(inner);

        const forwardAbort = () => inner.abort();
        externalSignal.addEventListener('abort', forwardAbort, { once: true });

        fetchAuthedMediaBlob(kind, id, token, inner.signal)
          .then((res) => {
            if (this.disposed || externalSignal.aborted || inner.signal.aborted) {
              URL.revokeObjectURL(res.url);
              reject(new DOMException('Aborted', 'AbortError'));
              return;
            }
            this.liveBlobUrls.add(res.url);
            resolve(res);
          })
          .catch((err) => reject(err))
          .finally(() => {
            externalSignal.removeEventListener('abort', forwardAbort);
            this.activeControllers.delete(inner);
            this.running -= 1;
            this.drain();
          });
      };

      const entry = {
        run: start,
        reject,
        signal: externalSignal,
        onAbort: () => {
          const idx = this.queue.indexOf(entry);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            reject(new DOMException('Aborted', 'AbortError'));
          }
        },
      };

      if (this.running < this.limit) {
        start();
      } else {
        externalSignal.addEventListener('abort', entry.onAbort, { once: true });
        this.queue.push(entry);
      }
    });
  }

  releaseUrl(url: string | null) {
    if (!url) return;
    if (this.liveBlobUrls.delete(url)) {
      URL.revokeObjectURL(url);
    }
  }

  revive() {
    this.disposed = false;
  }

  dispose() {
    this.disposed = true;
    while (this.queue.length > 0) {
      const entry = this.queue.shift()!;
      entry.signal.removeEventListener('abort', entry.onAbort);
      entry.reject(new DOMException('Aborted', 'AbortError'));
    }
    for (const ctrl of this.activeControllers) ctrl.abort();
    this.activeControllers.clear();
    for (const url of this.liveBlobUrls) URL.revokeObjectURL(url);
    this.liveBlobUrls.clear();
  }

  private drain() {
    while (!this.disposed && this.running < this.limit && this.queue.length > 0) {
      const next = this.queue.shift()!;
      next.signal.removeEventListener('abort', next.onAbort);
      next.run();
    }
  }
}

function StatusIndicator({ status }: { status: string }) {
  if (isActiveStatus(status)) {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        <span>{formatStatusLabel(status)}</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--danger)]">
        <XCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ok)]">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>Ready</span>
    </span>
  );
}

/** Shows cached IndexedDB poster JPEG for opened videos, else neutral ratio tile + play icon (never auto-downloads video blob). */
function VideoPosterTile({ id }: { id: string }) {
  const [posterUrl, setPosterUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void getCachedVideoPoster(id).then((url) => {
      if (alive && url) setPosterUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-[var(--surface-subtle)] text-[var(--ink)] transition-colors group-hover:bg-[var(--surface-elevated)]">
      {posterUrl && (
        <img
          src={posterUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <span
        className={`relative z-10 flex h-12 w-12 items-center justify-center rounded-full border-0 transition-transform group-hover:scale-105 ${
          posterUrl ? 'bg-[rgba(12,12,16,0.82)] text-[var(--ink)]' : 'bg-white/[0.12] text-[var(--ink)]'
        }`}
      >
        <Play className="h-5 w-5 translate-x-[1px]" strokeWidth={1.75} aria-hidden="true" />
      </span>
    </div>
  );
}

/**
 * Lazy-loaded grid image thumbnail.
 * Observes visibility via IntersectionObserver and fetches through the shared 3-slot queue.
 * Shows Retry only on the failed card.
 */
function LazyImageThumb({
  id,
  token,
  queue,
}: {
  id: string;
  token: string;
  queue: MediaFetchQueue;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (visible) return;
    const node = containerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const ctrl = new AbortController();
    let ownedUrl: string | null = null;
    setFailed(false);
    setUrl(null);

    queue
      .fetchBlob('asset', id, token, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) {
          queue.releaseUrl(res.url);
          return;
        }
        ownedUrl = res.url;
        setUrl(res.url);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });

    return () => {
      ctrl.abort();
      queue.releaseUrl(ownedUrl);
    };
  }, [visible, id, token, queue, retryTick]);

  return (
    <div ref={containerRef} className="relative h-full w-full bg-[var(--surface-subtle)]">
      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center">
          <AlertCircle className="h-5 w-5 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
          <span className="text-[12px] text-[var(--muted)]">Load failed</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRetryTick((n) => n + 1);
            }}
            className="studio-btn-secondary inline-flex h-9 items-center gap-1.5 px-3 text-[12px] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : url ? (
        <img
          src={url}
          alt="Generated image"
          className="h-full w-full object-cover"
        />
      ) : (
        <Skeleton className="h-full w-full rounded-[14px]" />
      )}
    </div>
  );
}

/**
 * Detail media player (fetches video ONLY when opened in Detail view).
 */
function DetailMedia({
  item,
  token,
  queue,
  onResolved,
}: {
  item: UnifiedItem;
  token: string;
  queue: MediaFetchQueue;
  onResolved?: (itemId: string, info: { url: string; contentType: string } | null) => void;
}) {
  const ready = isMediaReady(item);
  const [media, setMedia] = useState<{ url: string; contentType: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(ready);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!ready) {
      setMedia(null);
      setFailed(false);
      setLoading(false);
      onResolved?.(item.id, null);
      return;
    }

    const ctrl = new AbortController();
    let ownedUrl: string | null = null;
    setLoading(true);
    setFailed(false);
    setMedia(null);
    onResolved?.(item.id, null);

    queue
      .fetchBlob(item.kind === 'video' ? 'video' : 'asset', item.id, token, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) {
          queue.releaseUrl(res.url);
          return;
        }
        ownedUrl = res.url;
        setMedia(res);
        onResolved?.(item.id, res);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => {
      ctrl.abort();
      queue.releaseUrl(ownedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.kind, ready, token, queue, retryTick]);

  if (!ready) {
    return (
      <div className="flex aspect-video w-full max-w-full flex-col items-center justify-center gap-2 rounded-[16px] border border-dotted border-white/14 bg-[rgba(18,18,24,0.92)] px-6 text-center text-[13.5px] text-[var(--muted)]">
        {isActiveStatus(item.data.status) && (
          <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
        )}
        {item.data.status === 'failed' && (
          <XCircle className="h-6 w-6 text-[var(--danger)]" strokeWidth={1.5} aria-hidden="true" />
        )}
        {item.data.status === 'done' && (
          <CheckCircle2 className="h-6 w-6 text-[var(--ok)]" strokeWidth={1.5} aria-hidden="true" />
        )}
        <span className="font-medium text-[var(--ink)]">{formatStatusLabel(item.data.status)}</span>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-[16px] border border-dotted border-white/14 bg-[rgba(18,18,24,0.92)] px-6 text-center">
        <AlertCircle className="h-6 w-6 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
        <p className="text-[13.5px] text-[var(--muted)]">Could not load media.</p>
        <button
          type="button"
          onClick={() => setRetryTick((n) => n + 1)}
          className="studio-btn-secondary inline-flex h-10 items-center gap-2 px-4 text-[13px] cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (loading || !media) {
    return <Skeleton className="aspect-video w-full max-h-[68dvh] rounded-[16px]" />;
  }

  return item.kind === 'video' ? (
    <video
      key={item.id}
      src={media.url}
      controls
      playsInline
      preload="metadata"
      onLoadedData={(e) => {
        const videoEl = e.currentTarget;
        const poster = captureVideoPosterFromElement(videoEl);
        if (poster) {
          void saveCachedVideoPoster(item.id, poster);
        }
      }}
      className="max-h-[68dvh] w-full rounded-[16px] border border-dotted border-white/12 bg-[var(--bg)] object-contain"
    />
  ) : (
    <img
      key={item.id}
      src={media.url}
      alt="Generated output"
      className="max-h-[68dvh] w-full rounded-[16px] border border-dotted border-white/12 bg-[var(--bg)] object-contain"
    />
  );
}

export function LibraryView({
  creditsPerBdt,
  videoModels = [],
  imageModels = [],
  onRequireAuth,
  onOpenStudio,
  onRecreate,
}: {
  creditsPerBdt: number | null;
  videoModels?: VideoModelSummary[];
  imageModels?: CatalogImageModel[];
  onRequireAuth: (note?: string) => void;
  onOpenStudio: (kind: 'video' | 'image') => void;
  onRecreate: (payload: {
    kind: 'video' | 'image';
    prompt?: string;
    model?: string;
    aspectRatio?: string;
    settings?: Record<string, unknown>;
  }) => void;
}) {
  const { user, token } = useAuth();
  const userKey = user?.id || user?.email || '';

  const queueRef = useRef<MediaFetchQueue | null>(null);
  if (!queueRef.current) {
    queueRef.current = new MediaFetchQueue(MAX_CONCURRENT_MEDIA);
  }
  useEffect(() => {
    if (!queueRef.current) {
      queueRef.current = new MediaFetchQueue(MAX_CONCURRENT_MEDIA);
    }
    const queue = queueRef.current;
    queue.revive();
    return () => {
      queue.dispose();
    };
  }, []);

  const { t } = useI18n();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'processing' | 'failed'>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [videos, setVideos] = useState<VideoJobItem[]>([]);
  const [images, setImages] = useState<GenerationItem[]>([]);
  const [videoOffset, setVideoOffset] = useState(0);
  const [imageOffset, setImageOffset] = useState(0);
  const [videoHasMore, setVideoHasMore] = useState(false);
  const [imageHasMore, setImageHasMore] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cancel confirmation state (no window.confirm)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Detail modal state (stores stack key so polling updates reflect live)
  const [selectedStackKey, setSelectedStackKey] = useState<string | null>(null);
  const [activeTakeIdx, setActiveTakeIdx] = useState(0);
  const [compareMode, setCompareMode] = useState(false);
  const [compareRightIdx, setCompareRightIdx] = useState(1);
  const [resolvedMediaMap, setResolvedMediaMap] = useState<
    Record<string, { url: string; contentType: string }>
  >({});
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const mobileStripRef = useRef<HTMLDivElement | null>(null);

  // Reset state cleanly when account changes
  useEffect(() => {
    videoOffsetRef.current = 0;
    imageOffsetRef.current = 0;
    setVideos([]);
    setImages([]);
    setVideoOffset(0);
    setImageOffset(0);
    setVideoHasMore(false);
    setImageHasMore(false);
    setInitialLoaded(false);
    setError(null);
    setSelectedStackKey(null);
    setConfirmCancelId(null);
    setResolvedMediaMap({});
  }, [userKey, token]);

  const videoOffsetRef = useRef(0);
  const imageOffsetRef = useRef(0);
  videoOffsetRef.current = videoOffset;
  imageOffsetRef.current = imageOffset;

  const loadFirstPage = useCallback(
    async (opts?: { signal?: AbortSignal }) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const [vRes, iRes] = await Promise.all([
          listVideoJobs(token, PAGE_SIZE, 0, opts?.signal),
          listGenerations(token, 'image', PAGE_SIZE, 0, opts?.signal),
        ]);
        if (opts?.signal?.aborted) return;
        // Merge by id so refresh never drops already-loaded Load more pages
        setVideos((prev) => mergeById(prev, vRes.data));
        setImages((prev) => mergeById(prev, iRes.data));
        setVideoOffset((prev) => Math.max(prev, vRes.data.length));
        setImageOffset((prev) => Math.max(prev, iRes.data.length));
        setVideoHasMore((prev) => (videoOffsetRef.current > vRes.data.length ? prev : vRes.hasMore));
        setImageHasMore((prev) => (imageOffsetRef.current > iRes.data.length ? prev : iRes.hasMore));
        setInitialLoaded(true);
      } catch (err) {
        if (opts?.signal?.aborted) return;
        // Preserve already-loaded data on error
        setError(
          err instanceof ApiError
            ? err.message
            : 'Could not load your library. Please try again.',
        );
        setInitialLoaded(true);
      } finally {
        if (!opts?.signal?.aborted) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!token) return;
    const ctrl = new AbortController();
    void loadFirstPage({ signal: ctrl.signal });
    return () => ctrl.abort();
  }, [token, loadFirstPage]);

  const handleLoadMore = useCallback(async () => {
    if (!token || loadingMore) return;
    const fetchVideos = (filter === 'all' || filter === 'video') && videoHasMore;
    const fetchImages = (filter === 'all' || filter === 'image') && imageHasMore;
    if (!fetchVideos && !fetchImages) return;

    setLoadingMore(true);
    setError(null);
    try {
      const [vRes, iRes] = await Promise.all([
        fetchVideos ? listVideoJobs(token, PAGE_SIZE, videoOffset) : Promise.resolve(null),
        fetchImages ? listGenerations(token, 'image', PAGE_SIZE, imageOffset) : Promise.resolve(null),
      ]);
      if (vRes) {
        setVideos((prev) => mergeById(prev, vRes.data));
        setVideoOffset((prev) => prev + vRes.data.length);
        setVideoHasMore(vRes.hasMore);
      }
      if (iRes) {
        setImages((prev) => mergeById(prev, iRes.data));
        setImageOffset((prev) => prev + iRes.data.length);
        setImageHasMore(iRes.hasMore);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not load more items. Please try again.',
      );
    } finally {
      setLoadingMore(false);
    }
  }, [token, loadingMore, filter, videoHasMore, imageHasMore, videoOffset, imageOffset]);

  const activeVideosRef = useRef<VideoJobItem[]>([]);
  const activeImagesRef = useRef<GenerationItem[]>([]);
  activeVideosRef.current = useMemo(() => videos.filter((v) => isActiveStatus(v.status)), [videos]);
  activeImagesRef.current = useMemo(() => images.filter((i) => isActiveStatus(i.status)), [images]);

  const hasActiveJobs = useMemo(
    () => videos.some((v) => isActiveStatus(v.status)) || images.some((i) => isActiveStatus(i.status)),
    [videos, images],
  );

  // Poll ONLY individual active jobs so Load more pages are never wiped or lost
  useEffect(() => {
    if (!token || !hasActiveJobs) return;
    let cancelled = false;

    const pollActive = async () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      const vTargets = activeVideosRef.current;
      const iTargets = activeImagesRef.current;
      if (!vTargets.length && !iTargets.length) return;

      const [vResults, iResults] = await Promise.all([
        Promise.allSettled(vTargets.map((v) => getVideoJob(v.id, token))),
        Promise.allSettled(iTargets.map((i) => getGeneration(i.id, token))),
      ]);
      if (cancelled) return;

      const updatedVideos: VideoJobItem[] = [];
      for (const res of vResults) {
        if (res.status === 'fulfilled' && res.value?.id) updatedVideos.push(res.value);
      }
      if (updatedVideos.length > 0) {
        setVideos((prev) => mergeById(prev, updatedVideos));
      }

      const updatedImages: GenerationItem[] = [];
      for (const res of iResults) {
        if (res.status === 'fulfilled' && res.value?.id) updatedImages.push(res.value);
      }
      if (updatedImages.length > 0) {
        setImages((prev) => mergeById(prev, updatedImages));
      }
    };

    const timer = window.setInterval(() => void pollActive(), 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token, hasActiveJobs]);

  const totalLoadedCount = videos.length + images.length;

  // Build unified, cached-prompt-aware stacks
  const allItems = useMemo<UnifiedItem[]>(() => {
    const list: UnifiedItem[] = [
      ...videos.map((data) => ({
        kind: 'video' as const,
        id: data.id,
        createdAt: data.created_at || '',
        createdMs: parseTimestampMs(data.created_at),
        data,
      })),
      ...images.map((data) => ({
        kind: 'image' as const,
        id: data.id,
        createdAt: data.created_at || '',
        createdMs: parseTimestampMs(data.created_at),
        data,
      })),
    ];
    list.sort((a, b) => b.createdMs - a.createdMs || (b.id > a.id ? 1 : -1));
    return list;
  }, [videos, images]);

  const filteredItems = useMemo<UnifiedItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filter === 'video' && item.kind !== 'video') return false;
      if (filter === 'image' && item.kind !== 'image') return false;

      if (statusFilter === 'done' && item.data.status !== 'done') return false;
      if (statusFilter === 'processing' && !isActiveStatus(item.data.status)) return false;
      if (statusFilter === 'failed' && item.data.status !== 'failed') return false;

      if (q) {
        const cached = getCachedJobPrompt(userKey, item.id);
        const promptText = (cached?.prompt || '').toLowerCase();
        const modelRaw = (item.data.model || '').toLowerCase();
        const modelName = resolveModelDisplayName(
          item.data.model,
          videoModels,
          imageModels,
        ).toLowerCase();
        if (
          !promptText.includes(q) &&
          !modelRaw.includes(q) &&
          !modelName.includes(q) &&
          !item.id.toLowerCase().includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [allItems, filter, statusFilter, searchQuery, userKey, videoModels, imageModels]);

  const buildStacks = useCallback(
    (source: UnifiedItem[], order: 'newest' | 'oldest' = 'newest'): LibraryStack[] => {
      const groups = new Map<string, UnifiedItem[]>();
      for (const item of source) {
        const cached = getCachedJobPrompt(userKey, item.id);
        const promptText = cached?.prompt ? normalizePromptKey(cached.prompt) : '';
        // Only stack when prompt exists in THIS user's cache
        const key = promptText
          ? `${item.kind}::${item.data.model || ''}::${promptText}`
          : `single::${item.kind}::${item.id}`;
        const bucket = groups.get(key);
        if (bucket) bucket.push(item);
        else groups.set(key, [item]);
      }

      const stacks: LibraryStack[] = [];
      for (const [key, groupItems] of groups.entries()) {
        // Oldest -> newest for Detail view (Take 1, 2, 3...)
        const sortedAsc = [...groupItems].sort(
          (a, b) => a.createdMs - b.createdMs || (a.id > b.id ? 1 : -1),
        );
        const representative = sortedAsc[sortedAsc.length - 1];
        stacks.push({ key, representative, items: sortedAsc, count: sortedAsc.length });
      }
      stacks.sort((a, b) =>
        order === 'oldest'
          ? a.representative.createdMs - b.representative.createdMs
          : b.representative.createdMs - a.representative.createdMs,
      );
      return stacks;
    },
    [userKey],
  );

  const visibleStacks = useMemo(
    () => buildStacks(filteredItems, sortOrder),
    [buildStacks, filteredItems, sortOrder],
  );
  const fullStackMap = useMemo(() => {
    const map = new Map<string, LibraryStack>();
    for (const s of buildStacks(allItems)) map.set(s.key, s);
    return map;
  }, [buildStacks, allItems]);

  // Separate active ("In progress") jobs above date groups (G3)
  const { inProgressStacks, dayGroups } = useMemo(() => {
    const activeStacks: LibraryStack[] = [];
    const order: string[] = [];
    const map = new Map<string, { label: string; stacks: LibraryStack[] }>();
    for (const stack of visibleStacks) {
      if (isActiveStatus(stack.representative.data.status)) {
        activeStacks.push(stack);
        continue;
      }
      const dayKey = localDayKey(stack.representative.createdMs);
      if (!map.has(dayKey)) {
        order.push(dayKey);
        map.set(dayKey, { label: formatDayHeading(stack.representative.createdMs), stacks: [] });
      }
      map.get(dayKey)!.stacks.push(stack);
    }
    return {
      inProgressStacks: activeStacks,
      dayGroups: order.map((key) => ({ key, ...map.get(key)! })),
    };
  }, [visibleStacks]);

  const selectedStack = selectedStackKey ? fullStackMap.get(selectedStackKey) || null : null;
  const clampedTakeIdx = selectedStack
    ? Math.min(Math.max(activeTakeIdx, 0), selectedStack.items.length - 1)
    : 0;
  const clampedCompareIdx = selectedStack
    ? Math.min(Math.max(compareRightIdx, 0), selectedStack.items.length - 1)
    : 0;
  const activeDetailItem = selectedStack ? selectedStack.items[clampedTakeIdx] : null;
  const activeDetailCached: PromptCacheEntry | null = activeDetailItem
    ? getCachedJobPrompt(userKey, activeDetailItem.id)
    : null;

  const openStackDetail = (stack: LibraryStack) => {
    const full = fullStackMap.get(stack.key) || stack;
    const newestIdx = Math.max(0, full.items.length - 1);
    const prevIdx = Math.max(0, newestIdx - 1);
    setSelectedStackKey(full.key);
    setActiveTakeIdx(newestIdx);
    setCompareRightIdx(prevIdx);
    setCompareMode(full.items.length >= 2);
    setConfirmCancelId(null);
    setCopiedPrompt(false);
    setResolvedMediaMap({});
  };

  const handleCloseDetail = () => {
    setSelectedStackKey(null);
    setConfirmCancelId(null);
    setCopiedPrompt(false);
    setResolvedMediaMap({});
  };

  const handleResolvedDetailMedia = useCallback(
    (itemId: string, info: { url: string; contentType: string } | null) => {
      setResolvedMediaMap((prev) => {
        if (!info) {
          if (!(itemId in prev)) return prev;
          const next = { ...prev };
          delete next[itemId];
          return next;
        }
        return { ...prev, [itemId]: info };
      });
    },
    [],
  );

  const handleCancel = async (item: UnifiedItem) => {
    if (!token) return;
    setCancellingId(item.id);
    setError(null);
    try {
      if (item.kind === 'video') {
        await cancelVideoJob(item.id, token);
        const latest = await getVideoJob(item.id, token).catch(() => null);
        if (latest) {
          setVideos((prev) => mergeById(prev, [latest]));
        } else {
          setVideos((prev) => prev.map((v) => (v.id === item.id ? { ...v, status: 'failed' } : v)));
        }
      } else {
        await cancelGeneration(item.id, token);
        const latest = await getGeneration(item.id, token).catch(() => null);
        if (latest) {
          setImages((prev) => mergeById(prev, [latest]));
        } else {
          setImages((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: 'failed' } : i)));
        }
      }
      setConfirmCancelId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel job.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCopyPrompt = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const scrollMobileToTake = (idx: number, behavior: ScrollBehavior = 'smooth') => {
    setActiveTakeIdx(idx);
    const el = mobileStripRef.current;
    if (!el) return;
    const target = el.children[idx] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior, inline: 'center', block: 'nearest' });
    }
  };

  useEffect(() => {
    if (!selectedStackKey) return;
    const id = window.requestAnimationFrame(() => {
      const el = mobileStripRef.current;
      if (!el) return;
      const target = el.children[activeTakeIdx] as HTMLElement | undefined;
      if (target) target.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(id);
    // Only snap when opening a stack
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStackKey]);

  const handleMobileScroll = () => {
    const el = mobileStripRef.current;
    if (!el || !selectedStack) return;
    const width = el.clientWidth;
    if (width <= 0) return;
    const idx = Math.round(el.scrollLeft / width);
    const clamped = Math.min(Math.max(idx, 0), selectedStack.items.length - 1);
    if (clamped !== activeTakeIdx) setActiveTakeIdx(clamped);
  };

  const canLoadMore =
    filter === 'video'
      ? videoHasMore
      : filter === 'image'
        ? imageHasMore
        : videoHasMore || imageHasMore;

  const activeDetailMedia = activeDetailItem ? resolvedMediaMap[activeDetailItem.id] || null : null;
  const activeDetailExt =
    activeDetailItem && activeDetailMedia
      ? extensionFromContentType(activeDetailMedia.contentType, activeDetailItem.kind)
      : null;

  const resolveModelName = useCallback(
    (modelId: string | null | undefined) =>
      resolveModelDisplayName(modelId, videoModels, imageModels),
    [videoModels, imageModels],
  );

  const detailSettingsRows = useMemo(() => {
    if (!activeDetailItem) return [];
    const rows: Array<{ label: string; value: string }> = [];
    const model = activeDetailItem.data.model;
    if (model) {
      rows.push({
        label: 'Model',
        value: resolveModelName(model),
      });
    }
    if (activeDetailItem.kind === 'video') {
      if (activeDetailItem.data.aspect_ratio) {
        rows.push({ label: 'Aspect ratio', value: activeDetailItem.data.aspect_ratio });
      }
      if (activeDetailItem.data.seconds) {
        rows.push({ label: 'Duration', value: `${activeDetailItem.data.seconds}s` });
      }
      if (activeDetailItem.data.resolution) {
        rows.push({ label: 'Resolution', value: activeDetailItem.data.resolution });
      }
      if (activeDetailItem.data.mode) {
        rows.push({ label: 'Mode', value: activeDetailItem.data.mode });
      }
    } else if (activeDetailCached?.aspectRatio) {
      rows.push({ label: 'Aspect ratio', value: activeDetailCached.aspectRatio });
    }

    const cachedSettings = activeDetailCached?.settings;
    if (cachedSettings && typeof cachedSettings === 'object') {
      const seenLabels = new Set(rows.map((r) => r.label.toLowerCase()));
      for (const [k, v] of Object.entries(cachedSettings)) {
        if (v === undefined || v === null || v === '') continue;
        const label = humanizeFieldName(k);
        if (seenLabels.has(label.toLowerCase())) continue;
        rows.push({ label, value: formatSettingValue(v) });
      }
    }
    return rows;
  }, [activeDetailItem, activeDetailCached, resolveModelName]);

  if (!token) {
    return (
      <div className="flex min-h-[calc(100dvh-var(--header-h))] flex-col items-center justify-center bg-transparent px-4 pb-28 pt-10 text-center">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-6">
          {/* Fanned unified flagship preview plates */}
          <div className="bq-card-enter relative flex h-[180px] w-[268px] items-center justify-center" aria-hidden="true">
            <div className="bq-card-media absolute h-[142px] w-[112px] -translate-x-[58px] translate-y-2 -rotate-[11deg]">
              <img
                src={CREATIVE_MOODS[3].image}
                alt=""
                className="h-full w-full object-cover opacity-80"
              />
            </div>
            <div className="bq-card-media absolute h-[142px] w-[112px] translate-x-[62px] translate-y-2 rotate-[11deg]">
              <img
                src={SCREEN_ART.libraryEmpty.src}
                alt=""
                style={{ objectPosition: SCREEN_ART.libraryEmpty.position }}
                className="h-full w-full object-cover opacity-80"
              />
            </div>
            <div className="bq-card-media relative z-10 h-[156px] w-[124px] shadow-[0_24px_56px_rgba(0,0,0,0.85)]">
              <CornerTicks />
              <img
                src={SCREEN_ART.libraryArchive.src}
                alt={SCREEN_ART.libraryArchive.alt}
                style={{ objectPosition: SCREEN_ART.libraryArchive.position }}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="space-y-2">
            <h1 className="text-[22px] font-bold uppercase tracking-[-0.02em] text-[var(--ink)]">
              Assets
            </h1>
            <p className="text-[14px] text-[var(--muted)]">
              Sign in to view your generated videos and images.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to access your library.')}
            className="studio-btn-primary h-11 px-7 text-[13px] font-bold uppercase tracking-[0.02em] cursor-pointer"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  const activeFilterLabel =
    filter === 'video' ? 'Video' : filter === 'image' ? 'Image' : 'All assets';
  const activeFilterCount =
    filter === 'video' ? videos.length : filter === 'image' ? images.length : totalLoadedCount;

  return (
    <div className="flex min-h-[calc(100dvh-var(--header-h))] flex-col bg-transparent text-[var(--ink)] lg:flex-row">
      {/* Desktop flush full-height left frosted glass sidebar (strictly real API filters) */}
      <aside
        aria-label="Asset filters"
        className="liquid-glass-surface-subtle hidden lg:sticky lg:top-[var(--header-h)] lg:flex lg:h-[calc(100dvh-var(--header-h))] lg:w-[220px] lg:shrink-0 lg:flex-col lg:border-0 lg:border-r lg:border-dotted lg:border-white/12 lg:px-3 lg:py-5"
      >
        <div className="mb-4 flex items-center justify-between px-2.5">
          <h1 className="text-[15px] font-bold uppercase tracking-[0.01em] text-[var(--ink)]">
            Assets
          </h1>
          <button
            type="button"
            onClick={() => void loadFirstPage()}
            disabled={loading}
            aria-label="Refresh library"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="flex flex-col gap-0.5" role="tablist" aria-label="Filter library">
          {(
            [
              { id: 'all', label: 'All assets', count: totalLoadedCount },
              { id: 'video', label: 'Video', count: videos.length },
              { id: 'image', label: 'Image', count: images.length },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`flex h-9 w-full items-center justify-between rounded-[9px] border border-dotted px-2.5 text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                  active
                    ? 'border-[rgba(215,255,0,0.42)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:border-white/14 hover:bg-white/[0.06] hover:text-[var(--ink)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main canvas */}
      <div className="bq-page-dock-safe min-w-0 flex-1 px-4 pt-5 sm:px-6 lg:px-8 lg:pb-14 lg:pt-6">
        {/* Desktop canvas top header bar */}
        <div className="mb-6 hidden items-center justify-between border-b border-dotted border-white/14 pb-4 lg:flex">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              {activeFilterLabel}
            </h2>
            <span className="font-mono text-[12px] tabular-nums text-[var(--muted)]">
              {activeFilterCount}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenStudio('image')}
              className="studio-btn-secondary h-8 px-3 text-[12px] font-semibold cursor-pointer"
            >
              Create image
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio('video')}
              className="studio-btn-primary h-8 px-3 text-[12px] font-bold uppercase tracking-[0.02em] cursor-pointer"
            >
              Create video
            </button>
          </div>
        </div>

        {/* Mobile / tablet header & segmented filter */}
        <div className="mb-5 flex flex-col gap-3 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[20px] font-extrabold uppercase tracking-[-0.02em] text-[var(--ink)]">
              Assets
            </h1>
            <button
              type="button"
              onClick={() => void loadFirstPage()}
              disabled={loading}
              aria-label="Refresh library"
              className="studio-btn-secondary inline-flex h-10 w-10 items-center justify-center cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.7} aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="studio-segmented w-full" role="tablist" aria-label="Filter library">
            {(
              [
                { id: 'all', label: `All (${totalLoadedCount})` },
                { id: 'video', label: `Video (${videos.length})` },
                { id: 'image', label: `Image (${images.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                data-active={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className="studio-seg-btn flex-1 cursor-pointer"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main content column */}
        <div className="space-y-5">
          {/* Compact Search, Status Filter & Sort Bar */}
          {totalLoadedCount > 0 && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-[340px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('library.searchPlaceholder')}
                  aria-label={t('library.searchPlaceholder')}
                  className="studio-input h-[40px] w-full rounded-[10px] pl-9 pr-9 text-[13px]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[7px] text-[var(--muted)] hover:bg-white/[0.08] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
                {(
                  [
                    { id: 'all', label: t('library.statusAll') },
                    { id: 'done', label: t('library.statusDone') },
                    { id: 'processing', label: t('library.statusProcessing') },
                    { id: 'failed', label: t('library.statusFailed') },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    data-selected={statusFilter === chip.id}
                    onClick={() => setStatusFilter(chip.id)}
                    className="bq-chip min-h-[36px] shrink-0 px-3 text-[12px] cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
                  aria-label="Toggle sort order"
                  className="bq-chip min-h-[36px] shrink-0 px-3 text-[12px] cursor-pointer"
                >
                  <ArrowUpDown className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
                  <span>{sortOrder === 'newest' ? t('library.sortNewest') : t('library.sortOldest')}</span>
                </button>
              </div>
            </div>
          )}
          {/* Error state (preserves already loaded data) */}
          {error && (
            <ErrorState
              message={error}
              onRetry={() => void loadFirstPage()}
              retryLabel="Retry"
            />
          )}

          {/* Loading skeleton grid matching contact sheet */}
          {!initialLoaded && loading ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  style={staggerStyle(idx)}
                  className="bq-card-media bq-card-enter overflow-hidden"
                >
                  <Skeleton className="aspect-[3/4] w-full rounded-[14px]" />
                  <div className="space-y-1.5 px-3 py-2.5">
                    <Skeleton className="h-3.5 w-3/4 rounded-[5px]" />
                    <Skeleton className="h-3 w-1/2 rounded-[5px]" />
                  </div>
                </div>
              ))}
            </div>
          ) : totalLoadedCount === 0 && !error ? (
            /* Unified centered fanned plates empty state */
            <div className="bq-card-enter flex min-h-[calc(100dvh-var(--header-h)-210px)] flex-col items-center justify-center gap-6 py-12 text-center">
              <div className="relative flex h-[180px] w-[268px] items-center justify-center" aria-hidden="true">
                <div className="bq-card-media absolute h-[142px] w-[112px] -translate-x-[62px] translate-y-2.5 -rotate-[12deg]">
                  <img
                    src={SCREEN_ART.libraryArchive.src}
                    alt=""
                    style={{ objectPosition: SCREEN_ART.libraryArchive.position }}
                    className="h-full w-full object-cover opacity-80"
                  />
                </div>
                <div className="bq-card-media absolute h-[142px] w-[112px] translate-x-[62px] translate-y-2.5 rotate-[12deg]">
                  <img
                    src={CREATIVE_MOODS[3].image}
                    alt=""
                    className="h-full w-full object-cover opacity-80"
                  />
                </div>
                <div className="bq-card-media relative z-10 h-[158px] w-[126px] shadow-[0_26px_60px_rgba(0,0,0,0.85)]">
                  <CornerTicks />
                  <img
                    src={SCREEN_ART.libraryEmpty.src}
                    alt={SCREEN_ART.libraryEmpty.alt}
                    style={{ objectPosition: SCREEN_ART.libraryEmpty.position }}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Nothing here yet
                </p>
                <p className="text-[13.5px] text-[var(--muted)]">
                  Generated videos and images will appear in your archive.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenStudio('video')}
                  className="studio-btn-primary h-[42px] px-5 text-[13px] font-bold uppercase tracking-[0.02em] cursor-pointer"
                >
                  Start generating
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStudio('image')}
                  className="studio-btn-secondary h-[42px] px-5 text-[13px] font-semibold cursor-pointer"
                >
                  Create image
                </button>
              </div>
            </div>
          ) : visibleStacks.length === 0 ? (
            <div className="bq-panel bq-card-enter flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
              <CornerTicks />
              <p className="text-[14px] text-[var(--muted)]">
                {searchQuery.trim() || statusFilter !== 'all'
                  ? t('library.noMatches')
                  : filter === 'video'
                    ? 'No videos in your library yet.'
                    : 'No images in your library yet.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setStatusFilter('all');
                  setSearchQuery('');
                  setSortOrder('newest');
                }}
                className="studio-btn-secondary h-[42px] px-5 text-[13px] font-semibold cursor-pointer"
              >
                {t('library.clearFilters')}
              </button>
            </div>
          ) : (
          <div className="space-y-8">
            {[
              ...(inProgressStacks.length > 0
                ? [{ key: '__in_progress__', label: 'In progress', stacks: inProgressStacks }]
                : []),
              ...dayGroups,
            ].map((group) => (
              <section key={group.key} className="space-y-3">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  {group.label}
                </h2>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-4">
                  {group.stacks.map((stack, stackIdx) => {
                    const item = stack.representative;
                    const cached = getCachedJobPrompt(userKey, item.id);
                    const isVideo = item.kind === 'video';
                    const ready = isMediaReady(item);
                    const active = isActiveStatus(item.data.status);
                    const failed = item.data.status === 'failed';
                    const aspectRatio = isVideo
                      ? item.data.aspect_ratio || '16:9'
                      : cached?.aspectRatio || '3:4';
                    const costText = formatCreditNumber(item.data.cost, creditsPerBdt, 'cost');
                    const displayTitle =
                      cached?.prompt?.trim() || resolveModelName(item.data.model);

                    return (
                      <article
                        key={stack.key}
                        style={staggerStyle(stackIdx)}
                        className="bq-card-media bq-card-enter group overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => openStackDetail(stack)}
                          className="relative block w-full overflow-hidden bg-[var(--surface-subtle)] text-left cursor-pointer"
                          style={{
                            aspectRatio: aspectRatioToCss(aspectRatio, isVideo ? '16 / 9' : '3 / 4'),
                          }}
                        >
                          {ready ? (
                            isVideo ? (
                              <VideoPosterTile id={item.id} />
                            ) : (
                              <LazyImageThumb
                                id={item.id}
                                token={token}
                                queue={queueRef.current!}
                              />
                            )
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center">
                              {active && (
                                <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                              )}
                              {failed && (
                                <XCircle className="h-5 w-5 text-[var(--danger)]" strokeWidth={1.75} aria-hidden="true" />
                              )}
                              <span className="text-[12px] font-medium text-[var(--muted)]">
                                {formatStatusLabel(item.data.status)}
                              </span>
                            </div>
                          )}

                          {stack.count > 1 && (
                            <span className="absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-[var(--radius-chip)] border border-dotted border-white/22 bg-[rgba(12,12,16,0.92)] px-2 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink)]">
                              <Layers className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                              <span>{stack.count}</span>
                            </span>
                          )}
                        </button>

                        {/* G1: 1-line prompt (fallback model name) + 5s ৳80 (no Ready badge on done cards) */}
                        <div className="space-y-0.5 border-t border-dotted border-white/10 px-3 py-2.5">
                          <p
                            dir="auto"
                            className="truncate text-[13.5px] font-semibold text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]"
                          >
                            {displayTitle}
                          </p>
                          <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--muted)]">
                            <span className="font-mono tabular-nums">
                              {isVideo ? `${item.data.seconds}s` : 'Image'} · ৳{costText}
                            </span>
                            {(active || failed) && <StatusIndicator status={item.data.status} />}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}

            {canLoadMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="studio-btn-secondary inline-flex min-h-[44px] items-center gap-2 px-6 text-[14px] cursor-pointer"
                >
                  {loadingMore && (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{loadingMore ? 'Loading…' : 'Load more'}</span>
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Full-Screen Detail Dialog (A5, G4) */}
      <StudioDialog
        open={Boolean(selectedStack && activeDetailItem)}
        fullBleed
        title={activeDetailItem ? resolveModelName(activeDetailItem.data.model) : ''}
        subtitle={
          activeDetailItem ? formatDateTimeLocal(activeDetailItem.createdMs) : undefined
        }
        badge={
          activeDetailItem?.kind === 'video' ? (
            <Clapperboard className="h-4 w-4" strokeWidth={1.6} />
          ) : (
            <ImageIcon className="h-4 w-4" strokeWidth={1.6} />
          )
        }
        onClose={handleCloseDetail}
      >
        {selectedStack && activeDetailItem && (
          <div className="grid min-h-[calc(100dvh-var(--header-h))] w-full grid-cols-1 lg:grid-cols-[1.45fr_0.55fr]">
            {/* Media / Takes Compare Stage */}
            <div className="flex flex-col justify-center gap-4 bg-[rgba(10,10,14,0.94)] p-4 sm:p-6 lg:border-r lg:border-dotted lg:border-white/12 lg:p-8">
              {selectedStack.count > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Take selector buttons (oldest -> newest) */}
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                    {selectedStack.items.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        data-selected={clampedTakeIdx === idx}
                        onClick={() => scrollMobileToTake(idx)}
                        className="studio-chip shrink-0 font-mono text-[12px] tabular-nums"
                      >
                        Take {idx + 1}
                      </button>
                    ))}
                  </div>

                  {/* Desktop side-by-side compare toggle */}
                  <button
                    type="button"
                    data-selected={compareMode}
                    onClick={() => {
                      setCompareMode((prev) => {
                        const next = !prev;
                        if (next && clampedCompareIdx === clampedTakeIdx) {
                          setCompareRightIdx(clampedTakeIdx === 0 ? 1 : clampedTakeIdx - 1);
                        }
                        return next;
                      });
                    }}
                    className="studio-chip hidden shrink-0 gap-1.5 lg:inline-flex"
                  >
                    <Columns2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>Compare</span>
                  </button>
                </div>
              )}

              {/* Desktop view: single or side-by-side compare */}
              <div className="hidden lg:block">
                {selectedStack.count > 1 && compareMode ? (
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { label: 'Left', idx: clampedTakeIdx, onChange: setActiveTakeIdx },
                      { label: 'Right', idx: clampedCompareIdx, onChange: setCompareRightIdx },
                    ].map((pane) => {
                      const paneItem = selectedStack.items[pane.idx];
                      return (
                        <div key={pane.label} className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
                              Take {pane.idx + 1}
                            </span>
                            <select
                              aria-label={`${pane.label} take`}
                              value={pane.idx}
                              onChange={(e) => pane.onChange(Number(e.target.value))}
                              className="studio-input h-9 px-2.5 text-[12.5px]"
                            >
                              {selectedStack.items.map((opt, optIdx) => (
                                <option key={opt.id} value={optIdx}>
                                  Take {optIdx + 1} · {formatStatusLabel(opt.data.status)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="bq-panel-stage flex min-h-[280px] items-center justify-center p-2">
                            <CornerTicks />
                            <DetailMedia
                              item={paneItem}
                              token={token}
                              queue={queueRef.current!}
                              onResolved={handleResolvedDetailMedia}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center justify-center">
                    <DetailMedia
                      item={activeDetailItem}
                      token={token}
                      queue={queueRef.current!}
                      onResolved={handleResolvedDetailMedia}
                    />
                  </div>
                )}
              </div>

              {/* Mobile view: horizontal swipe + Prev/Next */}
              <div className="lg:hidden">
                {selectedStack.count > 1 ? (
                  <div className="space-y-3">
                    <div
                      ref={mobileStripRef}
                      onScroll={handleMobileScroll}
                      className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
                    >
                      {selectedStack.items.map((t, idx) => (
                        <div
                          key={t.id}
                          className="flex w-full shrink-0 snap-center items-center justify-center px-1"
                        >
                          {t.kind === 'video' && idx !== clampedTakeIdx ? (
                            <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-dotted border-white/14 bg-[rgba(12,12,16,0.82)] text-[var(--muted)]">
                              <Play className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
                              <span className="font-mono text-[12px] tabular-nums">Take {idx + 1}</span>
                            </div>
                          ) : (
                            <DetailMedia
                              item={t}
                              token={token}
                              queue={queueRef.current!}
                              onResolved={handleResolvedDetailMedia}
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={clampedTakeIdx <= 0}
                        onClick={() => scrollMobileToTake(Math.max(0, clampedTakeIdx - 1))}
                        className="studio-btn-secondary inline-flex h-11 items-center gap-1.5 px-4 text-[14px] cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>Prev</span>
                      </button>
                      <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
                        Take {clampedTakeIdx + 1} / {selectedStack.count}
                      </span>
                      <button
                        type="button"
                        disabled={clampedTakeIdx >= selectedStack.count - 1}
                        onClick={() =>
                          scrollMobileToTake(Math.min(selectedStack.count - 1, clampedTakeIdx + 1))
                        }
                        className="studio-btn-secondary inline-flex h-11 items-center gap-1.5 px-4 text-[14px] cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center">
                    <DetailMedia
                      item={activeDetailItem}
                      token={token}
                      queue={queueRef.current!}
                      onResolved={handleResolvedDetailMedia}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Actions */}
            <div className="flex flex-col justify-between gap-6 bg-[var(--bg)] p-5 pb-[max(28px,env(safe-area-inset-bottom))] sm:p-7">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <StatusIndicator status={activeDetailItem.data.status} />
                </div>

                {/* Refund shown ONLY on failed when refunded_credits > 0 */}
                {activeDetailItem.data.status === 'failed' &&
                  typeof activeDetailItem.data.refunded_credits === 'number' &&
                  activeDetailItem.data.refunded_credits > 0 && (
                    <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-dotted border-[var(--ok)]/40 bg-[var(--ok-bg)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--ok)] tabular-nums">
                      <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        Refunded ৳{formatCreditNumber(activeDetailItem.data.refunded_credits, creditsPerBdt, 'balance')}
                      </span>
                    </div>
                  )}

                <div className="space-y-2 border-t border-dotted border-white/14 pt-4">
                  <p className="text-[12px] font-medium text-[var(--muted)]">Prompt</p>
                  {activeDetailCached?.prompt?.trim() ? (
                    <p dir="auto" className="text-[14px] leading-relaxed text-[var(--ink)]">
                      {activeDetailCached.prompt}
                    </p>
                  ) : (
                    <p className="text-[14px] text-[var(--muted)]">{MISSING_PROMPT_TEXT}</p>
                  )}
                </div>

                {/* Settings & Details (Date is in subtitle; Cost shown once here — G4) */}
                <div className="space-y-2 border-t border-dotted border-white/14 pt-4">
                  <p className="text-[12px] font-medium text-[var(--muted)]">Details</p>
                  <dl className="space-y-1.5 text-[14px]">
                    {detailSettingsRows.map((row) => (
                      <div key={row.label} className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-[var(--muted)]">{row.label}</dt>
                        <dd className="flex items-center justify-end gap-2 break-words text-right font-mono tabular-nums text-[var(--ink)]">
                          {row.label === 'Model' && (
                            <ModelLogo
                              modelId={activeDetailItem.data.model}
                              modelName={row.value}
                              kind={activeDetailItem.kind}
                              size={16}
                            />
                          )}
                          <span>{row.value}</span>
                        </dd>
                      </div>
                    ))}
                    <div className="flex items-start justify-between gap-4">
                      <dt className="shrink-0 text-[var(--muted)]">Cost</dt>
                      <dd className="text-right font-mono tabular-nums text-[var(--ink)]">
                        ৳{formatCreditNumber(activeDetailItem.data.cost, creditsPerBdt, 'cost')}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Actions (strictly NO delete, share, or favorite) */}
              <div className="flex flex-col gap-2.5 border-t border-dotted border-white/14 pt-5">
                <button
                  type="button"
                  onClick={() => {
                    const target = activeDetailItem;
                    const cached = getCachedJobPrompt(userKey, target.id);
                    const mergedSettings: Record<string, unknown> = {
                      ...(cached?.settings && typeof cached.settings === 'object' ? cached.settings : {}),
                      ...(target.kind === 'video'
                        ? {
                            seconds: target.data.seconds,
                            resolution: target.data.resolution,
                          }
                        : {}),
                    };
                    handleCloseDetail();
                    onRecreate({
                      kind: target.kind,
                      prompt: cached?.prompt,
                      model: target.data.model || undefined,
                      aspectRatio:
                        target.kind === 'video'
                          ? target.data.aspect_ratio || undefined
                          : cached?.aspectRatio,
                      settings: Object.keys(mergedSettings).length > 0 ? mergedSettings : undefined,
                    });
                  }}
                  className="studio-btn-primary flex h-12 w-full items-center justify-center gap-2 px-5 text-[14px] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Use again</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  {activeDetailMedia && activeDetailExt ? (
                    <a
                      href={activeDetailMedia.url}
                      download={`boooqd-${activeDetailItem.id}.${activeDetailExt}`}
                      aria-label="Download"
                      title="Download"
                      className="studio-btn-secondary flex h-11 items-center justify-center"
                    >
                      <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-label="Download"
                      title="Download"
                      className="studio-btn-secondary flex h-11 items-center justify-center"
                    >
                      <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!activeDetailCached?.prompt?.trim()}
                    onClick={() => {
                      if (activeDetailCached?.prompt?.trim()) {
                        void handleCopyPrompt(activeDetailCached.prompt);
                      }
                    }}
                    aria-label={copiedPrompt ? 'Copied prompt' : 'Copy prompt'}
                    title={copiedPrompt ? 'Copied prompt' : 'Copy prompt'}
                    className="studio-btn-secondary flex h-11 items-center justify-center cursor-pointer"
                  >
                    {copiedPrompt ? (
                      <Check className="h-4 w-4 text-[var(--ok)]" strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Cancel requires inline confirmation */}
                {isActiveStatus(activeDetailItem.data.status) && (
                  confirmCancelId === activeDetailItem.id ? (
                    <div className="space-y-2 rounded-[var(--radius-control)] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] p-3">
                      <p className="text-[13px] font-medium text-[var(--danger)]">
                        Cancel this job?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={cancellingId === activeDetailItem.id}
                          onClick={() => void handleCancel(activeDetailItem)}
                          className="h-10 rounded-[var(--radius-control)] bg-[var(--danger)] px-3 text-[14px] font-semibold text-white cursor-pointer disabled:bg-white/[0.06] disabled:text-[var(--muted)] disabled:cursor-not-allowed"
                        >
                          {cancellingId === activeDetailItem.id ? 'Cancelling…' : 'Confirm cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={cancellingId === activeDetailItem.id}
                          onClick={() => setConfirmCancelId(null)}
                          className="studio-btn-secondary h-10 px-3 text-[13px] cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(activeDetailItem.id)}
                      className="h-11 w-full rounded-[var(--radius-control)] border-0 bg-[var(--danger-bg)]/60 px-5 text-[13.5px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-bg)] cursor-pointer"
                    >
                      Cancel job
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}
      </StudioDialog>
    </div>
  );
}
