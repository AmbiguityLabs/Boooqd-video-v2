import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ErrorState, Skeleton } from '../components/States';
import { aspectRatioToCss } from '../lib/aspect';
import { prefersReducedMotion } from '../lib/motion';
import type { ShowcaseItem } from '../types/studio';

const MAX_AUTOPLAY_VIDEOS = 2;

function shouldDisableAutoplay(): boolean {
  if (typeof window === 'undefined') return true;
  if (prefersReducedMotion()) return true;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData);
}

interface HomeViewProps {
  showcase: ShowcaseItem[];
  showcaseLoading: boolean;
  showcaseLoadingMore: boolean;
  showcaseError: string | null;
  showcaseHasMore: boolean;
  onRetryShowcase: () => void;
  onLoadMoreShowcase: () => void;
  onOpenVideo: (preset?: { prompt?: string; model?: string }) => void;
  onOpenImage: (preset?: { prompt?: string; model?: string }) => void;
}

function ShowcaseVideoTile({
  item,
  autoplayAllowed,
  requestPlay,
  releasePlay,
  onUsePrompt,
}: {
  item: ShowcaseItem;
  autoplayAllowed: boolean;
  requestPlay: (id: string, el: HTMLVideoElement) => boolean;
  releasePlay: (id: string) => void;
  onUsePrompt: (prompt: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        setInView(visible);
      },
      { threshold: 0.35, rootMargin: '120px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || failed) return;

    if (inView && autoplayAllowed) {
      const granted = requestPlay(item.id, el);
      if (granted) {
        el.play()
          .then(() => setPlaying(true))
          .catch(() => {
            setPlaying(false);
            releasePlay(item.id);
          });
      }
    } else if (!inView) {
      el.pause();
      setPlaying(false);
      releasePlay(item.id);
    }

    return () => {
      releasePlay(item.id);
    };
  }, [inView, autoplayAllowed, failed, item.id, requestPlay, releasePlay]);

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el || failed) return;
    if (!inView) setInView(true);
    if (playing) {
      el.pause();
      setPlaying(false);
      releasePlay(item.id);
    } else {
      requestPlay(item.id, el);
      el.play()
        .then(() => setPlaying(true))
        .catch(() => {
          setPlaying(false);
          releasePlay(item.id);
        });
    }
  };

  const ratio = aspectRatioToCss(item.aspect_ratio, '16 / 9');
  const realPrompt = typeof item.prompt === 'string' && item.prompt.trim() ? item.prompt.trim() : null;

  return (
    <article className="overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden bg-black"
        style={{ aspectRatio: ratio }}
      >
        {failed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[12.5px] text-[var(--muted)]">
            <Play className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            <span>Preview unavailable</span>
          </div>
        ) : (
          <>
            {inView ? (
              <video
                ref={videoRef}
                src={item.video_url}
                muted
                loop
                playsInline
                preload="metadata"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onError={() => setFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[var(--surface-subtle)] text-[var(--muted)]">
                <Play className="h-6 w-6" strokeWidth={1.5} aria-hidden="true" />
              </div>
            )}

            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={playing ? `Pause ${item.title}` : `Play ${item.title}`}
              className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-black/75 text-[var(--ink)] hover:bg-black cursor-pointer"
            >
              {playing ? (
                <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px]" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-3.5 py-3">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium text-[var(--ink)]">{item.title}</p>
          {item.aspect_ratio && (
            <p className="font-mono text-[11.5px] text-[var(--muted)] tabular-nums">
              {item.aspect_ratio}
            </p>
          )}
        </div>

        {realPrompt && (
          <button
            type="button"
            onClick={() => onUsePrompt(realPrompt)}
            className="studio-btn-secondary inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-[12.5px] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Use this prompt</span>
          </button>
        )}
      </div>
    </article>
  );
}

export function HomeView({
  showcase,
  showcaseLoading,
  showcaseLoadingMore,
  showcaseError,
  showcaseHasMore,
  onRetryShowcase,
  onLoadMoreShowcase,
  onOpenVideo,
  onOpenImage,
}: HomeViewProps) {
  const [composerMode, setComposerMode] = useState<'video' | 'image'>('video');
  const [prompt, setPrompt] = useState('');
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);
  const [heroPlaying, setHeroPlaying] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const [autoplayAllowed] = useState(() => !shouldDisableAutoplay());

  // Enforce max 2 simultaneously playing showcase videos
  const playingMapRef = useRef<Map<string, HTMLVideoElement>>(new Map());

  const requestPlay = useCallback((id: string, el: HTMLVideoElement): boolean => {
    const map = playingMapRef.current;
    if (map.has(id)) return true;
    if (map.size >= MAX_AUTOPLAY_VIDEOS) {
      return false;
    }
    map.set(id, el);
    return true;
  }, []);

  const releasePlay = useCallback((id: string) => {
    playingMapRef.current.delete(id);
  }, []);

  useEffect(() => {
    const map = playingMapRef.current;
    return () => {
      for (const el of map.values()) el.pause();
      map.clear();
    };
  }, []);

  const heroItem = showcase[0] || null;

  useEffect(() => {
    setHeroVideoFailed(false);
    setHeroPlaying(false);
  }, [heroItem?.id]);

  useEffect(() => {
    const el = heroVideoRef.current;
    if (!heroItem || !el || heroVideoFailed) return;
    if (autoplayAllowed && requestPlay(`hero:${heroItem.id}`, el)) {
      el.play()
        .then(() => setHeroPlaying(true))
        .catch(() => {
          setHeroPlaying(false);
          releasePlay(`hero:${heroItem.id}`);
        });
    }
    return () => releasePlay(`hero:${heroItem.id}`);
  }, [heroItem?.id, heroVideoFailed, autoplayAllowed, requestPlay, releasePlay]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (composerMode === 'video') {
      onOpenVideo(cleaned ? { prompt: cleaned } : undefined);
    } else {
      onOpenImage(cleaned ? { prompt: cleaned } : undefined);
    }
  };

  const showShowcaseSection =
    showcaseLoading || Boolean(showcaseError) || showcase.length > 0;

  const heroFrameRatio =
    composerMode === 'image'
      ? '3 / 4'
      : aspectRatioToCss(heroItem?.aspect_ratio, '16 / 9');

  return (
    <div className="bg-[var(--bg)] pb-14 pt-6 text-[var(--ink)] md:pt-10">
      <div className="mx-auto max-w-[1200px] space-y-14 px-4 sm:px-6 lg:px-8">
        {/* Top section: one headline, one frame, prompt box + single Create button */}
        <section className="mx-auto flex w-full max-w-[760px] flex-col items-center gap-6">
          <h1 className="text-center text-[28px] font-bold leading-[1.12] tracking-[-0.03em] text-[var(--ink)] sm:text-[40px]">
            Create video and images in one studio
          </h1>

          {/* One frame sized by Video | Image toggle */}
          <div
            className="relative flex w-full max-w-full items-center justify-center overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]"
            style={{
              aspectRatio: heroFrameRatio,
              maxHeight: '48dvh',
            }}
          >
            {heroItem && !heroVideoFailed ? (
              <>
                <video
                  ref={heroVideoRef}
                  key={heroItem.id}
                  src={heroItem.video_url}
                  muted
                  loop
                  playsInline
                  preload={autoplayAllowed ? 'metadata' : 'none'}
                  onPlay={() => setHeroPlaying(true)}
                  onPause={() => setHeroPlaying(false)}
                  onError={() => setHeroVideoFailed(true)}
                  className="h-full w-full object-cover"
                />
                {!autoplayAllowed && (
                  <button
                    type="button"
                    onClick={() => {
                      const el = heroVideoRef.current;
                      if (!el) return;
                      if (heroPlaying) {
                        el.pause();
                      } else {
                        el.play().catch(() => {});
                      }
                    }}
                    aria-label={heroPlaying ? 'Pause preview' : 'Play preview'}
                    className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--line-strong)] bg-black/75 text-[var(--ink)] absolute bottom-3 right-3 cursor-pointer"
                  >
                    {heroPlaying ? (
                      <Pause className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Play className="h-5 w-5 translate-x-[1px]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 text-[var(--muted)]">
                {composerMode === 'video' ? (
                  <Clapperboard className="h-7 w-7 opacity-60" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-7 w-7 opacity-60" strokeWidth={1.5} aria-hidden="true" />
                )}
              </div>
            )}
          </div>

          {/* Prompt box + Video | Image toggle + single primary Create button */}
          <form onSubmit={handleSubmit} className="w-full space-y-3">
            <div className="flex items-center justify-center">
              <div className="studio-segmented" role="tablist" aria-label="Studio mode">
                {(['video', 'image'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={composerMode === m}
                    onClick={() => setComposerMode(m)}
                    className={`studio-seg-btn min-w-[92px] capitalize ${
                      composerMode === m
                        ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
              <label htmlFor="home-prompt-input" className="sr-only">
                Prompt
              </label>
              <input
                id="home-prompt-input"
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Describe your ${composerMode}…`}
                className="studio-input h-12 min-w-0 flex-1 px-4 text-[15px]"
              />
              <button
                type="submit"
                className="studio-btn-primary inline-flex h-12 shrink-0 items-center justify-center gap-2 px-6 text-[14px] cursor-pointer"
              >
                <span>Create</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>

        {/* Bottom section: strictly live /showcase media (hidden when empty with no error) */}
        {showShowcaseSection && (
          <section className="space-y-5" aria-label="Showcase">
            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] sm:text-[20px]">
              Showcase
            </h2>

            {showcaseError && (
              <ErrorState
                message={showcaseError}
                onRetry={onRetryShowcase}
                retryLabel="Retry"
              />
            )}

            {showcaseLoading && showcase.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]"
                  >
                    <Skeleton className="aspect-video w-full rounded-none" />
                    <div className="p-3.5">
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              showcase.length > 0 && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {showcase.map((item) => (
                      <ShowcaseVideoTile
                        key={item.id}
                        item={item}
                        autoplayAllowed={autoplayAllowed}
                        requestPlay={requestPlay}
                        releasePlay={releasePlay}
                        onUsePrompt={(text) => onOpenVideo({ prompt: text })}
                      />
                    ))}
                  </div>

                  {showcaseHasMore && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={onLoadMoreShowcase}
                        disabled={showcaseLoadingMore}
                        className="studio-btn-secondary inline-flex h-11 items-center gap-2 px-6 text-[14px] disabled:opacity-50 cursor-pointer"
                      >
                        {showcaseLoadingMore && (
                          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{showcaseLoadingMore ? 'Loading…' : 'Load more'}</span>
                      </button>
                    </div>
                  )}
                </>
              )
            )}
          </section>
        )}
      </div>
    </div>
  );
}
