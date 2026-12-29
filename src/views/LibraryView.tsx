import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { CalligraphicFlourish, ViewfinderCorners } from '../components/MotionChrome';
import { StudioDialog } from '../components/ShellChrome';
import {
  ApiError,
  cancelGeneration,
  cancelVideoJob,
  fetchAuthedMediaBlob,
  formatCreditNumber,
  listGenerations,
  listVideoJobs,
} from '../lib/api';
import { aspectRatioToCss } from '../lib/aspect';
import { useAuth } from '../lib/auth';
import { formatModelName } from '../lib/schema';
import { getCachedJobPrompt } from '../lib/storage';
import type { GenerationItem, VideoJobItem } from '../types/studio';

type LibraryFilter = 'all' | 'video' | 'image' | 'active';

type UnifiedItem =
  | { kind: 'video'; id: string; createdAt: string; data: VideoJobItem }
  | { kind: 'image'; id: string; createdAt: string; data: GenerationItem };

function isActiveStatus(status: string): boolean {
  return status === 'queued' || status === 'sending' || status === 'running';
}

function MediaThumb({
  kind,
  id,
  token,
  controls = false,
  onResolvedUrl,
}: {
  kind: 'video' | 'asset';
  id: string;
  token: string;
  controls?: boolean;
  onResolvedUrl?: (url: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    let created: string | null = null;
    setFailed(false);
    fetchAuthedMediaBlob(kind, id, token, ctrl.signal)
      .then((res) => {
        created = res.url;
        setUrl(res.url);
        onResolvedUrl?.(res.url);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => {
      ctrl.abort();
      if (created) URL.revokeObjectURL(created);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id, token]);

  if (failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--surface-subtle)] px-3 text-center text-[12px] text-[var(--muted)]">
        <AlertCircle className="h-5 w-5 opacity-70" />
        <span>Media unavailable</span>
      </div>
    );
  }

  if (!url) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--surface-subtle)] text-[var(--muted)]">
        <Loader2 className="h-5 w-5 animate-spin opacity-60" />
      </div>
    );
  }

  return kind === 'video' ? (
    <video
      src={url}
      controls={controls}
      muted={!controls}
      playsInline
      preload="metadata"
      className={controls ? 'max-h-[78vh] w-full object-contain' : 'h-full w-full object-cover'}
    />
  ) : (
    <img
      src={url}
      alt="Generated output"
      className={controls ? 'max-h-[78vh] w-full object-contain' : 'h-full w-full object-cover'}
    />
  );
}

