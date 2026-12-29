import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { ModelLogo } from '../ModelLogo';
import { Skeleton } from '../States';
import { resolveModelLogo } from '../../lib/modelLogos';
import { prefersReducedMotion } from '../../lib/motion';
import { formatModelName } from '../../lib/schema';
import type { CatalogImageModel, VideoModelSummary } from '../../types/studio';

export interface FlagshipSliderModel {
  id: string;
  kind: 'video' | 'image';
  name: string;
  company: string;
  tagline: string;
  specs: string[];
  priceLabel: string | null;
}

type FilterMode = 'all' | 'video' | 'image';

const FLAGSHIP_VIDEO_ORDER: readonly string[] = [
  'seedance-2.6',
  'kling-v4.5-preview',
  'veo-3.1',
  'kling-v4',
  'minimax-h3-max',
  'wan-3.0-prime',
  'gemini-omni-1.2-flash',
  'grok-imagine-video-1.5',
  'pixverse-v7',
  'muse-video-2',
  'magi-2',
  'seedance-2.5',
  'minimax-h3',
  'wan-3.0',
];

const FLAGSHIP_IMAGE_ORDER: readonly string[] = [
  'nano-banana-pro',
  'gpt-image-2.5-flare',
  'gpt-image-2.5',
  'seedream-5.5',
  'flux-3.1',
  'mj-v9',
  'nano-banana-3',
  'gpt-image-2',
  'nano-banana-2.1',
  'nano-banana-2',
  'kling-image',
  'qwen-image',
];

const MAX_SLIDER_MODELS = 18;
const AUTO_ADVANCE_MS = 4600;

function getVideoSpecs(m: VideoModelSummary): string[] {
  const specs: string[] = [];
  const modes = Array.isArray(m.input_modes)
    ? m.input_modes.map((v) => v.toLowerCase())
    : [];
  if (modes.includes('t2v')) specs.push('Text');
  if (modes.includes('i2v')) specs.push('Image');
  if (modes.includes('fl2v')) specs.push('Start/End');
  if (modes.includes('r2v')) specs.push('Ref');
  if (m.capabilities?.audio) specs.push('Audio');
  return specs.slice(0, 3);
}

function toVideoCard(m: VideoModelSummary): FlagshipSliderModel {
  const displayName = (m.name && m.name.trim()) || formatModelName(m.id);
  const logo = resolveModelLogo(m.id, displayName);
  const company = logo?.company || 'Studio';
  const specs = getVideoSpecs(m);
  return {
    id: m.id,
    kind: 'video',
    name: displayName,
    company,
    tagline: `${company} video`,
    specs: specs.length > 0 ? specs : ['Video'],
    priceLabel: null,
  };
}

function toImageCard(m: CatalogImageModel): FlagshipSliderModel {
  const displayName = formatModelName(m.id);
  const logo = resolveModelLogo(m.id, displayName);
  const company = logo?.company || 'Studio';
  const minBdt = m.pricing?.min_bdt;
  const priceLabel =
    typeof minBdt === 'number' && Number.isFinite(minBdt) && minBdt > 0
      ? `From ৳${Math.round(minBdt)}`
      : null;
  return {
    id: m.id,
    kind: 'image',
    name: displayName,
    company,
    tagline: `${company} image`,
    specs: ['Image'],
    priceLabel,
  };
}

/**
 * Curates strictly real, enabled hosted flagship models from the live catalog.
 * Avoids flooding the slider with redundant "-std" / "-beta" clones while
 * keeping one crisp hero variant per flagship family across video & image.
 */
