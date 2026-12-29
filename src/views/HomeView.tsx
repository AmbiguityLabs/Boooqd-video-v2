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
import { prefersReducedMotion, useScrollReveal } from '../lib/motion';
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
  company: string;
  meta: string;
}

function summarizeVideoMeta(m: VideoModelSummary, company: string): string {
  const tags: string[] = [];
  if (Array.isArray(m.input_modes) && m.input_modes.length > 0) {
    const normalized = m.input_modes
      .map((mode) => mode.toLowerCase())
      .filter((mode) => mode === 't2v' || mode === 'i2v' || mode === 'fl2v' || mode === 'r2v');
    if (normalized.includes('t2v')) tags.push('Text');
    if (normalized.includes('i2v')) tags.push('Image');
  }
  if (m.capabilities?.audio) tags.push('Audio');
  if (tags.length === 0) return company;
  return `${company} · ${tags.join(' + ')}`;
}

function summarizeImageMeta(m: CatalogImageModel, company: string): string {
  const minBdt = m.pricing?.min_bdt;
  if (typeof minBdt === 'number' && Number.isFinite(minBdt) && minBdt > 0) {
    return `${company} · From ৳${Math.round(minBdt)}`;
  }
  return company;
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
    const company = logo?.company || 'Studio';
    selected.push({
      id: m.id,
      kind: 'video',
      name: (m.name && m.name.trim()) || formatModelName(m.id),
      company,
      meta: summarizeVideoMeta(m, company),
    });
  };

  const pushImage = (m: CatalogImageModel) => {
    const key = `image:${m.id}`;
    if (usedIds.has(key)) return;
    usedIds.add(key);
    const logo = resolveModelLogo(m.id, formatModelName(m.id));
    const company = logo?.company || 'Studio';
    selected.push({
      id: m.id,
      kind: 'image',
      name: formatModelName(m.id),
      company,
      meta: summarizeImageMeta(m, company),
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
              className="absolute bottom-2.5 left-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-[8px] border border-white/15 bg-black/70 text-[var(--ink)] backdrop-blur-md transition-colors hover:border-[var(--accent-border)] hover:bg-black cursor-pointer"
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
            className="studio-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] cursor-pointer"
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
  const [autoplayAllowed] = useState(() => !shouldDisableAutoplay());
  const playingMapRef = useRef<Map<string, HTMLVideoElement>>(new Map());

  const reelReveal = useScrollReveal<HTMLElement>({ threshold: 0.05, rootMargin: '0px' });
  const featuredReveal = useScrollReveal<HTMLElement>({ threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
  const spotlightReveal = useScrollReveal<HTMLElement>({ threshold: 0.12, rootMargin: '0px 0px -28px 0px' });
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

  // Trigger flagship/trending animation strictly once in view AND catalog data has arrived
  const featuredReady = featuredReveal.visible && featuredModels.length > 0;
  const spotlightReady = spotlightReveal.visible && Boolean(spotlightModel);

  return (
    <div className="min-h-[calc(100dvh-var(--header-h))] bg-transparent pb-24 text-[var(--ink)] md:pb-14">
      <div className="mx-auto max-w-[1720px] space-y-7 px-3 pt-3 sm:space-y-9 sm:px-5 sm:pt-4 lg:px-6">
        {/* 1. Edge-lit 4-up widescreen feature strip with staggered cinematic arrival */}
        <section ref={reelReveal.ref} aria-label="Featured looks">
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

        {/* 2. Precision-Edged Hero Launch Banner + Staggered Trending/Flagship Model Cards */}
        <section
          ref={featuredReveal.ref}
          aria-label="Start creating and trending models"
          className="grid grid-cols-1 gap-4 lg:grid-cols-[1.08fr_1.92fr] lg:items-stretch"
        >
          {/* Left Hero Tile: Precision-edged photography + smooth zoom settle */}
          <div
            style={{ '--reveal-delay': '40ms' } as React.CSSProperties}
            className={`cinema-hero-edge flex min-h-[248px] flex-col justify-between p-6 sm:p-7 ${
              featuredReveal.visible ? 'cinema-reveal-active' : 'cinema-reveal-init'
            }`}
          >
            <img
              src={SCREEN_ART.homeHeroVideo.src}
              alt={SCREEN_ART.homeHeroVideo.alt}
              style={{ objectPosition: SCREEN_ART.homeHeroVideo.position }}
              referrerPolicy="no-referrer"
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                featuredReveal.visible ? 'cinema-hero-media-in' : 'opacity-0'
              }`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(130deg,rgba(10,10,11,0.90)_0%,rgba(10,10,11,0.52)_58%,rgba(10,10,11,0.78)_100%)]"
            />

            <div className="relative z-10 max-w-[360px] space-y-2.5">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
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
                <span>Open video</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenImage()}
                className="inline-flex h-[42px] items-center rounded-[9px] border border-white/20 bg-black/55 px-4 text-[12.5px] font-semibold text-[var(--ink)] backdrop-blur-md transition-colors hover:border-[var(--accent-border)] hover:bg-black/80 cursor-pointer"
              >
                Create image
              </button>
            </div>
          </div>

          {/* Right 3x2 Trending / Flagship Model Cards — sleek machined obsidian with staggered sheen arrival */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredModels.length > 0 ? (
              featuredModels.map((card, idx) => (
                <button
                  key={`${card.kind}:${card.id}`}
                  type="button"
                  style={{ '--reveal-delay': `${idx * 90}ms` } as React.CSSProperties}
                  onClick={() => {
                    if (card.kind === 'video') {
                      onOpenVideo({ model: card.id });
                    } else {
                      onOpenImage({ model: card.id });
                    }
                  }}
                  className={`cinema-flagship-card group flex min-h-[126px] flex-col justify-between p-4.5 text-left cursor-pointer ${
                    featuredReady ? 'cinema-reveal-active cinema-sheen-active' : 'cinema-reveal-init'
                  }`}
                >
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] border border-white/12 bg-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors group-hover:border-[var(--accent-border)]">
                        <ModelLogo modelId={card.id} modelName={card.name} kind={card.kind} size={22} />
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)] transition-colors group-hover:text-[var(--ink-secondary)]">
                        {card.kind}
                      </span>
                    </div>

                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-white/10 bg-white/[0.03] text-[var(--text-muted)] transition-all duration-200 group-hover:border-[var(--accent-border)] group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent)]">
                      <ArrowUpRight
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    </span>
                  </div>

                  <div className="relative z-10 mt-5 min-w-0 space-y-0.5">
                    <p className="truncate text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                      {card.name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[var(--muted)] tabular-nums">
                      {card.meta}
                    </p>
                  </div>
                </button>
              ))
            ) : (
              Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="min-h-[126px] w-full rounded-[12px]" />
              ))
            )}
          </div>
        </section>

        {/* 3. Dramatic Framed Flagship Spotlight Stage — enters with blur-to-sharp rise + sheen sweep */}
        {spotlightModel && (
          <section
            ref={spotlightReveal.ref}
            aria-label="Featured model spotlight"
            className={`cinema-spotlight-stage px-5 py-12 text-center sm:px-8 sm:py-16 ${
              spotlightReady ? 'cinema-spotlight-active cinema-sheen-active' : 'cinema-reveal-init'
            }`}
          >
            <div className="relative z-10 mx-auto flex max-w-[820px] flex-col items-center gap-5">
              <div className="flex h-14 w-14 items-center justify-center rounded-[14px] border border-white/14 bg-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_14px_34px_rgba(0,0,0,0.65)]">
                <ModelLogo
                  modelId={spotlightModel.id}
                  modelName={spotlightModel.name}
                  kind={spotlightModel.kind}
                  size={34}
                />
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                  Flagship · {spotlightLogo?.company || 'Studio'}
                </p>
                <h2 className="text-[30px] font-extrabold uppercase leading-[1.02] tracking-[-0.03em] text-[var(--ink)] sm:text-[48px]">
                  {spotlightModel.name}
                </h2>
                <p className="text-[13px] font-medium text-[var(--muted)]">
                  {spotlightModel.meta} · pay per generation in BDT
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    spotlightModel.kind === 'video'
                      ? onOpenVideo({ model: spotlightModel.id })
                      : onOpenImage({ model: spotlightModel.id })
                  }
                  className="studio-btn-primary inline-flex h-[44px] items-center gap-1.5 rounded-[9px] px-6 text-[13px] font-bold cursor-pointer"
                >
                  <span>Create with {spotlightModel.name}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenImage()}
                  className="studio-btn-secondary h-[44px] rounded-[9px] px-5 text-[13px] font-semibold cursor-pointer"
                >
                  Open Image Studio
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 4. Extra editorial mood frame (precision-edged, staggered arrival) */}
        {CREATIVE_MOODS.length > 4 && (
          <section ref={moodsReveal.ref} className="space-y-3.5" aria-label="More visual moods">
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
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-white/15 bg-black/50 text-[var(--accent)]">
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