export function LibraryView({
  creditsPerBdt,
  onRequireAuth,
  onOpenStudio,
  onRecreate,
}: {
  creditsPerBdt: number | null;
  onRequireAuth: (note?: string) => void;
  onOpenStudio: (kind: 'video' | 'image') => void;
  onRecreate: (payload: {
    kind: 'video' | 'image';
    prompt?: string;
    model?: string;
    aspectRatio?: string;
  }) => void;
}) {
  const { token } = useAuth();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [videos, setVideos] = useState<VideoJobItem[]>([]);
  const [images, setImages] = useState<GenerationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<UnifiedItem | null>(null);
  const [modalMediaUrl, setModalMediaUrl] = useState<string | null>(null);

  const load = useCallback(
    async (opts?: { silent?: boolean; signal?: AbortSignal }) => {
      if (!token) return;
      if (!opts?.silent) setLoading(true);
      setError(null);
      try {
        const [vRes, iRes] = await Promise.all([
          listVideoJobs(token, 24, 0, opts?.signal),
          listGenerations(token, 'image', 24, 0, opts?.signal),
        ]);
        if (opts?.signal?.aborted) return;
        setVideos(vRes.data);
        setImages(iRes.data);
        setInitialLoaded(true);
      } catch (err) {
        if (opts?.signal?.aborted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'Could not load your library. Please try again.',
        );
        setInitialLoaded(true);
      } finally {
        if (!opts?.signal?.aborted && !opts?.silent) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!token) {
      setVideos([]);
      setImages([]);
      setInitialLoaded(false);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    void load({ signal: ctrl.signal });
    return () => ctrl.abort();
  }, [token, load]);

  const hasActiveJobs = useMemo(
    () =>
      videos.some((v) => isActiveStatus(v.status)) ||
      images.some((i) => isActiveStatus(i.status)),
    [videos, images],
  );

  // Auto-poll silently whenever jobs are queued/running (respects tab visibility)
  useEffect(() => {
    if (!token || !hasActiveJobs) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load({ silent: true });
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [token, hasActiveJobs, load]);

  const unified = useMemo<UnifiedItem[]>(() => {
    const items: UnifiedItem[] = [
      ...videos.map((data) => ({
        kind: 'video' as const,
        id: data.id,
        createdAt: data.created_at || '',
        data,
      })),
      ...images.map((data) => ({
        kind: 'image' as const,
        id: data.id,
        createdAt: data.created_at || '',
        data,
      })),
    ];
    items.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    if (filter === 'video') return items.filter((i) => i.kind === 'video');
    if (filter === 'image') return items.filter((i) => i.kind === 'image');
    if (filter === 'active') return items.filter((i) => isActiveStatus(i.data.status));
    return items;
  }, [videos, images, filter]);

  const handleCancel = async (item: UnifiedItem) => {
    if (!token) return;
    setCancellingId(item.id);
    setError(null);
    try {
      if (item.kind === 'video') await cancelVideoJob(item.id, token);
      else await cancelGeneration(item.id, token);
      await load({ silent: true });
      if (selected?.id === item.id) setSelected(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel job.');
    } finally {
      setCancellingId(null);
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-[68vh] flex-col items-center justify-center bg-[var(--bg)] px-4 pb-24 pt-10 text-center">
        <div className="studio-panel max-w-sm space-y-4 p-7">
          <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
            Library
          </h1>
          <p className="text-[13.5px] text-[var(--muted)]">
            Sign in to view your generated videos, images, and active rendering queue.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to access your library.')}
            className="studio-btn-primary h-11 w-full px-5 text-[13.5px] cursor-pointer"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  const selectedCached = selected ? getCachedJobPrompt(selected.id) : null;

  return (
    <div className="bg-[var(--bg)] pb-24 md:pb-12 pt-5 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] space-y-5 px-4 sm:px-6 lg:px-8">
        {/* Header & controls */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="animate-calligraphy-rise text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-[var(--ink)]">
              Library
            </h1>
            <CalligraphicFlourish className="mt-1 h-2.5 w-24" />
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              {hasActiveJobs
                ? 'Active jobs update automatically every few seconds.'
                : 'Your generated clips, images, and job history.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="studio-segmented">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'video', label: 'Videos' },
                  { id: 'image', label: 'Images' },
                  { id: 'active', label: 'Active' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`studio-seg-btn ${
                    filter === tab.id
                      ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="studio-btn-secondary inline-flex h-11 items-center gap-2 px-4 text-[13px] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Real error banner with retry */}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--danger)]/25 bg-[var(--danger-bg)] px-4 py-3 text-[13px] text-[var(--danger)]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="h-10 rounded-[10px] border border-[var(--danger)]/35 px-4 text-[13px] font-medium hover:bg-black/20 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeletons */}
        {!initialLoaded && loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="studio-card overflow-hidden animate-pulse">
                <div className="aspect-video w-full bg-[var(--surface-subtle)]" />
                <div className="space-y-2 p-3.5">
                  <div className="h-3.5 w-2/3 rounded bg-[var(--surface-subtle)]" />
                  <div className="h-3 w-1/2 rounded bg-[var(--surface-subtle)]" />
                </div>
              </div>
            ))}
          </div>
        ) : unified.length === 0 ? (
          <div className="studio-panel flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--muted)]">
              {filter === 'image' ? (
                <ImageIcon className="h-5 w-5" />
              ) : (
                <Clapperboard className="h-5 w-5" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-[15px] font-semibold text-[var(--ink)]">
                {filter === 'active'
                  ? 'No active jobs right now'
                  : filter === 'image'
                    ? 'No images yet'
                    : filter === 'video'
                      ? 'No videos yet'
                      : 'Your library is empty'}
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                Start generating in Video or Image Studio to see results here.
              </p>
            </div>
            <div className="mt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenStudio('video')}
                className="studio-btn-primary h-11 px-5 text-[13.5px] cursor-pointer"
              >
                Create video
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio('image')}
                className="studio-btn-secondary h-11 px-5 text-[13.5px] cursor-pointer"
              >
                Create image
              </button>
            </div>
          </div>
        ) : (
          <div
            key={filter}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {unified.map((item, idx) => {
              const cached = getCachedJobPrompt(item.id);
              const isVideo = item.kind === 'video';
              const ready = isVideo
                ? item.data.status === 'done' && Boolean(item.data.video_key)
                : item.data.status === 'done' && Boolean(item.data.has_asset);
              const active = isActiveStatus(item.data.status);
              const failed = item.data.status === 'failed';
              const aspectRatio = isVideo
                ? item.data.aspect_ratio || '16:9'
                : cached?.aspectRatio || '3:4';
              const modelLabel = isVideo
                ? item.data.model || 'Video job'
                : formatModelName(item.data.model);
              const costText = formatCreditNumber(item.data.cost, creditsPerBdt, 'cost');
              const refunded =
                item.data.refunded_credits && item.data.refunded_credits > 0
                  ? formatCreditNumber(item.data.refunded_credits, creditsPerBdt, 'balance')
                  : null;

              return (
                <article
                  key={`${item.kind}:${item.id}`}
                  style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                  className="studio-card anim-deck-deal group overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setModalMediaUrl(null);
                      setSelected(item);
                    }}
                    className="relative block w-full overflow-hidden bg-[var(--surface-subtle)] text-left cursor-pointer"
                    style={{ aspectRatio: aspectRatioToCss(aspectRatio, isVideo ? '16 / 9' : '3 / 4') }}
                  >
                    {ready ? (
                      <>
                        <MediaThumb
                          kind={isVideo ? 'video' : 'asset'}
                          id={item.id}
                          token={token}
                        />
                        <ViewfinderCorners subtle />
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-6 text-[12px] text-[var(--muted)]">
                        {active && <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />}
                        {failed && <XCircle className="h-5 w-5 text-[var(--danger)]" />}
                        <span className="font-medium capitalize">{item.data.status}</span>
                        {active && (
                          <div className="gpu-shimmer-track mt-1 h-1 w-28 rounded-full">
                            <div className="gpu-shimmer-bar rounded-full" />
                          </div>
                        )}
                        {refunded && (
                          <span className="text-[11px] text-[var(--ok)] tabular-nums">
                            Refunded ৳{refunded}
                          </span>
                        )}
                      </div>
                    )}
                  </button>

                  <div className="flex items-start justify-between gap-2 p-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                        {modelLabel}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--muted)] tabular-nums">
                        {isVideo
                          ? `${item.data.seconds}s · ${item.data.resolution} · ৳${costText}`
                          : `Image · ৳${costText}`}
                      </p>
                    </div>
                    {active && (
                      <button
                        type="button"
                        disabled={cancellingId === item.id}
                        onClick={() => void handleCancel(item)}
                        className="h-9 shrink-0 rounded-[10px] border border-[var(--line)] px-3.5 text-[12.5px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] disabled:opacity-50 cursor-pointer"
                      >
                        {cancellingId === item.id ? '…' : 'Cancel'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-Screen Media Viewer & Actions */}
      <StudioDialog
        open={Boolean(selected)}
        fullBleed
        title={
          selected
            ? selected.kind === 'video'
              ? selected.data.model || 'Video generation'
              : formatModelName(selected.data.model)
            : ''
        }
        subtitle={
          selected
            ? `${selected.data.status.charAt(0).toUpperCase() + selected.data.status.slice(1)} · ${
                selected.kind === 'video'
                  ? `${selected.data.seconds}s · ${selected.data.resolution}`
                  : 'Image output'
              } · ৳${formatCreditNumber(selected.data.cost, creditsPerBdt, 'cost')}`
            : undefined
        }
        badge={
          selected?.kind === 'video' ? (
            <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.9} />
          ) : (
            <ImageIcon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          )
        }
        onClose={() => {
          setSelected(null);
          setModalMediaUrl(null);
        }}
      >
        {selected && (
          <div className="grid min-h-[calc(100dvh-64px)] w-full grid-cols-1 lg:grid-cols-[1.4fr_0.6fr]">
            <div className="flex items-center justify-center bg-black p-4 sm:p-8 lg:p-12 lg:border-r lg:border-white/[0.08]">
              {selected.data.status === 'done' &&
              (selected.kind === 'video' ? selected.data.video_key : selected.data.has_asset) ? (
                <div className="flex w-full items-center justify-center">
                  <MediaThumb
                    kind={selected.kind === 'video' ? 'video' : 'asset'}
                    id={selected.id}
                    token={token}
                    controls
                    onResolvedUrl={(url) => setModalMediaUrl(url)}
                  />
                </div>
              ) : (
                <div className="flex h-64 flex-col items-center justify-center gap-2 text-[14px] text-white/75">
                  {isActiveStatus(selected.data.status) && <Loader2 className="h-6 w-6 animate-spin" />}
                  {selected.data.status === 'done' && <CheckCircle2 className="h-6 w-6 text-[var(--ok)]" />}
                  {selected.data.status === 'failed' && <XCircle className="h-6 w-6 text-[var(--danger)]" />}
                  <span className="capitalize font-medium">{selected.data.status}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between gap-6 bg-[#040406] p-6 sm:p-8 lg:p-10 pb-[max(32px,env(safe-area-inset-bottom))]">
              <div className="space-y-5">
                <div>
                  <p className="font-calligraphy italic text-[16px] text-white/60">
                    {selected.kind === 'video' ? 'Generated video' : 'Generated image'}
                  </p>
                  <h3 className="mt-1 text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-white">
                    {selected.kind === 'video'
                      ? selected.data.model || 'Video generation'
                      : formatModelName(selected.data.model)}
                  </h3>
                  <p className="mt-1 text-[13px] text-zinc-400 tabular-nums">
                    {selected.data.status.charAt(0).toUpperCase() + selected.data.status.slice(1)} ·{' '}
                    {selected.kind === 'video'
                      ? `${selected.data.seconds}s · ${selected.data.resolution}`
                      : 'Image output'}{' '}
                    · ৳{formatCreditNumber(selected.data.cost, creditsPerBdt, 'cost')}
                  </p>
                </div>

                {selected.data.refunded_credits && selected.data.refunded_credits > 0 && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--ok)]/25 bg-[var(--ok-bg)] px-4 py-3 text-[13px] font-medium text-[var(--ok)] tabular-nums">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Refunded ৳{formatCreditNumber(selected.data.refunded_credits, creditsPerBdt, 'balance')} back to your wallet
                    </span>
                  </div>
                )}

                {selectedCached?.prompt && (
                  <div className="space-y-2 border-t border-white/[0.08] pt-5">
                    <p className="text-[12px] font-medium text-zinc-400">Prompt</p>
                    <p className="text-[14px] leading-relaxed text-zinc-200">
                      {selectedCached.prompt}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = selected;
                    const cached = getCachedJobPrompt(target.id);
                    setSelected(null);
                    setModalMediaUrl(null);
                    onRecreate({
                      kind: target.kind,
                      prompt: cached?.prompt,
                      model: target.data.model || undefined,
                      aspectRatio:
                        target.kind === 'video'
                          ? target.data.aspect_ratio || undefined
                          : cached?.aspectRatio,
                    });
                  }}
                  className="studio-btn-primary chroma-sweep flex h-12 w-full items-center justify-center gap-2 px-5 text-[14px] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Recreate in Studio</span>
                </button>

                {modalMediaUrl && (
                  <a
                    href={modalMediaUrl}
                    download={`boooqd-${selected.id}.${selected.kind === 'video' ? 'mp4' : 'png'}`}
                    className="studio-btn-secondary flex h-11 w-full items-center justify-center gap-2 px-5 text-[13.5px]"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download</span>
                  </a>
                )}

                {isActiveStatus(selected.data.status) && (
                  <button
                    type="button"
                    disabled={cancellingId === selected.id}
                    onClick={() => void handleCancel(selected)}
                    className="h-11 w-full rounded-[11px] border border-white/[0.12] px-5 text-[13.5px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] disabled:opacity-50 cursor-pointer"
                  >
                    {cancellingId === selected.id ? 'Cancelling…' : 'Cancel job'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </StudioDialog>
    </div>
  );
}
