import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  FolderOpen,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { GlassSheet } from '../components/ShellChrome';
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

const FEATURE_TILES = [
  {
    id: 'video-studio',
    title: 'Cinema Video',
    subtitle: 'Text, image & camera motion up to 1080p',
    badge: 'Live',
    kind: 'video' as const,
  },
  {
    id: 'image-studio',
    title: 'Image Engine',
    subtitle: 'High-contrast portraits, editorial & CGI stills',
    badge: 'Live',
    kind: 'image' as const,
  },
  {
    id: 'anime-style',
    title: 'Anime Presets',
    subtitle: 'Stylized sakuga lighting & atmospheric worlds',
    badge: 'Preset',
    kind: 'image' as const,
  },
  {
    id: 'fast-wallet',
    title: 'bKash & Nagad',
    subtitle: 'Direct instant BDT credits, zero subscription',
    badge: 'Direct',
    kind: 'wallet' as const,
  },
];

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
  const [inlinePrompt, setInlinePrompt] = useState('');
  const [filter, setFilter] = useState<'all' | 'video' | 'image'>('all');
  const [selectedCard, setSelectedCard] = useState<ReikaiShowcaseCard | null>(null);

  const hero = REIKAI_HERO_SLIDES[heroIdx];

  const allCards = useMemo(() => {
    const combined = [...REIKAI_HERO_SLIDES, ...REIKAI_POSTER_CARDS];
    return filter === 'all' ? combined : combined.filter((c) => c.kind === filter);
  }, [filter]);

  const liveModelStrip = useMemo(() => {
    if (videoModels.length > 0) {
      return videoModels.slice(0, 6).map((m) => ({
        id: m.id,
        title: m.name,
        subtitle: m.family,
        badge: m.enabled ? 'Live' : 'Off',
        kind: 'video' as const,
      }));
    }
    return FEATURE_TILES;
  }, [videoModels]);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const promptToUse = inlinePrompt.trim() || hero.prompt;
    if (hero.kind === 'video') {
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

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-24 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] space-y-10 px-4 pt-4 sm:px-6 lg:px-8 lg:pt-5">
        {/* 1. Higgsfield Top Announcement Strip */}
        <section className="flex flex-col gap-3 rounded-[20px] border border-[var(--line)] bg-[var(--surface-subtle)]/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <span className="shrink-0 rounded-full bg-[var(--brand)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--brand-ink)]">
              Direct Pay
            </span>
            <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
              Instant BDT credits with bKash &amp; Nagad — pay only when you generate.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWallet}
            className="touch-press inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--ink)] px-4 py-1.5 text-[12.5px] font-bold text-[var(--bg)] hover:opacity-90 cursor-pointer"
          >
            <span>Top up credits</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>

        {/* 2. Higgsfield Horizontal Feature / Model Strip */}
        <section aria-label="Featured models">
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 sm:overflow-visible sm:px-0">
            {liveModelStrip.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => {
                  if (tile.kind === 'video') onOpenVideo({ model: videoModels.length > 0 ? tile.id : undefined });
                  else if (tile.kind === 'image') onOpenImage();
                  else onOpenWallet();
                }}
                className="hf-bento-tile touch-press flex w-[212px] shrink-0 flex-col justify-between p-3.5 text-left sm:w-full cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-[13.5px] font-bold text-[var(--ink)]">{tile.title}</p>
                  <span className="shrink-0 rounded-full bg-[var(--brand-50)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--brand)]">
                    {tile.badge}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-[var(--muted)]">
                  {tile.subtitle}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* 3. Higgsfield Split Bento Hero Spotlight (Preserved Artworks + Inline Prompt Bar) */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Primary Spotlight Stage (col-span-7) */}
          <div className="group relative min-h-[420px] sm:min-h-[500px] lg:col-span-7 lg:min-h-[560px] overflow-hidden rounded-[26px] border border-[var(--line)] bg-black">
            {REIKAI_HERO_SLIDES.map((slide, idx) => (
              <img
                key={slide.id}
                src={slide.image}
                alt={slide.title}
                className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ${
                  idx === heroIdx ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
                }`}
              />
            ))}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/28 to-black/25" />

            {/* Top floating Reikai liquid-glass switcher pills */}
            <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-2">
              <div className="reikai-glass-capsule inline-flex items-center gap-1 rounded-full p-1">
                {REIKAI_HERO_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    className={`touch-press rounded-full px-3 py-1 text-[11.5px] font-bold transition-colors cursor-pointer ${
                      idx === heroIdx
                        ? 'bg-white text-black'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {slide.title}
                  </button>
                ))}
              </div>
              <span className="rounded-full bg-[var(--brand)] px-2.5 py-1 text-[10.5px] font-bold uppercase text-[var(--brand-ink)]">
                {hero.badge}
              </span>
            </div>

            {/* Bottom Higgsfield Inline Prompt Composer (Reikai liquid glass) */}
            <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 space-y-3">
              <div className="max-w-lg">
                <h1 className="font-display text-[32px] sm:text-[42px] font-bold leading-[1.06] tracking-[-0.025em] text-white">
                  {hero.title}
                </h1>
                <p className="mt-1.5 text-[13.5px] sm:text-[14.5px] text-white/82">
                  {hero.subtitle}
                </p>
              </div>

              <form
                onSubmit={handleHeroSubmit}
                className="flex flex-col gap-2 rounded-[22px] border border-white/20 bg-black/52 p-2 backdrop-blur-2xl sm:flex-row sm:items-center sm:rounded-full"
              >
                <input
                  type="text"
                  value={inlinePrompt}
                  onChange={(e) => setInlinePrompt(e.target.value)}
                  placeholder="Describe your scene, lens, or camera motion…"
                  className="h-10 flex-1 bg-transparent px-3 text-[13.5px] text-white placeholder:text-white/60"
                />
                <button
                  type="submit"
                  className="liquid-glass-cta flex h-10 shrink-0 items-center justify-center gap-1.5 px-5 text-[13px] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right Stacked Bento 2x2 Grid (Preserved 4 Poster Artworks) */}
          <div className="grid grid-cols-2 gap-3.5 lg:col-span-5">
            {REIKAI_POSTER_CARDS.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedCard(card)}
                className="group relative aspect-[3/4] lg:aspect-auto lg:min-h-[272px] overflow-hidden rounded-[22px] border border-[var(--line)] bg-black text-left cursor-pointer"
              >
                <img
                  src={card.image}
                  alt={card.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                <span className="absolute right-2.5 top-2.5 rounded-full border border-white/20 bg-black/50 px-2 py-0.5 text-[10px] font-bold uppercase text-white backdrop-blur-md">
                  {card.badge}
                </span>
                <div className="absolute inset-x-3 bottom-3">
                  <p className="truncate text-[14px] font-bold text-white">{card.title}</p>
                  <p className="truncate text-[11.5px] text-white/75">{card.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Higgsfield "Made with boooqd" Showcase Gallery + Recreate Buttons */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
                Made with boooqd
              </h2>
              <p className="text-[13.5px] text-[var(--muted)]">
                Tap any frame to inspect its prompt or recreate it in one click.
              </p>
            </div>

            <div className="reikai-glass-capsule inline-flex w-fit items-center rounded-full p-1">
              {(['all', 'video', 'image'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`touch-press rounded-full px-4 py-1.5 text-[12.5px] font-bold capitalize cursor-pointer ${
                    filter === item
                      ? 'bg-[var(--ink)] text-[var(--bg)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allCards.map((card) => (
              <article
                key={card.id}
                className="group hf-bento-tile overflow-hidden"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-black">
                  <img
                    src={card.image}
                    alt={card.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-black/50 px-2.5 py-0.5 text-[10.5px] font-bold uppercase text-white backdrop-blur-md">
                    {card.kind}
                  </span>
                  <button
                    type="button"
                    onClick={() => launchCard(card)}
                    className="reikai-glass-capsule touch-press absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Recreate</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-bold text-[var(--ink)]">
                      {card.title}
                    </h3>
                    <p className="truncate text-[12.5px] text-[var(--muted)]">{card.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCard(card)}
                    className="touch-press shrink-0 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] hover:border-[var(--brand)] cursor-pointer"
                  >
                    Inspect
                  </button>
                </div>
              </article>
            ))}

            {/* Real community showcase videos returned by live backend */}
            {showcase.slice(0, 6).map((item) => (
              <article key={item.id} className="group hf-bento-tile overflow-hidden">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-black">
                  <video
                    src={item.video_url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <button
                    type="button"
                    onClick={() => onOpenVideo({ prompt: item.prompt || item.title })}
                    className="reikai-glass-capsule touch-press absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold text-white cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-white" />
                    <span>Recreate</span>
                  </button>
                </div>
                <div className="p-4">
                  <h3 className="truncate text-[15px] font-bold text-[var(--ink)]">{item.title}</h3>
                  <p className="text-[12px] text-[var(--muted)]">
                    Community video · {item.aspect_ratio || '16:9'}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 5. Higgsfield "AI-native creative suite" 4-column Capability Band */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
              AI-native creative suite
            </h2>
            {imageModels.length > 0 && (
              <span className="hidden sm:inline-flex rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1 text-[12px] font-semibold text-[var(--muted)] tabular-nums">
                {videoModels.length + imageModels.length} live engines
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => onOpenVideo()}
              className="hf-bento-tile touch-press flex flex-col justify-between p-5 text-left cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-50)] text-[var(--brand)]">
                <Clapperboard className="h-5 w-5" />
              </div>
              <div className="mt-5">
                <h3 className="text-[15px] font-bold text-[var(--ink)]">Video Studio</h3>
                <p className="mt-1 text-[13px] text-[var(--muted)]">
                  Switch live models, resolution, duration, and aspect ratios.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenImage()}
              className="hf-bento-tile touch-press flex flex-col justify-between p-5 text-left cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-50)] text-[var(--brand)]">
                <ImageIcon className="h-5 w-5" />
              </div>
              <div className="mt-5">
                <h3 className="text-[15px] font-bold text-[var(--ink)]">Image Engine</h3>
                <p className="mt-1 text-[13px] text-[var(--muted)]">
                  Fast high-res generation with real-time BDT cost estimates.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenLibrary}
              className="hf-bento-tile touch-press flex flex-col justify-between p-5 text-left cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-50)] text-[var(--brand)]">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div className="mt-5">
                <h3 className="text-[15px] font-bold text-[var(--ink)]">Asset Library</h3>
                <p className="mt-1 text-[13px] text-[var(--muted)]">
                  Track queued jobs and replay private generated media.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenWallet}
              className="hf-bento-tile touch-press flex flex-col justify-between p-5 text-left cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-50)] text-[var(--brand)]">
                <Wallet className="h-5 w-5" />
              </div>
              <div className="mt-5">
                <h3 className="text-[15px] font-bold text-[var(--ink)]">bKash &amp; Nagad Wallet</h3>
                <p className="mt-1 text-[13px] text-[var(--muted)]">
                  Instant direct verification — no subscription lock-in.
                </p>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Reikai 28px Liquid Glass Inspect / Recreate Sheet */}
      <GlassSheet
        open={Boolean(selectedCard)}
        title={selectedCard?.title || ''}
        onClose={() => setSelectedCard(null)}
      >
        {selectedCard && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-[20px] border border-[var(--line)] bg-black">
              <img
                src={selectedCard.image}
                alt={selectedCard.title}
                className="max-h-72 w-full object-cover"
              />
            </div>
            <p className="rounded-2xl bg-[var(--surface-subtle)] p-4 text-[13px] leading-relaxed text-[var(--muted)]">
              {selectedCard.prompt}
            </p>
            <button
              type="button"
              onClick={() => {
                const target = selectedCard;
                setSelectedCard(null);
                launchCard(target);
              }}
              className="liquid-glass-cta flex h-12 w-full items-center justify-center gap-2 text-[14px] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Recreate in {selectedCard.kind === 'video' ? 'Video Studio' : 'Image Studio'}</span>
            </button>
          </div>
        )}
      </GlassSheet>
    </div>
  );
}
