import React, { useState } from 'react';
import { CREDIT_PACKS_BDT, CreditPackCard } from '../components/TopUpSheet';
import {
  CornerBrackets,
  IconApertureFrame,
  IconArrowDiagonal,
  IconArrowRightSharp,
  IconCinemaFrame,
} from '../components/StudioIcons';
import { Panel, Skeleton } from '../components/ui/Primitives';
import { EXPLORE_SHOWCASE_CARDS, STUDIO_VISUALS } from '../lib/visuals';
import type { CatalogAllResponse, ShowcaseItem, StudioRoute } from '../types/studio';

interface LandingViewProps {
  catalog: CatalogAllResponse | null;
  showcase: ShowcaseItem[];
  showcaseLoading: boolean;
  onStartCreating: () => void;
  onNavigate: (route: StudioRoute) => void;
  onSelectPack: (amountBdt: number) => void;
  onLaunchPrompt?: (target: 'video' | 'image', prompt: string) => void;
}

const HERO_FRAMES = [
  { id: 'arena', label: 'Arena Wide', image: STUDIO_VISUALS.dustArena },
  { id: 'armor', label: 'Armor Detail', image: STUDIO_VISUALS.armorPortrait },
  { id: 'lime', label: 'Street Hour', image: STUDIO_VISUALS.limeStreet },
  { id: 'crimson', label: 'Studio Neon', image: STUDIO_VISUALS.presetCrimson },
];

