import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  FolderOpen,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import {
  CalligraphicDivider,
  CalligraphicFlourish,
  KineticRibbon,
  ViewfinderCorners,
} from '../components/MotionChrome';
import { StudioDialog } from '../components/ShellChrome';
import { aspectRatioToCss } from '../lib/aspect';
import { useCountUp, useScrollReveal } from '../lib/motion';
import {
  REIKAI_HERO_SLIDES,
  REIKAI_POSTER_CARDS,
  type ReikaiShowcaseCard,
} from '../lib/reikaiAssets';
import type { CatalogImageModel, ShowcaseItem, VideoModelSummary } from '../types/studio';

interface HomeViewProps {
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  showcase: ShowcaseItem[];
  onOpenVideo: (preset?: { prompt?: string; model?: string }) => void;
  onOpenImage: (preset?: { prompt?: string; model?: string }) => void;
  onOpenLibrary: () => void;
  onOpenWallet: () => void;
}

const FALLBACK_TILES = [
  {
    id: 'video-studio',
    title: 'Video Studio',
    subtitle: 'Text & image-to-video up to 1080p',
    kind: 'video' as const,
  },
  {
    id: 'image-studio',
    title: 'Image Studio',
    subtitle: 'High-resolution stills & aspect controls',
    kind: 'image' as const,
  },
  {
    id: 'asset-library',
    title: 'Asset Library',
    subtitle: 'Auto-tracked jobs, replay & downloads',
    kind: 'library' as const,
  },
  {
    id: 'bdt-wallet',
    title: 'BDT Wallet',
    subtitle: 'Instant bKash, Nagad & Rocket credits',
    kind: 'wallet' as const,
  },
];

function SafeImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[var(--surface-subtle)] text-[var(--muted)] ${className || ''}`}
      >
        <ImageIcon className="h-6 w-6 opacity-60" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function CommunityVideoCard({
  item,
  index,
  visible,
  onRecreate,
}: {
  item: ShowcaseItem;
  index: number;
  visible: boolean;
  onRecreate: () => void;
}) {
  const [videoFailed, setVideoFailed] = useState(false);
  const ratio = aspectRatioToCss(item.aspect_ratio, '16 / 9');

  return (
    <article
      className={`studio-card group overflow-hidden ${visible ? 'anim-film-gate' : 'opacity-0'}`}
      style={{ animationDelay: `${Math.min(index, 6) * 65}ms` }}
    >
      <div
        className="relative w-full overflow-hidden bg-[var(--surface-subtle)]"
        style={{ aspectRatio: ratio }}
      >
        {!videoFailed ? (
          <video
            src={item.video_url}
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
            onMouseEnter={(e) => {
              e.currentTarget.play().catch(() => {});
            }}
            onMouseLeave={(e) => {
              e.currentTarget.pause();
            }}
            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[12px] text-[var(--muted)]">
            <Play className="h-5 w-5 opacity-60" />
            <span>Preview unavailable</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        <ViewfinderCorners subtle />
        <button
          type="button"
          onClick={onRecreate}
          className="chroma-sweep absolute bottom-3 right-3 inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-black/75 px-4 text-[13px] font-medium text-white backdrop-blur-sm hover:bg-black/90 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Recreate</span>
        </button>
      </div>
      <div className="px-3.5 py-3">
        <h3 className="truncate text-[13.5px] font-semibold text-[var(--ink)]">{item.title}</h3>
        <p className="mt-0.5 text-[12px] text-[var(--muted)] tabular-nums">
          Video · {item.aspect_ratio || '16:9'}
        </p>
      </div>
    </article>
  );
}

export function HomeView({
  videoModels,
  imageModels,
  showcase,
  onOpenVideo,
  onOpenImage,
  onOpenLibrary,
  onOpenWallet,
}: HomeViewProps) {
  const [heroIdx, setHeroIdx] = useState(0);
  const [isPromptFocused, setIsPromptFocused] = useState(false);
  const [composerMode, setComposerMode] = useState<'video' | 'image'>('video');
  const [inlinePrompt, setInlinePrompt] = useState('');
  const [filter, setFilter] = useState<'all' | 'video' | 'image'>('all');
  const [selectedCard, setSelectedCard] = useState<ReikaiShowcaseCard | null>(null);

  const modelsReveal = useScrollReveal<HTMLElement>({ threshold: 0.1 });
  const statsReveal = useScrollReveal<HTMLElement>({ threshold: 0.15 });
  const showcaseReveal = useScrollReveal<HTMLElement>({ threshold: 0.08 });
  const toolsReveal = useScrollReveal<HTMLElement>({ threshold: 0.1 });

  const animatedVideoCount = useCountUp(videoModels.length, statsReveal.visible, 620);
  const animatedImageCount = useCountUp(imageModels.length, statsReveal.visible, 720);
  const animatedMethodCount = useCountUp(3, statsReveal.visible, 520);

  // Smooth auto-advance hero spotlight every 6s unless typing inside composer
  useEffect(() => {
    if (isPromptFocused || REIKAI_HERO_SLIDES.length <= 1) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setHeroIdx((prev) => (prev + 1) % REIKAI_HERO_SLIDES.length);
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPromptFocused, heroIdx]);

  const hero = REIKAI_HERO_SLIDES[heroIdx];

  const liveModelStrip = useMemo(() => {
    if (videoModels.length > 0) {
      return videoModels.slice(0, 6).map((m) => ({
        id: m.id,
        title: m.name,
        subtitle: `${m.family} · ${m.enabled ? 'Available' : 'Unavailable'}`,
        kind: 'video' as const,
      }));
    }
    return FALLBACK_TILES;
  }, [videoModels]);

  // De-duplicated gallery: poster frames stay distinct from the hero spotlight
  const visiblePosters = useMemo(() => {
    if (filter === 'video') return [];
    return REIKAI_POSTER_CARDS;
  }, [filter]);

  const visibleVideos = useMemo(() => {
    if (filter === 'image') return [];
    return showcase.slice(0, 6);
  }, [filter, showcase]);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const promptToUse = inlinePrompt.trim() || hero.prompt;
    if (composerMode === 'video') {
      onOpenVideo({ prompt: promptToUse });
    } else {
      onOpenImage({ prompt: promptToUse });
    }
  };

  const launchCard = (card: ReikaiShowcaseCard) => {
    if (card.kind === 'video') {
      onOpenVideo({ prompt: card.prompt });
    } else {
      onOpenImage({ prompt: card.prompt });
    }
  };

  const modelGridCols =
    liveModelStrip.length >= 6
      ? 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6'
      : liveModelStrip.length === 5
        ? 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5'
        : 'sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="bg-[var(--bg)] pb-14 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] space-y-10 px-4 pt-5 sm:px-6 lg:px-8 lg:pt-6">
        {/* 1. Above-the-fold Hero Spotlight */}
        <section className="animate-hero-iris relative min-h-[420px] sm:min-h-[480px] lg:min-h-[520px] overflow-hidden rounded-[18px] border border-[var(--line)] bg-black">
          {REIKAI_HERO_SLIDES.map((slide, idx) => (
            <SafeImage
              key={slide.id}
              src={slide.image}
              alt={slide.title}
              className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                idx === heroIdx
                  ? 'opacity-100 scale-100'
                  : 'opacity-0 scale-[1.03] pointer-events-none'
              }`}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/32 to-black/20" />

          {/* Clean top slide controls (GPU scaleX progress fill on active slide) */}
          <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {REIKAI_HERO_SLIDES.map((slide, idx) => {
                const isActive = idx === heroIdx;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    aria-label={`Show ${slide.title}`}
                    aria-pressed={isActive}
                    className={`relative h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-300 cursor-pointer ${
                      isActive ? 'w-9 bg-white/30' : 'w-2 bg-white/40 hover:bg-white/75'
                    }`}
                  >
                    {isActive && (
                      <span
                        key={`${slide.id}-${heroIdx}-${isPromptFocused ? 'paused' : 'run'}`}
                        className="anim-slide-bar absolute inset-0 rounded-full bg-white"
                        style={{ animationPlayState: isPromptFocused ? 'paused' : 'running' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <span className="hidden sm:inline text-[12px] font-medium text-white/80">
              {hero.title} · <span className="font-calligraphy italic text-[14px]">{hero.aspectRatio}</span>
            </span>
          </div>

          {/* Bottom focal anchor: Calligraphic Headline + Inline Prompt Composer */}
          <div className="absolute inset-x-4 bottom-4 sm:inset-x-8 sm:bottom-8 space-y-4">
            <div className="max-w-2xl">
              <h1 className="animate-calligraphy-rise text-[28px] sm:text-[40px] lg:text-[46px] font-bold leading-[1.06] tracking-[-0.03em] text-white">
                Create video and stills with{' '}
                <span className="font-calligraphy italic font-medium text-[1.16em] tracking-[-0.01em] text-white/95">
                  transparent
                </span>{' '}
                credits
              </h1>
              <CalligraphicFlourish className="mt-2 h-3 w-40" />
              <p className="animate-drift-in mt-2 max-w-xl text-[13.5px] sm:text-[15px] text-white/80">
                Pay per generation in BDT via bKash, Nagad, and Rocket — no monthly subscription required.
              </p>
            </div>

            <form
              onSubmit={handleHeroSubmit}
              className="animate-composer-float flex flex-col gap-2.5 rounded-[16px] border border-white/15 bg-black/75 p-2.5 backdrop-blur-md sm:flex-row sm:items-center max-w-3xl"
            >
              {/* Mode selector */}
              <div className="inline-flex shrink-0 items-center gap-1 rounded-[11px] bg-white/10 p-1 w-fit">
                {(['video', 'image'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setComposerMode(m)}
                    className={`inline-flex h-9 min-w-[74px] items-center justify-center rounded-[8px] px-4 text-[13px] font-medium capitalize transition-colors cursor-pointer ${
                      composerMode === m
                        ? 'bg-white text-black font-semibold'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={inlinePrompt}
                onChange={(e) => setInlinePrompt(e.target.value)}
                onFocus={() => setIsPromptFocused(true)}
                onBlur={() => setIsPromptFocused(false)}
                placeholder={`Describe your ${composerMode} scene…`}
                className="h-11 flex-1 bg-transparent px-3 text-[14px] text-white placeholder:text-white/55 focus:outline-none min-w-0"
              />

              <button
                type="submit"
                className="studio-btn-primary chroma-sweep inline-flex h-11 shrink-0 items-center justify-center gap-2 px-6 text-[13.5px] whitespace-nowrap cursor-pointer"
              >
                <span>Generate</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>

        {/* Kinetic GPU-only Studio Capability Ribbon */}
        <KineticRibbon />

        {/* 2. Balanced Model / Entry Strip (distinct directional reveal per card) */}
        <section
          ref={modelsReveal.ref}
          aria-label="Models and workspace"
          className="perf-section"
        >
          <div className={`grid grid-cols-1 gap-3 ${modelGridCols}`}>
            {liveModelStrip.map((tile, idx) => {
              const variants = [
                'anim-reveal-left',
                'anim-reveal-up',
                'anim-reveal-wipe',
                'anim-reveal-right',
              ];
              const animClass = variants[idx % variants.length];
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => {
                    if (tile.kind === 'video') {
                      onOpenVideo({ model: videoModels.length > 0 ? tile.id : undefined });
                    } else if (tile.kind === 'image') {
                      onOpenImage();
                    } else if (tile.kind === 'library') {
                      onOpenLibrary();
                    } else {
                      onOpenWallet();
                    }
                  }}
                  style={{ animationDelay: `${idx * 55}ms` }}
                  className={`studio-card chroma-sweep flex flex-col justify-between p-4 text-left cursor-pointer ${
                    modelsReveal.visible ? animClass : 'opacity-0'
                  }`}
                >
                  <p className="truncate text-[14px] font-semibold text-[var(--ink)]">{tile.title}</p>
                  <p className="mt-1 line-clamp-1 text-[12px] text-[var(--muted)]">{tile.subtitle}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2b. Live Catalog & Studio Facts Strip (real props only, zero mock metrics) */}
        <section
          ref={statsReveal.ref}
          aria-label="Studio facts"
          className="perf-section grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-white/[0.08] bg-white/[0.07] lg:grid-cols-4"
        >
          {[
            {
              label: 'Live video models',
              eyebrow: 'motion',
              value: `${animatedVideoCount}`,
              anim: 'anim-reveal-left',
            },
            {
              label: 'Live image models',
              eyebrow: 'stills',
              value: `${animatedImageCount}`,
              anim: 'anim-reveal-up',
            },
            {
              label: 'Monthly subscription',
              eyebrow: 'pay per run',
              value: '0৳',
              anim: 'anim-reveal-wipe',
            },
            {
              label: 'Instant BDT methods',
              eyebrow: 'bKash · Nagad · Rocket',
              value: `${animatedMethodCount}`,
              anim: 'anim-reveal-right',
            },
          ].map((stat, idx) => (
            <div
              key={stat.label}
              style={{ animationDelay: `${idx * 60}ms` }}
              className={`bg-[var(--bg)] px-5 py-5 ${statsReveal.visible ? stat.anim : 'opacity-0'}`}
            >
              <p className="font-calligraphy italic text-[14px] tracking-[0.02em] text-white/55">
                {stat.eyebrow}
              </p>
              <p className="mt-1 font-mono text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] text-white tabular-nums">
                {stat.value}
              </p>
              <p className="mt-0.5 text-[12.5px] text-zinc-400">{stat.label}</p>
            </div>
          ))}
        </section>

        {/* 3. De-duplicated Showcase Gallery (unified filter across curated & live community items) */}
        <section ref={showcaseReveal.ref} className="perf-section space-y-5">
          <CalligraphicDivider visible={showcaseReveal.visible} className="mb-1" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-[var(--ink)]">
                Explore showcase
              </h2>
              <p className="mt-0.5 text-[13.5px] text-[var(--muted)]">
                Inspect prompts or launch any frame directly inside the studio.
              </p>
            </div>

            <div className="studio-segmented w-fit">
              {(['all', 'image', 'video'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`studio-seg-btn capitalize ${
                    filter === item
                      ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Portrait 3:4 Image Frames (no horizontal cropping, distinct per-card entrance) */}
          {visiblePosters.length > 0 && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {visiblePosters.map((card, idx) => {
                const posterAnims = [
                  'anim-reveal-wipe',
                  'anim-reveal-up',
                  'anim-reveal-right',
                  'anim-reveal-left',
                ];
                return (
                  <article
                    key={card.id}
                    style={{ animationDelay: `${idx * 70}ms` }}
                    className={`studio-card chroma-sweep group overflow-hidden ${
                      showcaseReveal.visible ? posterAnims[idx % posterAnims.length] : 'opacity-0'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCard(card)}
                      className="relative block aspect-[3/4] w-full overflow-hidden bg-[var(--surface-subtle)] text-left cursor-pointer"
                    >
                      <SafeImage
                        src={card.image}
                        alt={card.title}
                        className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <ViewfinderCorners />
                      <div className="absolute inset-x-3 bottom-3">
                        <p className="truncate text-[13.5px] font-semibold text-white">
                          {card.title}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-white/75">
                          Image · {card.aspectRatio}
                        </p>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {/* Live Community Videos (16:9 ratio-accurate) */}
          {visibleVideos.length > 0 && (
            <div className="space-y-3">
              {filter === 'all' && visiblePosters.length > 0 && (
                <h3 className="text-[14px] font-semibold text-[var(--ink-secondary)]">
                  Community videos
                </h3>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleVideos.map((item, idx) => (
                  <CommunityVideoCard
                    key={item.id}
                    item={item}
                    index={idx}
                    visible={showcaseReveal.visible}
                    onRecreate={() => onOpenVideo({ prompt: item.prompt || item.title })}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Helpful empty fallback when Video tab is selected before live community videos load */}
          {filter === 'video' && visibleVideos.length === 0 && (
            <div className="studio-panel grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
              {REIKAI_HERO_SLIDES.map((slide) => (
                <article key={slide.id} className="studio-card overflow-hidden">
                  <div className="relative aspect-video w-full overflow-hidden bg-black">
                    <SafeImage
                      src={slide.image}
                      alt={slide.title}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <button
                      type="button"
                      onClick={() => launchCard(slide)}
                      className="absolute bottom-3 right-3 inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-black/75 px-4 text-[13px] font-medium text-white backdrop-blur-sm hover:bg-black/90 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Recreate</span>
                    </button>
                  </div>
                  <div className="p-3.5">
                    <p className="text-[13.5px] font-semibold text-[var(--ink)]">{slide.title}</p>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                      Video · {slide.aspectRatio}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 4. Compact 4-column Suite Row (distinct directional entrances & icon micro-motions) */}
        <section ref={toolsReveal.ref} className="perf-section space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              Studio tools
            </h2>
            {videoModels.length + imageModels.length > 0 && (
              <p className="text-[12.5px] text-[var(--muted)] tabular-nums">
                {videoModels.length} video · {imageModels.length} image models
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => onOpenVideo()}
              className={`studio-card chroma-sweep group flex items-start gap-3.5 p-4 text-left cursor-pointer ${
                toolsReveal.visible ? 'anim-reveal-left' : 'opacity-0'
              }`}
            >
              <Clapperboard className="tool-icon-tilt mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-secondary)]" strokeWidth={1.75} />
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--ink)]">Video Studio</h3>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  Model selection, duration, resolution, and live BDT quotes.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenImage()}
              style={{ animationDelay: '65ms' }}
              className={`studio-card chroma-sweep group flex items-start gap-3.5 p-4 text-left cursor-pointer ${
                toolsReveal.visible ? 'anim-reveal-up' : 'opacity-0'
              }`}
            >
              <ImageIcon className="tool-icon-zoom mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-secondary)]" strokeWidth={1.75} />
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--ink)]">Image Studio</h3>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  Dynamic schema controls and reference uploads per model.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenLibrary}
              style={{ animationDelay: '130ms' }}
              className={`studio-card chroma-sweep group flex items-start gap-3.5 p-4 text-left cursor-pointer ${
                toolsReveal.visible ? 'anim-reveal-wipe' : 'opacity-0'
              }`}
            >
              <FolderOpen className="tool-icon-lift mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-secondary)]" strokeWidth={1.75} />
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--ink)]">Library</h3>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  Live job tracking, downloads, cancellation, and prompt recall.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenWallet}
              style={{ animationDelay: '195ms' }}
              className={`studio-card chroma-sweep group flex items-start gap-3.5 p-4 text-left cursor-pointer ${
                toolsReveal.visible ? 'anim-reveal-right' : 'opacity-0'
              }`}
            >
              <Wallet className="tool-icon-slide mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-secondary)]" strokeWidth={1.75} />
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--ink)]">Wallet &amp; ledger</h3>
                <p className="mt-1 text-[12.5px] text-[var(--muted)]">
                  Direct bKash, Nagad &amp; Rocket top-ups with full history.
                </p>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Full-Screen Showcase Frame Inspector */}
      <StudioDialog
        open={Boolean(selectedCard)}
        fullBleed
        title={selectedCard?.title || ''}
        subtitle={
          selectedCard
            ? `${selectedCard.kind === 'video' ? 'Video' : 'Image'} prompt · ${selectedCard.aspectRatio}`
            : undefined
        }
        badge={
          selectedCard?.kind === 'video' ? (
            <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.9} />
          ) : (
            <ImageIcon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          )
        }
        onClose={() => setSelectedCard(null)}
      >
        {selectedCard && (
          <div className="grid min-h-[calc(100dvh-64px)] w-full grid-cols-1 lg:grid-cols-[1.35fr_0.65fr]">
            <div className="flex items-center justify-center bg-black p-4 sm:p-8 lg:p-12 lg:border-r lg:border-white/[0.08]">
              <SafeImage
                src={selectedCard.image}
                alt={selectedCard.title}
                className="max-h-[72vh] lg:max-h-[80vh] w-full rounded-[14px] object-contain bg-black"
              />
            </div>

            <div className="flex flex-col justify-between gap-6 bg-[#040406] p-6 sm:p-8 lg:p-10 pb-[max(32px,env(safe-area-inset-bottom))]">
              <div className="space-y-5">
                <div>
                  <p className="font-calligraphy italic text-[16px] text-white/60">
                    {selectedCard.kind === 'video' ? 'Cinema motion frame' : 'Studio still frame'}
                  </p>
                  <h3 className="mt-1 text-[24px] sm:text-[28px] font-bold tracking-[-0.025em] text-white">
                    {selectedCard.title}
                  </h3>
                  <p className="mt-1 text-[13px] text-zinc-400 tabular-nums">
                    {selectedCard.aspectRatio} · {selectedCard.year}
                  </p>
                </div>

                <div className="space-y-2 border-t border-white/[0.08] pt-5">
                  <p className="text-[12px] font-medium text-zinc-400">
                    Prompt
                  </p>
                  <p className="text-[14.5px] leading-relaxed text-zinc-200">
                    {selectedCard.prompt}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = selectedCard;
                  setSelectedCard(null);
                  launchCard(target);
                }}
                className="studio-btn-primary chroma-sweep flex h-12 w-full items-center justify-center gap-2 px-6 text-[14.5px] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Recreate in {selectedCard.kind === 'video' ? 'Video' : 'Image'} Studio</span>
              </button>
            </div>
          </div>
        )}
      </StudioDialog>
    </div>
  );
}
