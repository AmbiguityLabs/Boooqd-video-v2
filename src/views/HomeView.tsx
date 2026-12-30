import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  FlagshipModelSlider,
  type FlagshipSliderModel,
} from '../components/home/FlagshipModelSlider';
import { ModelLogo } from '../components/ModelLogo';
import { ErrorState, Skeleton } from '../components/States';
import { CornerTicks } from '../components/ui/CardPrimitives';
import { aspectRatioToCss } from '../lib/aspect';
import { useI18n } from '../lib/i18n';
import { prefersReducedMotion, useScrollReveal } from '../lib/motion';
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

function ShowcaseVideoTile({
  item,
  index,
  revealed,
  autoplayAllowed,
  requestPlay,
  releasePlay,
  onUsePrompt,
}: {
  item: ShowcaseItem;
  index: number;
  revealed: boolean;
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
  const delayMs = `${Math.min(index, 5) * 80}ms`;

  return (
    <article
      style={{ '--reveal-delay': delayMs } as React.CSSProperties}
      className={`group flex flex-col ${revealed ? 'cinema-reveal-active' : 'cinema-reveal-init'}`}
    >
      <div
        ref={containerRef}
        className="cinema-edge-media relative w-full overflow-hidden"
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
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.035]"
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
              className="bq-icon-btn absolute bottom-2.5 left-2.5 z-10 h-10 w-10 rounded-[9px] border-0 bg-black/82 text-[var(--ink)] transition-colors hover:bg-black/95 hover:text-[var(--accent)] cursor-pointer md:h-9 md:w-9"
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
          <p className="truncate text-[13px] font-bold uppercase tracking-[0.015em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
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
            aria-label="Recreate"
            title="Recreate"
            className="studio-btn-secondary bq-icon-btn h-9 w-9 shrink-0 rounded-[9px] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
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
  const { t } = useI18n();
  const [autoplayAllowed] = useState(() => !shouldDisableAutoplay());
  const [activeSliderModel, setActiveSliderModel] = useState<FlagshipSliderModel | null>(null);
  const playingMapRef = useRef<Map<string, HTMLVideoElement>>(new Map());

  const heroReveal = useScrollReveal<HTMLElement>({ threshold: 0.05, rootMargin: '0px' });
  const reelReveal = useScrollReveal<HTMLElement>({ threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
  const moodsReveal = useScrollReveal<HTMLElement>({ threshold: 0.1, rootMargin: '0px 0px -24px 0px' });
  const showcaseReveal = useScrollReveal<HTMLElement>({ threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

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

  const showShowcaseSection =
    showcaseLoading || Boolean(showcaseError) || showcase.length > 0;

  const reelMoods = CREATIVE_MOODS.slice(0, 4);
  const enabledCount = useMemo(
    () =>
      videoModels.filter((m) => m.enabled).length +
      imageModels.filter((m) => m.enabled).length,
    [videoModels, imageModels],
  );

  const spotlightMeta = activeSliderModel
    ? activeSliderModel.priceLabel || activeSliderModel.specs.join(' · ')
    : '';
  const spotlightReady = heroReveal.visible && Boolean(activeSliderModel);

  return (
    <div className="min-h-[calc(100dvh-var(--header-h))] bg-transparent pb-12 text-[var(--ink)] md:pb-14">
      <div className="mx-auto max-w-[1440px] space-y-7 px-4 pt-3 sm:space-y-9 sm:px-6 sm:pt-4 lg:px-8">
        {/* 1. Hosted Flagship Premium Models Slider — directly above the fold */}
        <FlagshipModelSlider
          videoModels={videoModels}
          imageModels={imageModels}
          enabledCount={enabledCount}
          onOpenVideo={onOpenVideo}
          onOpenImage={onOpenImage}
          onActiveModelChange={setActiveSliderModel}
        />

        {/* 2. Hero Launch Banner + Live-Synced Spotlight Stage */}
        <section
          ref={heroReveal.ref}
          aria-label="Start creating and active flagship spotlight"
          className="grid grid-cols-1 gap-4 lg:grid-cols-[1.06fr_1.34fr] lg:items-stretch"
        >
          {/* Left Hero Tile: Precision-edged photography + smooth zoom settle */}
          <div
            style={{ '--reveal-delay': '40ms' } as React.CSSProperties}
            className={`cinema-hero-edge flex min-h-[248px] flex-col justify-between border border-dotted border-white/14 p-6 sm:p-7 ${
              heroReveal.visible ? 'cinema-reveal-active' : 'cinema-reveal-init'
            }`}
          >
            <CornerTicks />
            <img
              src={SCREEN_ART.homeHeroVideo.src}
              alt={SCREEN_ART.homeHeroVideo.alt}
              style={{ objectPosition: SCREEN_ART.homeHeroVideo.position }}
              referrerPolicy="no-referrer"
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                heroReveal.visible ? 'cinema-hero-media-in' : 'opacity-0'
              }`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(130deg,rgba(10,10,11,0.90)_0%,rgba(10,10,11,0.52)_58%,rgba(10,10,11,0.78)_100%)]"
            />

            <div className="relative z-10 max-w-[360px] space-y-2.5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                {enabledCount > 0 ? `${enabledCount} Live Models` : 'Pay Per Generation'}
              </p>
              <h1 className="text-[24px] font-extrabold uppercase leading-[1.05] tracking-[-0.025em] text-[var(--ink)] sm:text-[28px]">
                Create <span className="text-[var(--accent)]">video &amp; image</span> in taka
              </h1>
              <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                Direct cinema clips and crisp stills transparently in BDT. No subscription lock-in.
              </p>
            </div>

            <div className="relative z-10 mt-7 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenVideo()}
                className="studio-btn-primary inline-flex h-[42px] items-center gap-1.5 rounded-[9px] px-4.5 text-[12.5px] font-bold uppercase tracking-[0.02em] cursor-pointer"
              >
                <span>{t('home.openVideo')}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenImage()}
                className="inline-flex h-[42px] items-center rounded-[9px] border-0 bg-white/[0.12] px-4 text-[12.5px] font-semibold text-[var(--ink)] transition-colors hover:bg-white/[0.19] cursor-pointer"
              >
                {t('home.createImage')}
              </button>
            </div>
          </div>

          {/* Right Live-Synced Flagship Spotlight Stage */}
          {activeSliderModel ? (
            <div
              className={`cinema-spotlight-stage flex flex-col items-center justify-center px-5 py-9 text-center sm:px-8 sm:py-10 ${
                spotlightReady ? 'cinema-spotlight-active cinema-sheen-active' : 'cinema-reveal-init'
              }`}
            >
              <CornerTicks accent />
              <div className="relative z-10 mx-auto flex max-w-[560px] flex-col items-center gap-4">
                <div className="flex h-13 w-13 items-center justify-center rounded-[13px] border-0 bg-white/[0.08] shadow-[0_14px_34px_rgba(0,0,0,0.55)]">
                  <ModelLogo
                    modelId={activeSliderModel.id}
                    modelName={activeSliderModel.name}
                    kind={activeSliderModel.kind}
                    size={30}
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                    Spotlight · {activeSliderModel.company} · {activeSliderModel.kind}
                  </p>
                  <h2 className="text-[26px] font-extrabold uppercase leading-[1.03] tracking-[-0.03em] text-[var(--ink)] sm:text-[36px]">
                    {activeSliderModel.name}
                  </h2>
                  <p className="text-[12.5px] font-medium text-[var(--muted)] tabular-nums">
                    {activeSliderModel.tagline}
                    {spotlightMeta ? ` · ${spotlightMeta}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      activeSliderModel.kind === 'video'
                        ? onOpenVideo({ model: activeSliderModel.id })
                        : onOpenImage({ model: activeSliderModel.id })
                    }
                    className="studio-btn-primary inline-flex h-[42px] items-center gap-1.5 rounded-[9px] px-5 text-[12.5px] font-bold cursor-pointer"
                  >
                    <span>Create with {activeSliderModel.name}</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      activeSliderModel.kind === 'video' ? onOpenImage() : onOpenVideo()
                    }
                    className="studio-btn-secondary h-[42px] rounded-[9px] px-4.5 text-[12.5px] font-semibold cursor-pointer"
                  >
                    {activeSliderModel.kind === 'video' ? 'Open Image Studio' : 'Open Video Studio'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Skeleton className="min-h-[248px] w-full rounded-[18px]" />
          )}
        </section>

        {/* 3. Edge-lit 4-up widescreen editorial mood strip */}
        <section ref={reelReveal.ref} className="space-y-3.5" aria-label="Featured looks">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[15px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
              {t('home.featuredLooks')}
            </h2>
            <button
              type="button"
              onClick={() => onOpenVideo()}
              className="text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--accent)] cursor-pointer"
            >
              {t('home.openStudio')}
            </button>
          </div>
          <div className="no-scrollbar -mx-3 -my-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 py-2 sm:mx-0 sm:my-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:py-0 lg:grid-cols-4 lg:gap-4">
            {reelMoods.map((mood, idx) => (
              <button
                key={mood.id}
                type="button"
                style={{ '--reveal-delay': `${idx * 85}ms` } as React.CSSProperties}
                onClick={() => {
                  if (mood.kind === 'video') {
                    onOpenVideo({ prompt: mood.prompt });
                  } else {
                    onOpenImage({ prompt: mood.prompt });
                  }
                }}
                className={`group flex w-[82vw] max-w-[340px] shrink-0 snap-start flex-col text-left cursor-pointer sm:w-auto sm:max-w-none ${
                  reelReveal.visible ? 'cinema-reveal-active' : 'cinema-reveal-init'
                }`}
              >
                <div className="cinema-edge-media relative aspect-[16/9] w-full overflow-hidden">
                  <img
                    src={mood.image}
                    alt={mood.alt}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.045]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.04)_0%,transparent_35%,rgba(10,10,11,0.38)_100%)]"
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

        {/* 4. Extra editorial mood frame (precision-edged, staggered arrival) */}
        {CREATIVE_MOODS.length > 4 && (
          <section ref={moodsReveal.ref} className="space-y-3.5" aria-label="More visual moods">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-[15px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
                {t('home.starterLooks')}
              </h2>
              <button
                type="button"
                onClick={() => onOpenImage()}
                className="text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--accent)] cursor-pointer"
              >
                {t('home.openStudio')}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {CREATIVE_MOODS.slice(4).map((mood, idx) => (
                <button
                  key={mood.id}
                  type="button"
                  style={{ '--reveal-delay': `${idx * 100}ms` } as React.CSSProperties}
                  onClick={() => {
                    if (mood.kind === 'video') {
                      onOpenVideo({ prompt: mood.prompt });
                    } else {
                      onOpenImage({ prompt: mood.prompt });
                    }
                  }}
                  className={`cinema-edge-media group relative aspect-[16/9] w-full overflow-hidden text-left cursor-pointer ${
                    moodsReveal.visible ? 'cinema-reveal-active' : 'cinema-reveal-init'
                  }`}
                >
                  <img
                    src={mood.image}
                    alt={mood.alt}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />
                  <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                  <div className="cinema-glass-caption absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-bold uppercase tracking-[0.02em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                        {mood.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--ink-secondary)]">
                        {mood.subtitle}
                      </p>
                    </div>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border-0 bg-white/[0.09] text-[var(--accent)]">
                      <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 5. Strictly live /showcase videos */}
        {showShowcaseSection && (
          <section ref={showcaseReveal.ref} className="space-y-3.5" aria-label="Showcase">
            <h2 className="text-[15px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
              {t('home.showcase')}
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
                  <div key={idx} className="space-y-2">
                    <Skeleton className="aspect-video w-full rounded-[10px]" />
                    <Skeleton className="h-3.5 w-1/2 rounded-[4px]" />
                  </div>
                ))}
              </div>
            ) : (
              showcase.length > 0 && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {showcase.map((item, idx) => (
                      <ShowcaseVideoTile
                        key={item.id}
                        item={item}
                        index={idx}
                        revealed={showcaseReveal.visible}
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
