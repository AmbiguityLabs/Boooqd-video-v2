import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ModelLogo } from '../components/ModelLogo';
import { ErrorState, Skeleton } from '../components/States';
import { aspectRatioToCss } from '../lib/aspect';
import { resolveModelLogo } from '../lib/modelLogos';
import { prefersReducedMotion } from '../lib/motion';
import { formatModelName } from '../lib/schema';
import { CREATIVE_MOODS, SCREEN_ART } from '../lib/studioAssets';
import type { CatalogImageModel, ShowcaseItem, VideoModelSummary } from '../types/studio';

const MAX_AUTOPLAY_VIDEOS = 2;

function shouldDisableAutoplay(): boolean {
  if (typeof window === 'undefined') return true;
  if (prefersReducedMotion()) return true;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData);
}

interface HomeViewProps {
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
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

interface QuickModelCard {
  id: string;
  kind: 'video' | 'image';
  name: string;
  subtitle: string;
}

/** Pick real live flagship models strictly from the API catalog. */
function pickFeaturedModels(
  videoModels: VideoModelSummary[],
  imageModels: CatalogImageModel[],
): QuickModelCard[] {
  const enabledVideos = videoModels.filter((m) => m.enabled);
  const enabledImages = imageModels.filter((m) => m.enabled);

  const preferredVideoPrefixes = ['seedance-2.5', 'seedance-2.6', 'kling-v4', 'veo-3.1', 'minimax-h3', 'wan-3.0'];
  const preferredImagePrefixes = ['nano-banana-2', 'gpt-image-2', 'seedream-5.5', 'flux-3.1', 'mj-v9', 'kling-image'];

  const selected: QuickModelCard[] = [];
  const usedIds = new Set<string>();

  const pushVideo = (m: VideoModelSummary) => {
    const key = `video:${m.id}`;
    if (usedIds.has(key)) return;
    usedIds.add(key);
    const logo = resolveModelLogo(m.id, m.name);
    selected.push({
      id: m.id,
      kind: 'video',
      name: (m.name && m.name.trim()) || formatModelName(m.id),
      subtitle: `${logo?.company || 'Studio'} · Video`,
    });
  };

  const pushImage = (m: CatalogImageModel) => {
    const key = `image:${m.id}`;
    if (usedIds.has(key)) return;
    usedIds.add(key);
    const logo = resolveModelLogo(m.id, formatModelName(m.id));
    selected.push({
      id: m.id,
      kind: 'image',
      name: formatModelName(m.id),
      subtitle: `${logo?.company || 'Studio'} · Image`,
    });
  };

  for (const prefix of preferredVideoPrefixes) {
    if (selected.filter((c) => c.kind === 'video').length >= 3) break;
    const hit = enabledVideos.find((m) => m.id === prefix || m.id.startsWith(prefix));
    if (hit) pushVideo(hit);
  }
  for (const m of enabledVideos) {
    if (selected.filter((c) => c.kind === 'video').length >= 3) break;
    pushVideo(m);
  }

  for (const prefix of preferredImagePrefixes) {
    if (selected.filter((c) => c.kind === 'image').length >= 3) break;
    const hit = enabledImages.find((m) => m.id === prefix || m.id.startsWith(prefix));
    if (hit) pushImage(hit);
  }
  for (const m of enabledImages) {
    if (selected.filter((c) => c.kind === 'image').length >= 3) break;
    pushImage(m);
  }

  return selected;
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
      (entries) => setInView(entries.some((e) => e.isIntersecting)),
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

    return () => releasePlay(item.id);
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
    <article className="group flex flex-col">
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)] transition-colors group-hover:border-[var(--line-strong)]"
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
              className="absolute bottom-2.5 left-2.5 flex h-9 w-9 items-center justify-center rounded-[7px] border border-white/15 bg-black/70 text-[var(--ink)] backdrop-blur-md transition-colors hover:bg-black cursor-pointer"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[0.5px]" strokeWidth={1.9} aria-hidden="true" />
              )}
            </button>
          </>
        )}
      </div>

      <div className="flex items-start justify-between gap-3 pt-2.5">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold uppercase tracking-[0.015em] text-[var(--ink)]">
            {item.title}
          </p>
          {item.aspect_ratio && (
            <p className="font-mono text-[11.5px] tabular-nums text-[var(--muted)]">
              {item.aspect_ratio}
            </p>
          )}
        </div>

        {realPrompt && (
          <button
            type="button"
            onClick={() => onUsePrompt(realPrompt)}
            className="studio-btn-secondary inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
            <span>Recreate</span>
          </button>
        )}
      </div>
    </article>
  );
}