export function buildFlagshipSliderModels(
  videoModels: VideoModelSummary[],
  imageModels: CatalogImageModel[],
): { videos: FlagshipSliderModel[]; images: FlagshipSliderModel[]; all: FlagshipSliderModel[] } {
  const enabledVideos = videoModels.filter((m) => m.enabled);
  const enabledImages = imageModels.filter((m) => m.enabled);

  const pickedVideos: FlagshipSliderModel[] = [];
  const usedVideoIds = new Set<string>();

  const pushVideo = (m?: VideoModelSummary) => {
    if (!m || usedVideoIds.has(m.id)) return;
    usedVideoIds.add(m.id);
    pickedVideos.push(toVideoCard(m));
  };

  for (const id of FLAGSHIP_VIDEO_ORDER) {
    pushVideo(enabledVideos.find((m) => m.id === id));
  }
  for (const prefix of ['seedance', 'kling', 'veo', 'minimax', 'wan', 'gemini-omni']) {
    if (pickedVideos.length >= 10) break;
    const hit = enabledVideos.find(
      (m) =>
        !usedVideoIds.has(m.id) &&
        m.id.toLowerCase().startsWith(prefix) &&
        !m.id.toLowerCase().includes('beta') &&
        !m.id.toLowerCase().includes('mini'),
    );
    pushVideo(hit);
  }
  for (const m of enabledVideos) {
    if (pickedVideos.length >= 12) break;
    if (!m.id.toLowerCase().includes('beta')) pushVideo(m);
  }
  for (const m of enabledVideos) {
    if (pickedVideos.length >= 12) break;
    pushVideo(m);
  }

  const pickedImages: FlagshipSliderModel[] = [];
  const usedImageIds = new Set<string>();
  const usedImageRoots = new Set<string>();

  const pushImage = (m?: CatalogImageModel, dedupeRoot = true) => {
    if (!m || usedImageIds.has(m.id)) return;
    const root = m.id.toLowerCase().replace(/-(std|lite|turbo|beta)$/i, '');
    if (dedupeRoot && usedImageRoots.has(root)) return;
    usedImageIds.add(m.id);
    usedImageRoots.add(root);
    pickedImages.push(toImageCard(m));
  };

  for (const target of FLAGSHIP_IMAGE_ORDER) {
    const exact = enabledImages.find((m) => m.id.toLowerCase() === target);
    if (exact) {
      pushImage(exact);
      continue;
    }
    const prefixHit = enabledImages.find(
      (m) =>
        !usedImageIds.has(m.id) &&
        m.id.toLowerCase().startsWith(target) &&
        !m.id.toLowerCase().endsWith('-std'),
    );
    pushImage(prefixHit);
  }
  for (const m of enabledImages) {
    if (pickedImages.length >= 10) break;
    if (!m.id.toLowerCase().endsWith('-std')) pushImage(m, true);
  }
  for (const m of enabledImages) {
    if (pickedImages.length >= 10) break;
    pushImage(m, false);
  }

  const all: FlagshipSliderModel[] = [];
  const maxLen = Math.max(pickedVideos.length, pickedImages.length);
  for (let i = 0; i < maxLen && all.length < MAX_SLIDER_MODELS; i++) {
    if (pickedVideos[i]) all.push(pickedVideos[i]);
    if (all.length >= MAX_SLIDER_MODELS) break;
    if (pickedImages[i]) all.push(pickedImages[i]);
  }

  return { videos: pickedVideos, images: pickedImages, all };
}

interface FlagshipModelSliderProps {
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  enabledCount: number;
  onOpenVideo: (preset?: { model?: string }) => void;
  onOpenImage: (preset?: { model?: string }) => void;
  onActiveModelChange?: (model: FlagshipSliderModel | null) => void;
}

