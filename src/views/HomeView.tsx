import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { AmbientBackdrop } from '../components/AmbientBackdrop';
import { ErrorState, Skeleton } from '../components/States';
import { aspectRatioToCss } from '../lib/aspect';
import { prefersReducedMotion } from '../lib/motion';
import { CREATIVE_MOODS, SCREEN_ART } from '../lib/studioAssets';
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
    <article className="studio-card group overflow-hidden rounded-none">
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
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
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

      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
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
            className="studio-btn-secondary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3.5 text-[12px] cursor-pointer sm:min-h-[40px]"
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
  const [heroImageFailed, setHeroImageFailed] = useState(false);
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
    setHeroImageFailed(false);
  }, [composerMode]);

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

  const heroArt =
    composerMode === 'image' ? SCREEN_ART.homeHeroImage : SCREEN_ART.homeHeroVideo;

  const heroRatio =
    composerMode === 'image'
      ? { w: 4, h: 5 }
      : { w: 16, h: 9 };

  return (
    <div className="relative min-h-[calc(100dvh-var(--header-h))] bg-[var(--bg)] pb-16 text-[var(--ink)]">
      <AmbientBackdrop
        src={heroArt.src}
        position={heroArt.position}
        variant="hero"
        opacityClass="opacity-50"
      />
      <div className="relative z-10 mx-auto max-w-[1200px] space-y-14 px-4 sm:px-6 lg:px-8">
        {/* Top cinematic hero + unified rounded composer */}
        <section className="relative mx-auto flex w-full max-w-[820px] flex-col items-center gap-6 pt-6 md:pt-10">
          {/* Soft warm ember glow behind the hero stage */}
          <div
            aria-hidden="true"
            className="studio-ambient-glow pointer-events-none absolute -inset-x-10 -top-6 h-[420px] rounded-full blur-2xl"
          />

          <header className="relative z-10 space-y-2.5 text-center">
            <h1 className="text-[30px] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--ink)] sm:text-[42px]">
              Make video and images from a prompt
            </h1>
            <p className="text-[14px] text-[var(--muted)] sm:text-[16px]">
              Pay per generation, in taka.
            </p>
          </header>

          {/* Rounded cinematic hero stage: live /showcase video when ready, curated editorial art otherwise */}
          <div className="studio-frame-stage relative z-10 h-[36dvh] min-h-[220px] max-h-[380px] flex-none sm:h-[42dvh]">
            <div
              className="studio-frame-box relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-none border border-[var(--line-strong)] bg-[var(--surface)] shadow-[0_28px_64px_-28px_rgba(0,0,0,0.95)]"
              style={{
                aspectRatio: `${heroRatio.w} / ${heroRatio.h}`,
                width: `min(100cqw, calc(100cqh * ${heroRatio.w} / ${heroRatio.h}))`,
              }}
            >
              {hasLiveHero && heroItem ? (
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
                      className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--overlay-scrim)] text-[var(--ink)] cursor-pointer"
                    >
                      {heroPlaying ? (
                        <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-[1px]" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </>
              ) : heroImageFailed ? (
                <div className="flex h-full w-full items-center justify-center bg-[var(--surface-elevated)] px-6 text-center text-[14px] text-[var(--muted)]">
                  {composerMode === 'image' ? 'Image studio frame' : 'Video studio frame'}
                </div>
              ) : (
                <>
                  <img
                    key={composerMode}
                    src={heroArt.src}
                    alt={heroArt.alt}
                    style={{ objectPosition: heroArt.position }}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageFailed(true)}
                    className="video-frame-reveal h-full w-full object-cover"
                  />
                  <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                  <div className="cinema-glass-caption pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0 space-y-0.5 text-left">
                      <p className="text-[12px] text-[var(--ink-secondary)]">
                        {composerMode === 'image'
                          ? 'Image studio · 4:5 portrait'
                          : 'Video studio · 16:9 cinema'}
                      </p>
                      <p className="truncate text-[15px] font-medium text-[var(--ink)] sm:text-[16px]">
                        {heroArt.title} — {heroArt.significance}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Translucent smoked-glass unified composer panel */}
          <form
            onSubmit={handleSubmit}
            className="cinema-glass-panel relative z-10 w-full rounded-[30px] p-3.5 sm:p-4"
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
              className="min-h-[58px] w-full shrink-0 resize-none bg-transparent px-3 py-2 text-[14px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-[16px]"
            />

            <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--line-subtle)] pt-3">
              <div className="studio-segmented" role="tablist" aria-label="Studio mode">
                {(['video', 'image'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={composerMode === m}
                    data-active={composerMode === m}
                    onClick={() => setComposerMode(m)}
                    className="studio-seg-btn min-w-[78px] capitalize cursor-pointer"
                  >
                    {m}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                className="studio-btn-primary inline-flex h-[46px] shrink-0 items-center justify-center gap-2 px-6 text-[14px] cursor-pointer sm:h-[52px] sm:px-7"
              >
                <span>Create</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>

        {/* Curated cinematic inspiration Bento gallery (starter prompts, no fake metrics) */}
        <section className="space-y-5" aria-label="Creative moods">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                Creative moods
              </h2>
              <p className="text-[14px] text-[var(--muted)]">
                Tap any frame to start with its prompt in the studio.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-12">
            {CREATIVE_MOODS.map((mood) => (
              <button
                key={mood.id}
                type="button"
                onClick={() => {
                  if (mood.kind === 'video') {
                    onOpenVideo({ prompt: mood.prompt });
                  } else {
                    onOpenImage({ prompt: mood.prompt });
                  }
                }}
                className={`studio-card group relative overflow-hidden rounded-none bg-[var(--surface)] text-left cursor-pointer ${mood.spanClass} ${mood.aspectClass}`}
              >
                <img
                  src={mood.image}
                  alt={mood.alt}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                />
                <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                <div className="cinema-glass-caption absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-5 py-4 transition-colors duration-200 group-hover:bg-black/55">
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-[12px] text-[var(--ink-secondary)]">
                      {mood.subtitle}
                    </p>
                    <p className="truncate text-[18px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
                      {mood.title}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-black/35 text-[var(--ink)] backdrop-blur-md transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:border-[var(--accent-border)] group-hover:bg-[var(--accent-soft)]"
                  >
                    <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Bottom section: strictly live /showcase media */}
        {showShowcaseSection && (
          <section className="space-y-4" aria-label="Showcase">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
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
                    className="overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)]"
                  >
                    <Skeleton className="aspect-video w-full rounded-none" />
                    <div className="p-4">
                      <Skeleton className="h-4 w-1/2 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              showcase.length > 0 && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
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