export function LandingView({
  catalog,
  showcase,
  showcaseLoading,
  onStartCreating,
  onNavigate,
  onSelectPack,
  onLaunchPrompt,
}: LandingViewProps) {
  const [heroPrompt, setHeroPrompt] = useState('');
  const [heroMode, setHeroMode] = useState<'video' | 'image'>('video');
  const [frameIdx, setFrameIdx] = useState(0);

  const videoEnabledCount = catalog?.data.video.filter((m) => m.enabled).length ?? 0;
  const imageEnabledCount = catalog?.data.image.filter((m) => m.enabled).length ?? 0;
  const activeFrame = HERO_FRAMES[frameIdx];

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = heroPrompt.trim();
    if (onLaunchPrompt && text) {
      onLaunchPrompt(heroMode, text);
      return;
    }
    onNavigate(heroMode);
  };

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg)]">
      {/* Asymmetric Split Editorial Hero */}
      <section className="border-b border-[var(--border)] arch-grid-bg">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[580px]">
          {/* Left Typography + Command Prompt Column */}
          <div className="lg:col-span-6 flex flex-col justify-between p-6 md:p-10 lg:p-12 border-b lg:border-b-0 lg:border-r border-[var(--border)] gap-10">
            <div className="space-y-5 max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--accent)] tabular-nums">
                {catalog
                  ? `${videoEnabledCount} video live · ${imageEnabledCount} image models`
                  : 'Prepaid AI studio · BDT'}
              </p>
              <h1 className="text-[38px] sm:text-[48px] xl:text-[58px] font-extrabold font-display uppercase tracking-tight leading-[0.98] text-white [text-wrap:balance]">
                Direct Cinema &amp; Still Frames.
              </h1>
              <p className="text-[15px] text-[var(--muted)] leading-relaxed max-w-md">
                Generate video clips and high-resolution images in one sharp workspace. Pay per job in BDT with zero subscriptions.
              </p>
            </div>

            <div className="space-y-4">
              {/* Architectural inline command bar */}
              <form
                onSubmit={handleHeroSubmit}
                className="border border-[var(--border-strong)] rounded-[4px] bg-[var(--surface)] overflow-hidden"
              >
                <div className="flex items-center border-b border-[var(--border)] bg-[var(--rail)]">
                  <button
                    type="button"
                    onClick={() => setHeroMode('video')}
                    className={`flex-1 h-9 inline-flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider studio-transition cursor-pointer ${
                      heroMode === 'video'
                        ? 'bg-[var(--surface-2)] text-[var(--accent)] border-b-2 border-[var(--accent)]'
                        : 'text-[var(--muted)] hover:text-white'
                    }`}
                  >
                    <IconCinemaFrame size={14} />
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMode('image')}
                    className={`flex-1 h-9 inline-flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider border-l border-[var(--border)] studio-transition cursor-pointer ${
                      heroMode === 'image'
                        ? 'bg-[var(--surface-2)] text-[var(--accent)] border-b-2 border-[var(--accent)]'
                        : 'text-[var(--muted)] hover:text-white'
                    }`}
                  >
                    <IconApertureFrame size={14} />
                    <span>Image</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch">
                  <input
                    type="text"
                    value={heroPrompt}
                    onChange={(e) => setHeroPrompt(e.target.value)}
                    placeholder="Type a scene prompt and launch..."
                    aria-label="Scene prompt"
                    className="flex-1 min-w-0 h-12 px-4 bg-transparent text-[14px] text-white placeholder:text-[var(--subtle)] focus:shadow-none"
                  />
                  <button
                    type="submit"
                    className="h-12 px-5 bg-[var(--cta-bg)] hover:bg-[var(--accent)] text-[#0C0D10] text-[12px] font-bold uppercase tracking-wide inline-flex items-center justify-center gap-2 whitespace-nowrap studio-transition cursor-pointer shrink-0"
                  >
                    <span>Generate</span>
                    <IconArrowRightSharp size={14} />
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onStartCreating}
                  className="text-[12px] font-semibold text-white hover:text-[var(--accent)] inline-flex items-center gap-1.5 studio-transition cursor-pointer"
                >
                  <span>Open Video Studio</span>
                  <IconArrowDiagonal size={14} />
                </button>
                <span className="text-[var(--subtle)]" aria-hidden="true">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="text-[12px] font-medium text-[var(--muted)] hover:text-white studio-transition cursor-pointer"
                >
                  Browse studio index
                </button>
              </div>
            </div>
          </div>

          {/* Right Full-Height Cinema Viewport with Switchable Frames */}
          <div className="lg:col-span-6 relative flex flex-col bg-[#08090B] p-5 md:p-7 gap-3">
            <div className="relative flex-1 min-h-[280px] rounded-[4px] border border-[var(--border-strong)] overflow-hidden">
              <CornerBrackets />
              <img
                src={activeFrame.image}
                alt={activeFrame.label}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20"
                aria-hidden="true"
              />
              <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between text-[11px] font-semibold text-white tabular-nums">
                <span className="uppercase tracking-wider">{activeFrame.label}</span>
                <span className="text-[var(--accent)]">0{frameIdx + 1} / 0{HERO_FRAMES.length}</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {HERO_FRAMES.map((frame, idx) => (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => setFrameIdx(idx)}
                  className={`relative aspect-[16/10] rounded-[3px] overflow-hidden border studio-transition cursor-pointer ${
                    idx === frameIdx
                      ? 'border-[var(--accent)] opacity-100'
                      : 'border-[var(--border)] opacity-55 hover:opacity-90'
                  }`}
                >
                  <img
                    src={frame.image}
                    alt={frame.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Numbered Studio Index Grid */}
      <section className="max-w-[1440px] mx-auto w-full px-5 md:px-10 py-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
          <h2 className="text-[22px] md:text-[26px] font-extrabold font-display uppercase tracking-tight text-white">
            01. Studio Presets
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-[12px] font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Explore index</span>
            <IconArrowDiagonal size={14} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {EXPLORE_SHOWCASE_CARDS.map((card, idx) => (
            <button
              key={card.id}
              type="button"
              onClick={() =>
                onLaunchPrompt ? onLaunchPrompt(card.route, card.prompt) : onNavigate(card.route)
              }
              className="group text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]/60 rounded-[4px] overflow-hidden studio-transition cursor-pointer flex flex-col"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-[#101217]">
                <img
                  src={card.image}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-[3px] bg-black/70 border border-white/15 text-white group-hover:text-[var(--accent)] group-hover:border-[var(--accent)] inline-flex items-center justify-center studio-transition">
                  <IconArrowDiagonal size={14} />
                </span>
              </div>
              <div className="p-3.5 space-y-1 flex-1">
                <p className="text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                  0{idx + 1} · {card.accentLabel}
                </p>
                <h3 className="text-[13px] font-bold font-display uppercase text-white">
                  {card.title}
                </h3>
                <p className="text-[12px] text-[var(--muted)] line-clamp-1">{card.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Live Public Showcase */}
      {showcaseLoading || showcase.length > 0 ? (
        <section className="max-w-[1440px] mx-auto w-full px-5 md:px-10 pb-14 space-y-5">
          <h2 className="text-[22px] md:text-[26px] font-extrabold font-display uppercase tracking-tight text-white border-b border-[var(--border)] pb-4">
            02. Public Showcase
          </h2>
          {showcaseLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="aspect-video w-full" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {showcase.map((item) => (
                <Panel key={item.id} className="overflow-hidden">
                  <div className="aspect-video w-full bg-[var(--rail)]">
                    <video
                      src={item.video_url}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                      aria-label={item.title}
                    />
                  </div>
                  <div className="p-3.5">
                    <p className="text-[13px] font-semibold text-white truncate">{item.title}</p>
                  </div>
                </Panel>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Prepaid BDT Credit Packs */}
      <section className="max-w-[1440px] mx-auto w-full px-5 md:px-10 pb-16 space-y-6">
        <div className="border-b border-[var(--border)] pb-4 space-y-1">
          <h2 className="text-[22px] md:text-[26px] font-extrabold font-display uppercase tracking-tight text-white">
            03. Prepaid Credit Packs
          </h2>
          <p className="text-[13px] text-[var(--muted)]">
            Top up once in BDT via bKash, Nagad, or Rocket. No monthly lock-in.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CREDIT_PACKS_BDT.map((pack) => (
            <CreditPackCard
              key={pack.bdt}
              pack={pack}
              creditsPerBdt={catalog?.credits_per_bdt ?? null}
              onSelect={() => onSelectPack(pack.bdt)}
            />
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-[var(--border)] bg-[var(--rail)] px-5 md:px-10 py-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4 text-[12px] text-[var(--muted)]">
          <span className="font-display font-bold text-white text-[14px]">boooqd</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => onNavigate('explore')} className="hover:text-white cursor-pointer">
              Explore
            </button>
            <button type="button" onClick={() => onNavigate('video')} className="hover:text-white cursor-pointer">
              Video
            </button>
            <button type="button" onClick={() => onNavigate('image')} className="hover:text-white cursor-pointer">
              Image
            </button>
            <button type="button" onClick={() => onNavigate('wallet')} className="hover:text-white cursor-pointer">
              Credits
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