export function FlagshipModelSlider({
  videoModels,
  imageModels,
  onOpenVideo,
  onOpenImage,
  onActiveModelChange,
}: FlagshipModelSliderProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isInteracting, setIsInteracting] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rafRef = useRef<number | null>(null);

  const curated = useMemo(
    () => buildFlagshipSliderModels(videoModels, imageModels),
    [videoModels, imageModels],
  );

  const models = useMemo(() => {
    if (filter === 'video') return curated.videos;
    if (filter === 'image') return curated.images;
    return curated.all;
  }, [curated, filter]);

  const safeActiveIndex = models.length > 0 ? Math.min(activeIndex, models.length - 1) : 0;

  useEffect(() => {
    setActiveIndex(0);
    const track = trackRef.current;
    if (track) {
      track.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [filter]);

  useEffect(() => {
    onActiveModelChange?.(models[safeActiveIndex] || null);
  }, [models, safeActiveIndex, onActiveModelChange]);

  const scrollToCard = useCallback((index: number) => {
    const track = trackRef.current;
    const card = cardRefs.current[index];
    if (!track || !card) return;
    const targetLeft = card.offsetLeft - track.offsetLeft;
    track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    setActiveIndex(index);
  }, []);

  const handleStep = useCallback(
    (delta: number) => {
      if (models.length <= 1) return;
      const next = (safeActiveIndex + delta + models.length) % models.length;
      scrollToCard(next);
    },
    [models.length, safeActiveIndex, scrollToCard],
  );

  const handleScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const track = trackRef.current;
      if (!track || models.length === 0) return;
      const scrollLeft = track.scrollLeft;
      let closest = 0;
      let minDist = Infinity;
      for (let i = 0; i < models.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const dist = Math.abs(el.offsetLeft - track.offsetLeft - scrollLeft);
        if (dist < minDist) {
          minDist = dist;
          closest = i;
        }
      }
      setActiveIndex(closest);
    });
  }, [models.length]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Quiet auto-advance without any play/pause button; pauses silently on hover/touch/focus/reduced motion
  useEffect(() => {
    if (isInteracting || models.length <= 1 || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      const track = trackRef.current;
      if (!track) return;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 24;
      if (atEnd) {
        scrollToCard(0);
      } else {
        handleStep(1);
      }
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isInteracting, models.length, scrollToCard, handleStep]);

  return (
    <section
      aria-label="Flagship models"
      className="space-y-3"
      onMouseEnter={() => setIsInteracting(true)}
      onMouseLeave={() => setIsInteracting(false)}
      onTouchStart={() => setIsInteracting(true)}
      onTouchEnd={() => setIsInteracting(false)}
      onFocus={() => setIsInteracting(true)}
      onBlur={() => setIsInteracting(false)}
    >
      {/* Minimal header: title + filter + subtle arrows (no play/pause button) */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[14px] font-bold uppercase tracking-[0.06em] text-[var(--ink)] sm:text-[15px]">
          Flagship Models
        </h2>

        <div className="flex items-center gap-2">
          <div className="studio-segmented" role="tablist" aria-label="Filter models">
            {([
              { id: 'all', label: 'All' },
              { id: 'video', label: 'Video' },
              { id: 'image', label: 'Image' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                data-active={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className="studio-seg-btn min-h-[30px] px-2.5 text-[11.5px] uppercase tracking-[0.05em] cursor-pointer"
              >
                {tab.label}
              </button>
            ))}
          </div>

          {models.length > 1 && (
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                aria-label="Previous model"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-white/[0.05] text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.12] hover:text-[var(--accent)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleStep(1)}
                aria-label="Next model"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-white/[0.05] text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.12] hover:text-[var(--accent)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Ultra-minimalistic horizontal model slider */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:gap-3 sm:px-0"
      >
        {models.length > 0 ? (
          models.map((card, idx) => {
            const isCurrent = idx === safeActiveIndex;
            return (
              <button
                key={`${card.kind}:${card.id}`}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => {
                  if (card.kind === 'video') {
                    onOpenVideo({ model: card.id });
                  } else {
                    onOpenImage({ model: card.id });
                  }
                }}
                className={`cinema-flagship-card group relative flex w-[68vw] max-w-[236px] shrink-0 snap-start items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer sm:w-[228px] ${
                  isCurrent ? 'border-[rgba(215,255,0,0.42)]' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-black/58">
                    <ModelLogo
                      modelId={card.id}
                      modelName={card.name}
                      kind={card.kind}
                      size={24}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold tracking-[-0.015em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                      {card.name}
                    </p>
                    <p className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--muted)]">
                      {card.kind}
                    </p>
                  </div>
                </div>

                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-all duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
            );
          })
        ) : (
          Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className="h-[68px] w-[68vw] max-w-[236px] shrink-0 rounded-[14px] sm:w-[228px]"
            />
          ))
        )}
      </div>

      {/* Subtle position ticks */}
      {models.length > 1 && (
        <div className="flex items-center gap-1" aria-label="Slide position">
          {models.map((m, idx) => {
            const active = idx === safeActiveIndex;
            return (
              <button
                key={`dot:${m.kind}:${m.id}`}
                type="button"
                onClick={() => scrollToCard(idx)}
                aria-label={m.name}
                aria-current={active ? 'true' : undefined}
                className={`h-[2px] rounded-full transition-all duration-200 cursor-pointer ${
                  active
                    ? 'w-6 bg-[var(--accent)]'
                    : 'w-2 bg-white/15 hover:bg-white/35'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
