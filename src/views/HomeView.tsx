import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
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
        className="relative w-full overflow-hidden bg-[var(--bg)]"
        style={{ aspectRatio: ratio }}
      >
        {failed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[12px] text-[var(--muted)]">
            <Play className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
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
                <Play className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
              </div>
            )}

            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={playing ? `Pause ${item.title}` : `Play ${item.title}`}
              className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--overlay-scrim)] text-[var(--ink)] hover:bg-[var(--bg)] cursor-pointer"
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

      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-medium text-[var(--ink)]">{item.title}</p>
          {item.aspect_ratio && (
            <p className="font-mono text-[12px] tabular-nums text-[var(--muted)]">
              {item.aspect_ratio}
            </p>
          )}
        </div>

        {realPrompt && (
          <button
            type="button"
            onClick={() => onUsePrompt(realPrompt)}
            className="studio-btn-secondary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3 text-[12px] cursor-pointer sm:min-h-[40px]"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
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
    if (map.size >= MAX_AUTOPLAY_VIDEOS) return false;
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
  const hasLiveHero = Boolean(heroItem && !heroVideoFailed);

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

  const submitPrompt = () => {
    const cleaned = prompt.trim();
    if (composerMode === 'video') {
      onOpenVideo(cleaned ? { prompt: cleaned } : undefined);
    } else {
      onOpenImage(cleaned ? { prompt: cleaned } : undefined);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitPrompt();
  };

  const showShowcaseSection =
    showcaseLoading || Boolean(showcaseError) || showcase.length > 0;

  const heroRatio =
    composerMode === 'image'
      ? { w: 3, h: 4 }
      : { w: 16, h: 9 };

  return (
    <div className="bg-[var(--bg)] pb-14 text-[var(--ink)]">
      <div className="mx-auto max-w-[1200px] space-y-12 px-4 sm:px-6 lg:px-8">
        {/* Top section: C1-C5, A1 */}
        <section
          className={`mx-auto flex w-full max-w-[760px] flex-col items-center gap-6 ${
            hasLiveHero
              ? 'pt-6 md:pt-10'
              : 'min-h-[calc(100dvh-var(--header-h)-140px)] justify-center py-8'
          }`}
        >
          <header className="space-y-2 text-center">
            <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-[var(--ink)] sm:text-[40px]">
              Make video and images from a prompt
            </h1>
            <p className="text-[14px] text-[var(--muted)] sm:text-[16px]">
              Pay per generation, in taka.
            </p>
          </header>

          {/* Render hero frame ONLY when live /showcase media exists (C1). Fixed height avoids jump on toggle (C5). */}
          {hasLiveHero && heroItem && (
            <div className="studio-frame-stage h-[40dvh] flex-none">
              <div
                className="studio-frame-box relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]"
                style={{
                  aspectRatio: `${heroRatio.w} / ${heroRatio.h}`,
                  width: `min(100cqw, calc(100cqh * ${heroRatio.w} / ${heroRatio.h}))`,
                }}
              >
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
                    className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--overlay-scrim)] text-[var(--ink)] cursor-pointer"
                  >
                    {heroPlaying ? (
                      <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-[1px]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Unified composer panel (C3, A1) */}
          <form
            onSubmit={handleSubmit}
            className="w-full rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-3"
          >
            <label htmlFor="home-prompt-input" className="sr-only">
              Prompt
            </label>
            <textarea
              id="home-prompt-input"
              dir="auto"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  submitPrompt();
                }
              }}
              placeholder={
                composerMode === 'video'
                  ? 'Describe your video…'
                  : 'Describe your image…'
              }
              className="min-h-[56px] w-full shrink-0 resize-none bg-transparent px-2 py-1.5 text-[14px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-[16px]"
            />

            <div className="mt-2 flex items-center justify-between gap-3 pt-2 border-t border-[var(--line-subtle)]">
              <div className="studio-segmented" role="tablist" aria-label="Studio mode">
                {(['video', 'image'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={composerMode === m}
                    data-active={composerMode === m}
                    onClick={() => setComposerMode(m)}
                    className="studio-seg-btn min-w-[76px] capitalize cursor-pointer"
                  >
                    {m}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                className="studio-btn-primary inline-flex h-[44px] shrink-0 items-center justify-center gap-2 px-5 text-[14px] cursor-pointer sm:h-[52px] sm:px-6"
              >
                <span>Create</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>

        {/* Bottom section: strictly live /showcase media */}
        {showShowcaseSection && (
          <section className="space-y-4" aria-label="Showcase">
            <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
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
                    <div className="p-4">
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
                        className="studio-btn-secondary inline-flex min-h-[44px] items-center gap-2 px-6 text-[14px] cursor-pointer sm:min-h-[40px]"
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