export function HomeView({
  videoModels,
  imageModels,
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
  const [autoplayAllowed] = useState(() => !shouldDisableAutoplay());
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

  const featuredModels = useMemo(
    () => pickFeaturedModels(videoModels, imageModels),
    [videoModels, imageModels],
  );

  const spotlightModel = featuredModels.find((m) => m.kind === 'video') || featuredModels[0] || null;
  const spotlightLogo = spotlightModel ? resolveModelLogo(spotlightModel.id, spotlightModel.name) : null;

  const showShowcaseSection =
    showcaseLoading || Boolean(showcaseError) || showcase.length > 0;

  const reelMoods = CREATIVE_MOODS.slice(0, 4);
  const enabledCount =
    videoModels.filter((m) => m.enabled).length +
    imageModels.filter((m) => m.enabled).length;

  return (
    <div className="min-h-[calc(100dvh-var(--header-h))] bg-[var(--bg)] pb-24 text-[var(--ink)] md:pb-14">
      <div className="mx-auto max-w-[1720px] space-y-6 px-3 pt-3 sm:space-y-8 sm:px-5 sm:pt-4 lg:px-6">
        {/* 1. Higgsfield Explore Row 1 — Edge-to-edge 4-up sharp visual feature strip (clean title + subtitle below photo) */}
        <section aria-label="Featured looks">
          <div className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {reelMoods.map((mood) => (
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
                className="group flex w-[82vw] max-w-[330px] shrink-0 snap-start flex-col text-left cursor-pointer sm:w-auto sm:max-w-none"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)] transition-colors group-hover:border-[var(--line-strong)]">
                  <img
                    src={mood.image}
                    alt={mood.alt}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="space-y-0.5 pt-2.5">
                  <p className="truncate text-[13px] font-bold uppercase tracking-[0.02em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                    {mood.title}
                  </p>
                  <p className="truncate text-[12px] text-[var(--muted)]">
                    {mood.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 2. Higgsfield Explore Row 2 — Hero Launch Banner Left + Clean 3x2 Live Model Tile Grid Right */}
        <section
          aria-label="Start creating"
          className="grid grid-cols-1 gap-3 lg:grid-cols-[1.12fr_1.88fr]"
        >
          {/* Left Hero Tile: Sharp 0px full-bleed cinematic photography + boooqd headline & CTA */}
          <div className="relative flex min-h-[208px] flex-col justify-between overflow-hidden rounded-none border border-[var(--line-strong)] bg-[var(--surface)] p-5 sm:p-6">
            <img
              src={SCREEN_ART.homeHeroVideo.src}
              alt={SCREEN_ART.homeHeroVideo.alt}
              style={{ objectPosition: SCREEN_ART.homeHeroVideo.position }}
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(10,10,11,0.86)_0%,rgba(10,10,11,0.52)_58%,rgba(10,10,11,0.72)_100%)]"
            />

            <div className="relative z-10 max-w-[360px] space-y-2">
              <h1 className="text-[22px] font-extrabold uppercase leading-[1.06] tracking-[-0.025em] text-[var(--ink)] sm:text-[26px]">
                Create <span className="text-[var(--accent)]">video &amp; image</span> in taka
              </h1>
              <p className="text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                {enabledCount > 0
                  ? `${enabledCount} live AI models · pay per generation in BDT.`
                  : 'Pay per generation in BDT. No subscription lock-in.'}
              </p>
            </div>

            <div className="relative z-10 mt-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenVideo()}
                className="studio-btn-primary inline-flex h-[40px] items-center gap-1.5 rounded-[8px] px-4 text-[12.5px] font-bold uppercase tracking-[0.02em] cursor-pointer"
              >
                <span>Open video</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenImage()}
                className="inline-flex h-[40px] items-center rounded-[8px] border border-white/20 bg-black/55 px-4 text-[12.5px] font-semibold text-[var(--ink)] backdrop-blur-md transition-colors hover:border-white/35 hover:bg-black/75 cursor-pointer"
              >
                Create image
              </button>
            </div>
          </div>

          {/* Right 3x2 Higgsfield Launch Tiles — strictly real live catalog models with official PNG logos */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            {featuredModels.length > 0 ? (
              featuredModels.map((card) => (
                <button
                  key={`${card.kind}:${card.id}`}
                  type="button"
                  onClick={() => {
                    if (card.kind === 'video') {
                      onOpenVideo({ model: card.id });
                    } else {
                      onOpenImage({ model: card.id });
                    }
                  }}
                  className="group flex min-h-[100px] flex-col justify-between rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-4 py-3.5 text-left transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ModelLogo modelId={card.id} modelName={card.name} kind={card.kind} size={22} />
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                      strokeWidth={1.7}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-4 min-w-0 space-y-0.5">
                    <p className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                      {card.name}
                    </p>
                    <p className="truncate text-[12px] text-[var(--muted)]">
                      {card.subtitle}
                    </p>
                  </div>
                </button>
              ))
            ) : (
              Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="min-h-[100px] w-full rounded-[12px]" />
              ))
            )}
          </div>
        </section>

        {/* 3. Higgsfield Explore Row 3 — Centered Spotlight Stage for real live flagship model */}
        {spotlightModel && (
          <section
            aria-label="Featured model spotlight"
            className="relative overflow-hidden border-y border-[var(--line)] bg-[var(--bg)] py-12 text-center sm:py-16"
          >
            <div aria-hidden="true" className="studio-ambient-glow pointer-events-none absolute inset-0" />
            <div className="relative z-10 mx-auto flex max-w-[780px] flex-col items-center gap-4 px-4">
              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                <span className="text-[28px] font-extrabold uppercase leading-none tracking-[-0.03em] text-[var(--ink)] sm:text-[44px]">
                  {spotlightLogo?.company || 'Studio'}
                </span>
                <ModelLogo
                  modelId={spotlightModel.id}
                  modelName={spotlightModel.name}
                  kind={spotlightModel.kind}
                  size={34}
                />
                <span className="text-[28px] font-extrabold uppercase leading-none tracking-[-0.03em] text-[var(--ink)] sm:text-[44px]">
                  {spotlightModel.name}
                </span>
              </div>
              <p className="text-[12.5px] font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
                Live inside boooqd · pay per generation in BDT
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    spotlightModel.kind === 'video'
                      ? onOpenVideo({ model: spotlightModel.id })
                      : onOpenImage({ model: spotlightModel.id })
                  }
                  className="studio-btn-primary h-[42px] rounded-[8px] px-5 text-[13px] font-bold cursor-pointer"
                >
                  Create with {spotlightModel.name}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenImage()}
                  className="studio-btn-secondary h-[42px] rounded-[8px] px-5 text-[13px] font-semibold cursor-pointer"
                >
                  Open Image Studio
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 4. Extra editorial mood frame (sharp 0px) */}
        {CREATIVE_MOODS.length > 4 && (
          <section className="space-y-3" aria-label="More visual moods">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-[15px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
                Starter looks
              </h2>
              <button
                type="button"
                onClick={() => onOpenImage()}
                className="text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--accent)] cursor-pointer"
              >
                Open studio →
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CREATIVE_MOODS.slice(4).map((mood) => (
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
                  className="group relative aspect-[16/9] w-full overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)] text-left cursor-pointer"
                >
                  <img
                    src={mood.image}
                    alt={mood.alt}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                  <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                  <div className="cinema-glass-caption absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
                        {mood.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--ink-secondary)]">
                        {mood.subtitle}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 5. Strictly live /showcase videos */}
        {showShowcaseSection && (
          <section className="space-y-3" aria-label="Showcase">
            <h2 className="text-[15px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="space-y-2">
                    <Skeleton className="aspect-video w-full rounded-none" />
                    <Skeleton className="h-3.5 w-1/2 rounded-[4px]" />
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
                    <div className="flex justify-center pt-3">
                      <button
                        type="button"
                        onClick={onLoadMoreShowcase}
                        disabled={showcaseLoadingMore}
                        className="studio-btn-secondary inline-flex h-10 items-center gap-2 px-5 text-[13px] cursor-pointer"
                      >
                        {showcaseLoadingMore && (
                          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.6} aria-hidden="true" />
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
