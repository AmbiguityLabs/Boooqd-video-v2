import React from 'react';
import {
  CornerBrackets,
  IconApertureFrame,
  IconArchiveVault,
  IconArrowDiagonal,
  IconArrowRightSharp,
  IconCinemaFrame,
  IconCreditSlab,
  IconFilmStrip,
  IconShutterSpark,
} from '../components/StudioIcons';
import { Button, EmptyState, ErrorState, Panel, Skeleton } from '../components/ui/Primitives';
import { EXPLORE_SHOWCASE_CARDS, STUDIO_VISUALS } from '../lib/visuals';
import type { CatalogAllResponse, ShowcaseItem, StudioRoute } from '../types/studio';

interface ExploreViewProps {
  catalog: CatalogAllResponse | null;
  showcase: ShowcaseItem[];
  showcaseLoading: boolean;
  showcaseError: string | null;
  onRetryShowcase: () => void;
  onNavigate: (route: StudioRoute) => void;
  onUsePrompt: (prompt: string) => void;
  onLaunchPreset?: (
    target: 'video' | 'image',
    opts?: { prompt?: string; draft?: boolean; resolution?: string },
  ) => void;
}

export function ExploreView({
  catalog,
  showcase,
  showcaseLoading,
  showcaseError,
  onRetryShowcase,
  onNavigate,
  onUsePrompt,
  onLaunchPreset,
}: ExploreViewProps) {
  const videoEnabledCount = catalog?.data.video.filter((m) => m.enabled).length ?? 0;
  const imageEnabledCount = catalog?.data.image.filter((m) => m.enabled).length ?? 0;

  const launch = (
    target: 'video' | 'image',
    opts?: { prompt?: string; draft?: boolean; resolution?: string },
  ) => {
    if (onLaunchPreset) {
      onLaunchPreset(target, opts);
      return;
    }
    if (opts?.prompt && target === 'video') {
      onUsePrompt(opts.prompt);
      return;
    }
    onNavigate(target);
  };

  const commandRows = [
    {
      id: 'video',
      index: '01',
      title: 'Video Studio',
      meta: catalog ? `${videoEnabledCount} live` : 'Motion',
      icon: <IconCinemaFrame size={16} />,
      action: () => onNavigate('video'),
    },
    {
      id: 'image',
      index: '02',
      title: 'Image Studio',
      meta: catalog ? `${imageEnabledCount} models` : 'Stills',
      icon: <IconApertureFrame size={16} />,
      action: () => onNavigate('image'),
    },
    {
      id: 'draft',
      index: '03',
      title: 'Draft Lane',
      meta: '480p fast test',
      icon: <IconShutterSpark size={15} />,
      action: () => launch('video', { draft: true, resolution: '480p' }),
    },
    {
      id: 'frames',
      index: '04',
      title: 'Frame Control',
      meta: 'Image-to-video',
      icon: <IconFilmStrip size={15} />,
      action: () => onNavigate('video'),
    },
    {
      id: 'history',
      index: '05',
      title: 'Asset Archive',
      meta: 'Saved jobs',
      icon: <IconArchiveVault size={16} />,
      action: () => onNavigate('history'),
    },
    {
      id: 'wallet',
      index: '06',
      title: 'Credit Packs',
      meta: 'Prepaid BDT',
      icon: <IconCreditSlab size={16} />,
      action: () => onNavigate('wallet'),
    },
  ];

  const [leadCard, ...secondaryCards] = EXPLORE_SHOWCASE_CARDS;

  return (
    <div className="max-w-[1440px] mx-auto w-full px-4 md:px-6 py-6 space-y-8">
      {/* Asymmetric Magazine Bento (Lead frame + 3 stacked index rows) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <button
          type="button"
          onClick={() => launch(leadCard.route, { prompt: leadCard.prompt })}
          className="lg:col-span-7 group relative rounded-[4px] border border-[var(--border-strong)] bg-[#08090B] overflow-hidden text-left min-h-[300px] lg:min-h-[390px] cursor-pointer"
        >
          <CornerBrackets />
          <img
            src={leadCard.image}
            alt={leadCard.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/15"
            aria-hidden="true"
          />
          <span className="absolute top-4 right-4 w-9 h-9 rounded-[4px] bg-black/65 border border-white/20 text-white group-hover:text-[var(--accent)] group-hover:border-[var(--accent)] inline-flex items-center justify-center studio-transition">
            <IconArrowDiagonal size={16} />
          </span>
          <div className="absolute bottom-5 left-5 right-5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent)]">
              Featured · {leadCard.accentLabel}
            </p>
            <h1 className="text-[28px] md:text-[36px] font-extrabold font-display uppercase leading-[1.02] text-white">
              {leadCard.title}
            </h1>
            <p className="text-[13px] text-[#D1D5DB] max-w-lg">{leadCard.description}</p>
          </div>
        </button>

        <div className="lg:col-span-5 flex flex-col border border-[var(--border)] rounded-[4px] divide-y divide-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {secondaryCards.map((card, idx) => (
            <button
              key={card.id}
              type="button"
              onClick={() => launch(card.route, { prompt: card.prompt })}
              className="group flex-1 flex items-stretch gap-3.5 p-3 text-left hover:bg-[var(--surface-2)] studio-transition cursor-pointer"
            >
              <div className="w-28 sm:w-32 shrink-0 rounded-[3px] overflow-hidden border border-[var(--border)] bg-[var(--rail)]">
                <img
                  src={card.image}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] tabular-nums">
                    0{idx + 2} · {card.accentLabel}
                  </span>
                  <IconArrowDiagonal
                    size={14}
                    className="text-[var(--muted)] group-hover:text-[var(--accent)] shrink-0 studio-transition"
                  />
                </div>
                <div>
                  <h2 className="text-[14px] font-bold font-display uppercase text-white truncate">
                    {card.title}
                  </h2>
                  <p className="text-[12px] text-[var(--muted)] line-clamp-1 mt-0.5">
                    {card.description}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Hairline-divided 6-command horizontal strip with top-right icons */}
      <section className="border border-[var(--border)] rounded-[4px] bg-[var(--surface)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-[var(--border)] overflow-hidden">
        {commandRows.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.action}
            className="group p-4 text-left hover:bg-[var(--surface-2)] flex flex-col justify-between gap-6 studio-transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-[var(--muted)]">
              <span className="text-[10px] font-bold tabular-nums">{item.index}</span>
              <span className="group-hover:text-[var(--accent)] studio-transition">{item.icon}</span>
            </div>
            <div>
              <p className="text-[13px] font-bold text-white group-hover:text-[var(--accent)] studio-transition">
                {item.title}
              </p>
              <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">{item.meta}</p>
            </div>
          </button>
        ))}
      </section>

      {/* Compact Horizontal Studio Banner */}
      <section className="relative rounded-[4px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden p-5 md:p-6 flex flex-wrap items-center justify-between gap-4">
        <img
          src={STUDIO_VISUALS.nightTrails}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-20"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[var(--bg)]/95 via-[var(--bg)]/85 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 space-y-1">
          <h2 className="text-[18px] font-extrabold font-display uppercase text-white">
            Pay per generation in BDT
          </h2>
          <p className="text-[13px] text-[var(--muted)]">
            Prepaid top-ups via bKash, Nagad, or Rocket. No monthly lock-in.
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-2.5">
          <Button variant="primary" onClick={() => onNavigate('video')}>
            <span>Open Video Studio</span>
            <IconArrowRightSharp size={14} />
          </Button>
        </div>
      </section>

      {/* Public Showcase */}
      <section className="space-y-4">
        <div className="flex items-end justify-between border-b border-[var(--border)] pb-3">
          <h2 className="text-[18px] font-extrabold font-display uppercase tracking-tight text-white">
            Public Showcase
          </h2>
        </div>

        {showcaseLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="aspect-video w-full" />
            ))}
          </div>
        ) : showcaseError ? (
          <ErrorState message={showcaseError} onRetry={onRetryShowcase} />
        ) : showcase.length === 0 ? (
          <Panel>
            <EmptyState
              icon={<IconCinemaFrame size={22} />}
              message="No public showcase videos published yet. Select a studio card above to start creating."
              actionLabel="Start creating"
              onAction={() => onNavigate('video')}
            />
          </Panel>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {showcase.map((item) => (
              <Panel key={item.id} className="overflow-hidden flex flex-col">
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
                <div className="p-3.5 flex items-center justify-between gap-3 mt-auto">
                  <p className="text-[13px] font-semibold text-white truncate">{item.title}</p>
                  {typeof item.prompt === 'string' && item.prompt.trim().length > 0 ? (
                    <Button size="sm" variant="secondary" onClick={() => onUsePrompt(item.prompt!.trim())}>
                      Use prompt
                    </Button>
                  ) : null}
                </div>
              </Panel>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
