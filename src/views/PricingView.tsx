import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Clapperboard,
  Image as ImageIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ModelLogo } from '../components/ModelLogo';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import {
  ApiError,
  estimateVideoJob,
  fetchTopupMethods,
  formatCreditsToBdt,
} from '../lib/api';
import { resolveModelLogo } from '../lib/modelLogos';
import {
  deriveImageFamily,
  formatModelName,
  getDurationPresets,
  getVideoModelSpec,
} from '../lib/schema';
import type {
  CatalogImageModel,
  TopupMethodsResponse,
  VideoModelSummary,
} from '../types/studio';

const CANDIDATE_PACKS = [100, 500, 1000, 2000];
const MAX_CONCURRENT_ESTIMATES = 4;

const TIER_META: Record<number, { name: string; subtitle: string; featured?: boolean }> = {
  100: { name: 'Starter', subtitle: 'Try flagship models with a small top-up.' },
  500: { name: 'Creator', subtitle: 'Balanced credits for daily videos & stills.', featured: true },
  1000: { name: 'Studio', subtitle: 'Built for multi-scene shoots & client drafts.' },
  2000: { name: 'Production', subtitle: 'High-volume runway for campaigns & reels.' },
};

interface VideoEstimateEntry {
  status: 'loading' | 'ready' | 'error';
  valid: boolean;
  costCredits: number | null;
  creditsPerBdt: number | null;
  estimatedBdt: number | null;
  testedSeconds: number;
  testedResolution: string;
  testedAudio: boolean;
  note?: string;
  error?: string;
}

function buildVideoEstimateKey(
  modelId: string,
  seconds: number,
  resolution: string,
  audio: boolean,
): string {
  return `${modelId}|${seconds}|${resolution}|${audio ? '1' : '0'}`;
}

function resolveEstimateParamsForModel(
  model: VideoModelSummary,
  targetSeconds: number,
  targetResolution: string,
  targetAudio: boolean,
) {
  const spec = getVideoModelSpec(model.id, model.input_modes, model.capabilities);
  const presets = getDurationPresets(spec);
  // Pick closest supported preset to targetSeconds
  let seconds = spec.defaultSeconds;
  if (presets.includes(targetSeconds)) {
    seconds = targetSeconds;
  } else {
    seconds = presets.reduce((best, cur) =>
      Math.abs(cur - targetSeconds) < Math.abs(best - targetSeconds) ? cur : best,
    spec.defaultSeconds);
  }

  // Pick matching resolution if supported, otherwise model's default
  const resolution = spec.resolutions.includes(targetResolution)
    ? targetResolution
    : spec.defaultResolution;

  const generateAudio = spec.supportsAudio ? targetAudio : false;

  return {
    seconds,
    resolution,
    aspectRatio: spec.defaultAspectRatio,
    generateAudio,
    supportsAudio: spec.supportsAudio,
  };
}

function formatTaka(bdt: number | null | undefined): string {
  if (bdt === null || bdt === undefined || !Number.isFinite(bdt)) return '—';
  const rounded = Math.round(bdt * 100) / 100;
  return `৳${rounded.toLocaleString('en-US', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function PricingView({
  videoModels,
  imageModels,
  catalogLoaded,
  catalogError,
  creditsPerBdt: catalogCreditsPerBdt,
  onRetryCatalog,
  onTopUp,
  onOpenVideo,
  onOpenImage,
}: {
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  catalogLoaded: boolean;
  catalogError: string | null;
  creditsPerBdt: number | null;
  onRetryCatalog: () => void;
  onTopUp: (amountBdt: number) => void;
  onOpenVideo: (preset: { model: string; aspectRatio?: string; settings?: Record<string, unknown> }) => void;
  onOpenImage: (preset: { model: string }) => void;
}) {
  // Real top-up rules & conversion rate from backend
  const [methodsInfo, setMethodsInfo] = useState<TopupMethodsResponse | null>(null);
  const [methodsLoading, setMethodsLoading] = useState(true);
  const [methodsError, setMethodsError] = useState<string | null>(null);
  const [methodsRetryTick, setMethodsRetryTick] = useState(0);

  // Interactive calculator & estimate controls
  const [selectedAmount, setSelectedAmount] = useState<number>(500);
  const [amountInput, setAmountInput] = useState<string>('500');
  const [targetSeconds, setTargetSeconds] = useState<number>(5);
  const [targetResolution, setTargetResolution] = useState<string>('720p');
  const [targetAudio, setTargetAudio] = useState<boolean>(false);

  // Table filter & sort controls
  const [categoryTab, setCategoryTab] = useState<'all' | 'video' | 'image'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'most' | 'lowest' | 'name'>('most');

  // Video estimate cache keyed by `${modelId}|${seconds}|${resolution}|${audio}`
  const [estimateCache, setEstimateCache] = useState<Record<string, VideoEstimateEntry>>({});
  const cacheRef = useRef<Record<string, VideoEstimateEntry>>({});
  cacheRef.current = estimateCache;
  const [estimateRetryTick, setEstimateRetryTick] = useState(0);

  // Load real payment limits & conversion rate
  useEffect(() => {
    const ctrl = new AbortController();
    setMethodsLoading(true);
    setMethodsError(null);
    fetchTopupMethods(ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setMethodsInfo(res);
        setSelectedAmount((prev) => {
          const clamped = Math.min(res.max_topup_bdt, Math.max(res.min_topup_bdt, prev));
          setAmountInput(String(clamped));
          return clamped;
        });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setMethodsInfo(null);
          setMethodsError('Could not load top-up rates. Please try again.');
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setMethodsLoading(false);
      });
    return () => ctrl.abort();
  }, [methodsRetryTick]);

  const enabledVideoModels = useMemo(
    () => videoModels.filter((m) => m.enabled !== false),
    [videoModels],
  );
  const enabledImageModels = useMemo(
    () => imageModels.filter((m) => m.enabled !== false),
    [imageModels],
  );

  // Derive effective creditsPerBdt strictly from backend responses
  const effectiveCreditsPerBdt = useMemo(() => {
    if (methodsInfo?.credits_per_bdt && methodsInfo.credits_per_bdt > 0) {
      return methodsInfo.credits_per_bdt;
    }
    if (catalogCreditsPerBdt && catalogCreditsPerBdt > 0) {
      return catalogCreditsPerBdt;
    }
    for (const entry of Object.values(estimateCache)) {
      if (entry.creditsPerBdt && entry.creditsPerBdt > 0) {
        return entry.creditsPerBdt;
      }
    }
    return null;
  }, [methodsInfo, catalogCreditsPerBdt, estimateCache]);

  const minTopup = methodsInfo?.min_topup_bdt ?? null;
  const maxTopup = methodsInfo?.max_topup_bdt ?? null;

  const tiers = useMemo(() => {
    if (minTopup !== null && maxTopup !== null) {
      return CANDIDATE_PACKS.filter((bdt) => bdt >= minTopup && bdt <= maxTopup);
    }
    return CANDIDATE_PACKS;
  }, [minTopup, maxTopup]);

  // Clamp amount helper
  const applyAmount = useCallback(
    (next: number) => {
      if (!Number.isFinite(next)) return;
      const floored = Math.round(next);
      const clamped =
        minTopup !== null && maxTopup !== null
          ? Math.min(maxTopup, Math.max(minTopup, floored))
          : Math.max(1, floored);
      setSelectedAmount(clamped);
      setAmountInput(String(clamped));
    },
    [minTopup, maxTopup],
  );

  const totalCreditsForSelected = useMemo(() => {
    if (!effectiveCreditsPerBdt || effectiveCreditsPerBdt <= 0) return null;
    return selectedAmount * effectiveCreditsPerBdt;
  }, [selectedAmount, effectiveCreditsPerBdt]);

  // Fetch real backend estimates for enabled video models (concurrency-limited to 4)
  useEffect(() => {
    if (!enabledVideoModels.length) return;
    const ctrl = new AbortController();

    const queue = enabledVideoModels
      .map((model) => {
        const params = resolveEstimateParamsForModel(
          model,
          targetSeconds,
          targetResolution,
          targetAudio,
        );
        const key = buildVideoEstimateKey(
          model.id,
          params.seconds,
          params.resolution,
          params.generateAudio,
        );
        return { model, params, key };
      })
      .filter(({ key }) => {
        const existing = cacheRef.current[key];
        return !existing || existing.status === 'error';
      });

    if (queue.length === 0) return () => ctrl.abort();

    // Mark queued entries as loading in one batch
    setEstimateCache((prev) => {
      const next = { ...prev };
      for (const item of queue) {
        next[item.key] = {
          status: 'loading',
          valid: false,
          costCredits: null,
          creditsPerBdt: null,
          estimatedBdt: null,
          testedSeconds: item.params.seconds,
          testedResolution: item.params.resolution,
          testedAudio: item.params.generateAudio,
        };
      }
      return next;
    });

    let cursor = 0;
    const runWorker = async () => {
      while (cursor < queue.length && !ctrl.signal.aborted) {
        const current = queue[cursor++];
        const { model, params, key } = current;
        const body: Record<string, unknown> = {
          model: model.id,
          seconds: params.seconds,
          resolution: params.resolution,
          aspect_ratio: params.aspectRatio,
        };
        if (params.supportsAudio) {
          body.generate_audio = params.generateAudio;
        }
        try {
          const res = await estimateVideoJob(body, null, ctrl.signal);
          if (ctrl.signal.aborted) return;
          setEstimateCache((prev) => ({
            ...prev,
            [key]: {
              status: 'ready',
              valid: Boolean(res.valid && res.enabled),
              costCredits:
                typeof res.cost_credits === 'number' && Number.isFinite(res.cost_credits)
                  ? res.cost_credits
                  : null,
              creditsPerBdt:
                typeof res.credits_per_bdt === 'number' && Number.isFinite(res.credits_per_bdt)
                  ? res.credits_per_bdt
                  : null,
              estimatedBdt:
                typeof res.estimated_bdt === 'number' && Number.isFinite(res.estimated_bdt)
                  ? res.estimated_bdt
                  : null,
              testedSeconds: params.seconds,
              testedResolution: params.resolution,
              testedAudio: params.generateAudio,
              note: res.note,
            },
          }));
        } catch (err) {
          if (ctrl.signal.aborted) return;
          setEstimateCache((prev) => ({
            ...prev,
            [key]: {
              status: 'error',
              valid: false,
              costCredits: null,
              creditsPerBdt: null,
              estimatedBdt: null,
              testedSeconds: params.seconds,
              testedResolution: params.resolution,
              testedAudio: params.generateAudio,
              error:
                err instanceof ApiError ? err.message : 'Estimate unavailable right now.',
            },
          }));
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(MAX_CONCURRENT_ESTIMATES, queue.length) },
      () => runWorker(),
    );
    void Promise.all(workers);

    return () => ctrl.abort();
  }, [enabledVideoModels, targetSeconds, targetResolution, targetAudio, estimateRetryTick]);

  // Helper to resolve current estimate row for any video model
  const videoRows = useMemo(() => {
    return enabledVideoModels.map((model) => {
      const params = resolveEstimateParamsForModel(
        model,
        targetSeconds,
        targetResolution,
        targetAudio,
      );
      const key = buildVideoEstimateKey(
        model.id,
        params.seconds,
        params.resolution,
        params.generateAudio,
      );
      const est = estimateCache[key];
      const rate = est?.creditsPerBdt ?? effectiveCreditsPerBdt;
      const costCredits = est?.status === 'ready' && est.valid ? est.costCredits : null;
      const unitBdt =
        est?.status === 'ready' && est.valid
          ? est.estimatedBdt ??
            (costCredits !== null && rate ? costCredits / rate : null)
          : null;
      const totalCr =
        totalCreditsForSelected ?? (rate ? selectedAmount * rate : null);
      const count =
        costCredits !== null && costCredits > 0 && totalCr !== null
          ? Math.floor(totalCr / costCredits)
          : null;
      const leftoverCredits =
        count !== null && costCredits !== null && totalCr !== null
          ? Math.max(0, totalCr - count * costCredits)
          : null;
      const logo = resolveModelLogo(model.id, model.name);
      return {
        kind: 'video' as const,
        id: model.id,
        name: model.name?.trim() || formatModelName(model.id),
        company: logo?.company || model.family || 'Video',
        status: est?.status || 'loading',
        valid: est?.valid ?? false,
        costCredits,
        unitBdt,
        count,
        leftoverCredits,
        rate,
        testedSeconds: params.seconds,
        testedResolution: params.resolution,
        testedAudio: params.generateAudio,
        supportsAudio: params.supportsAudio,
        aspectRatio: params.aspectRatio,
        note: est?.note,
        error: est?.error,
      };
    });
  }, [
    enabledVideoModels,
    estimateCache,
    targetSeconds,
    targetResolution,
    targetAudio,
    effectiveCreditsPerBdt,
    totalCreditsForSelected,
    selectedAmount,
  ]);

  const imageRows = useMemo(() => {
    return enabledImageModels.map((model) => {
      const minCr =
        typeof model.pricing?.min_credits === 'number' && model.pricing.min_credits > 0
          ? model.pricing.min_credits
          : null;
      const maxCr =
        typeof model.pricing?.max_credits === 'number' && model.pricing.max_credits > 0
          ? model.pricing.max_credits
          : minCr;
      const rate = effectiveCreditsPerBdt;
      const minBdt =
        typeof model.pricing?.min_bdt === 'number' && Number.isFinite(model.pricing.min_bdt)
          ? model.pricing.min_bdt
          : minCr !== null && rate
            ? minCr / rate
            : null;
      const maxBdt =
        typeof model.pricing?.max_bdt === 'number' && Number.isFinite(model.pricing.max_bdt)
          ? model.pricing.max_bdt
          : maxCr !== null && rate
            ? maxCr / rate
            : minBdt;
      const totalCr = totalCreditsForSelected;
      const maxCount =
        minCr !== null && minCr > 0 && totalCr !== null
          ? Math.floor(totalCr / minCr)
          : null;
      const minCount =
        maxCr !== null && maxCr > 0 && totalCr !== null
          ? Math.floor(totalCr / maxCr)
          : maxCount;
      const leftoverAtMin =
        maxCount !== null && minCr !== null && totalCr !== null
          ? Math.max(0, totalCr - maxCount * minCr)
          : null;
      const logo = resolveModelLogo(model.id, formatModelName(model.id));
      return {
        kind: 'image' as const,
        id: model.id,
        name: formatModelName(model.id),
        company: logo?.company || deriveImageFamily(model.id),
        minCr,
        maxCr,
        minBdt,
        maxBdt,
        minCount,
        maxCount,
        leftoverAtMin,
        specCount: model.pricing?.spec_count ?? 0,
      };
    });
  }, [enabledImageModels, effectiveCreditsPerBdt, totalCreditsForSelected]);

  // Select top representative models for the Higgsfield-style tree-branch card breakdown
  const highlightVideoModels = useMemo(() => {
    const priced = videoRows.filter((r) => r.status === 'ready' && r.costCredits && r.costCredits > 0);
    // Spread across distinct companies / price tiers so cards reflect real catalog variety
    const sorted = [...priced].sort((a, b) => (a.costCredits || 0) - (b.costCredits || 0));
    const picked: typeof sorted = [];
    const usedCompanies = new Set<string>();
    // Prefer flagship names first if available
    const preferredOrder = ['kling', 'veo', 'seedance', 'sora', 'wan', 'minimax', 'pixverse'];
    for (const kw of preferredOrder) {
      if (picked.length >= 3) break;
      const found = sorted.find(
        (r) =>
          r.id.toLowerCase().includes(kw) &&
          !picked.some((p) => p.id === r.id) &&
          !usedCompanies.has(r.company),
      );
      if (found) {
        picked.push(found);
        usedCompanies.add(found.company);
      }
    }
    for (const r of sorted) {
      if (picked.length >= 3) break;
      if (!picked.some((p) => p.id === r.id)) {
        picked.push(r);
      }
    }
    return picked;
  }, [videoRows]);

  const highlightImageModels = useMemo(() => {
    const priced = imageRows.filter((r) => r.minCr && r.minCr > 0);
    const sorted = [...priced].sort((a, b) => (a.minCr || 0) - (b.minCr || 0));
    const picked: typeof sorted = [];
    const usedCompanies = new Set<string>();
    const preferredOrder = ['nano-banana', 'gpt-image', 'flux', 'seedream', 'ideogram', 'midjourney'];
    for (const kw of preferredOrder) {
      if (picked.length >= 3) break;
      const found = sorted.find(
        (r) =>
          r.id.toLowerCase().includes(kw) &&
          !picked.some((p) => p.id === r.id) &&
          !usedCompanies.has(r.company),
      );
      if (found) {
        picked.push(found);
        usedCompanies.add(found.company);
      }
    }
    for (const r of sorted) {
      if (picked.length >= 3) break;
      if (!picked.some((p) => p.id === r.id)) {
        picked.push(r);
      }
    }
    return picked;
  }, [imageRows]);

  // Filtered + sorted rows for the breakdown table
  const filteredVideoRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? videoRows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            r.company.toLowerCase().includes(q),
        )
      : videoRows;
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'lowest') {
        return (a.costCredits ?? Number.POSITIVE_INFINITY) - (b.costCredits ?? Number.POSITIVE_INFINITY);
      }
      return (b.count ?? -1) - (a.count ?? -1);
    });
  }, [videoRows, searchQuery, sortBy]);

  const filteredImageRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? imageRows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            r.company.toLowerCase().includes(q),
        )
      : imageRows;
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'lowest') {
        return (a.minCr ?? Number.POSITIVE_INFINITY) - (b.minCr ?? Number.POSITIVE_INFINITY);
      }
      return (b.maxCount ?? -1) - (a.maxCount ?? -1);
    });
  }, [imageRows, searchQuery, sortBy]);

  const readyVideoCount = videoRows.filter((r) => r.status === 'ready' && r.costCredits).length;
  const errorVideoCount = videoRows.filter((r) => r.status === 'error').length;
  const loadingVideoCount = videoRows.filter((r) => r.status === 'loading').length;

  const bestVideo = useMemo(() => {
    const valid = videoRows.filter((r) => r.count !== null && r.count > 0);
    if (!valid.length) return null;
    return valid.reduce((best, cur) => ((cur.count || 0) > (best.count || 0) ? cur : best));
  }, [videoRows]);

  const bestImage = useMemo(() => {
    const valid = imageRows.filter((r) => r.maxCount !== null && r.maxCount > 0);
    if (!valid.length) return null;
    return valid.reduce((best, cur) => ((cur.maxCount || 0) > (best.maxCount || 0) ? cur : best));
  }, [imageRows]);

  const paymentLabels = useMemo(() => {
    if (!methodsInfo?.methods?.length) return [];
    return methodsInfo.methods.map((m) => m.label);
  }, [methodsInfo]);

  const sliderMin = minTopup ?? 100;
  const sliderMax = maxTopup ?? 2000;
  const sliderStep = sliderMax - sliderMin >= 1000 ? 50 : 10;

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-8 px-4 pb-12 pt-6 sm:px-6 md:pb-16 md:pt-8 lg:px-8">
      {/* Top live conversion banner (Higgsfield 04 structure — zero fake discounts or timers) */}
      <div className="relative overflow-hidden border border-[var(--accent-border)] bg-[linear-gradient(90deg,rgba(215,255,0,0.14)_0%,rgba(17,17,19,0.96)_48%,rgba(17,17,19,0.98)_100%)] px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] sm:text-[13px]">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
              Live Rates
            </span>
            <span className="text-[var(--ink)]">
              {effectiveCreditsPerBdt !== null ? (
                <>
                  <strong className="font-mono tabular-nums text-[var(--accent)]">
                    ৳1 = {effectiveCreditsPerBdt.toLocaleString('en-US')}
                  </strong>{' '}
                  credits · pay only for what you generate
                </>
              ) : methodsLoading ? (
                'Loading live credit conversion rate…'
              ) : (
                'Real-time backend estimates per model'
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-mono text-[var(--ink-secondary)]">
            {paymentLabels.map((label) => (
              <span
                key={label}
                className="border border-[var(--line-strong)] bg-white/[0.04] px-2 py-0.5 uppercase tracking-[0.04em]"
              >
                {label}
              </span>
            ))}
            {methodsInfo?.hosted_checkout_available && (
              <span className="border border-[var(--line-strong)] bg-white/[0.04] px-2 py-0.5 uppercase tracking-[0.04em]">
                Checkout
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Hero header */}
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <h1 className="text-[32px] font-black uppercase leading-[1.02] tracking-[-0.03em] text-[var(--ink)] sm:text-[42px]">
            Top-up Pricing
          </h1>
          <p className="max-w-[64ch] text-[14px] text-[var(--muted)] sm:text-[15px]">
            No subscription, no expiry, no hidden tiers. Every video and image count below is
            calculated live from your backend&apos;s exact per-model credit cost.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5 border border-[var(--line)] bg-[#111113] px-3 py-1.5">
            <Clapperboard className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
            <span className="tabular-nums">{enabledVideoModels.length}</span> video models
          </span>
          <span className="inline-flex items-center gap-1.5 border border-[var(--line)] bg-[#111113] px-3 py-1.5">
            <ImageIcon className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
            <span className="tabular-nums">{enabledImageModels.length}</span> image models
          </span>
        </div>
      </header>

      {methodsError && (
        <ErrorState
          message={methodsError}
          onRetry={() => setMethodsRetryTick((n) => n + 1)}
          retryLabel="Retry rates"
        />
      )}

      {catalogError && (
        <ErrorState
          message={catalogError}
          onRetry={onRetryCatalog}
          retryLabel="Retry catalog"
        />
      )}

      {/* Higgsfield-style Tier Cards (Real BDT top-up packs filtered by backend min/max) */}
      <section aria-label="Top-up tiers" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-bold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            Real top-up packs
          </h2>
          {minTopup !== null && maxTopup !== null && (
            <span className="font-mono text-[12px] tabular-nums text-[var(--muted)]">
              Range: {formatTaka(minTopup)} – {formatTaka(maxTopup)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {tiers.map((bdt) => {
            const meta = TIER_META[bdt] || {
              name: `৳${bdt}`,
              subtitle: 'Prepaid credit top-up.',
            };
            const isFeatured = Boolean(meta.featured);
            const isSelected = selectedAmount === bdt;
            const totalCredits =
              effectiveCreditsPerBdt !== null ? bdt * effectiveCreditsPerBdt : null;

            return (
              <article
                key={bdt}
                onClick={() => applyAmount(bdt)}
                className={`relative flex flex-col justify-between border p-5 transition-all duration-200 cursor-pointer ${
                  isFeatured
                    ? 'border-[var(--accent)] bg-[linear-gradient(165deg,rgba(215,255,0,0.16)_0%,#131510_42%,#0E0E10_100%)] shadow-[0_24px_60px_-30px_rgba(215,255,0,0.35)]'
                    : isSelected
                      ? 'border-[var(--accent-border)] bg-[#141417]'
                      : 'border-[var(--line)] bg-[#111113] hover:border-[var(--line-strong)] hover:bg-[#141417]'
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[20px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                        {meta.name}
                      </h3>
                      <p className="mt-1 text-[12.5px] leading-snug text-[var(--muted)]">
                        {meta.subtitle}
                      </p>
                    </div>
                    {isFeatured && (
                      <span className="shrink-0 bg-[var(--accent)] px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.08em] text-[var(--accent-ink)]">
                        Popular
                      </span>
                    )}
                  </div>

                  {/* Price & Credits */}
                  <div className="mt-5 flex items-baseline gap-2">
                    <span className="font-mono text-[38px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-[var(--ink)]">
                      ৳{bdt.toLocaleString('en-US')}
                    </span>
                    <span className="font-mono text-[11.5px] uppercase tracking-[0.06em] text-[var(--muted)]">
                      one-time
                    </span>
                  </div>

                  <p className="mt-2 font-mono text-[12.5px] tabular-nums text-[var(--accent)]">
                    {totalCredits !== null
                      ? `${totalCredits.toLocaleString('en-US')} credits`
                      : methodsLoading
                        ? 'Calculating credits…'
                        : 'Credits unavailable'}
                  </p>

                  {/* Primary Action CTA */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTopUp(bdt);
                    }}
                    className={`mt-5 flex h-11 w-full items-center justify-center gap-2 text-[13.5px] font-bold tracking-[-0.01em] transition-all cursor-pointer ${
                      isFeatured
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]'
                        : 'border border-[var(--line-strong)] bg-[var(--ink)] text-[#0A0A0B] hover:bg-white'
                    }`}
                  >
                    <span>Top up ৳{bdt.toLocaleString('en-US')}</span>
                    <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  </button>

                  {/* Higgsfield-style tree-branch generation breakdown */}
                  <div className="mt-5 border-t border-[var(--line)] pt-4">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
                      What this really generates
                    </p>

                    {totalCredits === null || (!catalogLoaded && highlightVideoModels.length === 0) ? (
                      <div className="mt-3 space-y-2">
                        <Skeleton className="h-4 w-4/5" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-5/6" />
                      </div>
                    ) : (
                      <ul className="mt-3 space-y-2.5 text-[12.5px]">
                        {highlightVideoModels.map((m) => {
                          const count =
                            m.costCredits && m.costCredits > 0
                              ? Math.floor(totalCredits / m.costCredits)
                              : null;
                          return (
                            <li key={m.id} className="flex items-center gap-2 text-[var(--ink-secondary)]">
                              <span
                                aria-hidden="true"
                                className="select-none font-mono text-[12px] text-[var(--text-muted)]"
                              >
                                └
                              </span>
                              <ModelLogo modelId={m.id} modelName={m.name} kind="video" size={16} />
                              <span className="min-w-0 flex-1 truncate">
                                <strong className="font-mono font-bold tabular-nums text-[var(--ink)]">
                                  {count !== null ? count.toLocaleString('en-US') : '—'}
                                </strong>{' '}
                                {m.testedSeconds}s {m.name}
                              </span>
                            </li>
                          );
                        })}

                        {loadingVideoCount > 0 && highlightVideoModels.length === 0 && (
                          <li className="space-y-2">
                            <Skeleton className="h-4 w-11/12" />
                            <Skeleton className="h-4 w-3/4" />
                          </li>
                        )}

                        {highlightImageModels.map((m) => {
                          const count =
                            m.minCr && m.minCr > 0 ? Math.floor(totalCredits / m.minCr) : null;
                          return (
                            <li key={m.id} className="flex items-center gap-2 text-[var(--ink-secondary)]">
                              <span
                                aria-hidden="true"
                                className="select-none font-mono text-[12px] text-[var(--text-muted)]"
                              >
                                └
                              </span>
                              <ModelLogo modelId={m.id} modelName={m.name} kind="image" size={16} />
                              <span className="min-w-0 flex-1 truncate">
                                <strong className="font-mono font-bold tabular-nums text-[var(--ink)]">
                                  {count !== null ? count.toLocaleString('en-US') : '—'}
                                </strong>{' '}
                                {m.name}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <p className="mt-2.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      Each line assumes spending all ৳{bdt.toLocaleString('en-US')} on that model
                      ({targetSeconds}s · {targetResolution}{targetAudio ? ' · audio' : ''}).
                    </p>
                  </div>
                </div>

                {/* Real Included Guarantees */}
                <ul className="mt-5 space-y-2 border-t border-[var(--line-subtle)] pt-4 text-[12px] text-[var(--ink-secondary)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.3} aria-hidden="true" />
                    <span>All enabled video &amp; image models</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.3} aria-hidden="true" />
                    <span>Credits never expire</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.3} aria-hidden="true" />
                    <span>Exact estimate before every job</span>
                  </li>
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* Interactive Custom Taka Calculator */}
      <section
        aria-label="Custom taka calculator"
        className="border border-[var(--line-strong)] bg-[#111113] p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--accent)]">
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Custom calculator</span>
            </div>
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
              See what any taka amount buys
            </h2>
            <p className="text-[13px] text-[var(--muted)]">
              Adjust your top-up and video settings to recalculate exact backend outputs across every model.
            </p>
          </div>

          {/* Spec controls for live /jobs/estimate */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Duration presets */}
            <div className="studio-segmented" role="group" aria-label="Video clip duration">
              {[4, 5, 10].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  data-active={targetSeconds === sec}
                  onClick={() => setTargetSeconds(sec)}
                  className="studio-seg-btn min-h-[34px] px-3 font-mono text-[12px] cursor-pointer"
                >
                  {sec}s
                </button>
              ))}
            </div>

            {/* Resolution presets */}
            <div className="studio-segmented" role="group" aria-label="Video resolution">
              {['480p', '720p', '1080p'].map((res) => (
                <button
                  key={res}
                  type="button"
                  data-active={targetResolution === res}
                  onClick={() => setTargetResolution(res)}
                  className="studio-seg-btn min-h-[34px] px-3 font-mono text-[12px] cursor-pointer"
                >
                  {res}
                </button>
              ))}
            </div>

            {/* Audio toggle */}
            <button
              type="button"
              onClick={() => setTargetAudio((v) => !v)}
              aria-pressed={targetAudio}
              className={`inline-flex h-[40px] items-center gap-1.5 border px-3 font-mono text-[12px] font-semibold transition-colors cursor-pointer ${
                targetAudio
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
              }`}
            >
              {targetAudio ? (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              )}
              <span>Audio {targetAudio ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>

        {/* Slider + numeric input + live output stats */}
        <div className="mt-6 grid grid-cols-1 gap-5 border-t border-[var(--line)] pt-5 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="pricing-amount-input"
                className="text-[12.5px] font-medium text-[var(--ink-secondary)]"
              >
                Top-up amount (BDT)
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[14px] text-[var(--muted)]">৳</span>
                <input
                  id="pricing-amount-input"
                  type="number"
                  min={sliderMin}
                  max={sliderMax}
                  value={amountInput}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setAmountInput(raw);
                    const n = Number(raw);
                    if (Number.isFinite(n) && n >= sliderMin && n <= sliderMax) {
                      setSelectedAmount(Math.round(n));
                    }
                  }}
                  onBlur={() => {
                    const n = Number(amountInput);
                    if (!Number.isFinite(n) || n < sliderMin) applyAmount(sliderMin);
                    else if (n > sliderMax) applyAmount(sliderMax);
                    else applyAmount(n);
                  }}
                  className="studio-input h-9 w-28 px-2.5 text-right font-mono text-[15px] font-bold tabular-nums"
                />
              </div>
            </div>

            <input
              type="range"
              aria-label="Top-up amount slider"
              min={sliderMin}
              max={sliderMax}
              step={sliderStep}
              value={Math.min(sliderMax, Math.max(sliderMin, selectedAmount))}
              onChange={(e) => applyAmount(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--surface-hover)] accent-[#D7FF00]"
            />

            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              <span>{formatTaka(sliderMin)}</span>
              <span>
                {totalCreditsForSelected !== null
                  ? `${totalCreditsForSelected.toLocaleString('en-US')} credits`
                  : '—'}
              </span>
              <span>{formatTaka(sliderMax)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="border border-[var(--line)] bg-[var(--surface-subtle)] p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Credits
              </p>
              <p className="mt-1 font-mono text-[20px] font-extrabold leading-none tabular-nums text-[var(--accent)]">
                {totalCreditsForSelected !== null
                  ? totalCreditsForSelected.toLocaleString('en-US')
                  : '—'}
              </p>
            </div>
            <div className="border border-[var(--line)] bg-[var(--surface-subtle)] p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Up to videos
              </p>
              <p className="mt-1 font-mono text-[20px] font-extrabold leading-none tabular-nums text-[var(--ink)]">
                {bestVideo?.count !== undefined && bestVideo?.count !== null
                  ? bestVideo.count.toLocaleString('en-US')
                  : loadingVideoCount > 0
                    ? '…'
                    : '—'}
              </p>
            </div>
            <div className="border border-[var(--line)] bg-[var(--surface-subtle)] p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Up to images
              </p>
              <p className="mt-1 font-mono text-[20px] font-extrabold leading-none tabular-nums text-[var(--ink)]">
                {bestImage?.maxCount !== undefined && bestImage?.maxCount !== null
                  ? bestImage.maxCount.toLocaleString('en-US')
                  : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Detailed Model-by-Model Pricing Breakdown */}
      <section aria-label="Model-by-model breakdown" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[18px] font-extrabold uppercase tracking-[-0.02em] text-[var(--ink)]">
              Model breakdown for ৳{selectedAmount.toLocaleString('en-US')}
            </h2>

            {loadingVideoCount > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
                Estimating {readyVideoCount}/{enabledVideoModels.length} video…
              </span>
            )}
            {errorVideoCount > 0 && (
              <button
                type="button"
                onClick={() => setEstimateRetryTick((n) => n + 1)}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--warn)] hover:underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                <span>Retry {errorVideoCount} failed</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="studio-segmented" role="tablist" aria-label="Model category">
              {(['all', 'video', 'image'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={categoryTab === tab}
                  data-active={categoryTab === tab}
                  onClick={() => setCategoryTab(tab)}
                  className="studio-seg-btn min-h-[34px] px-3 capitalize cursor-pointer"
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="relative flex-1 sm:w-52 sm:flex-none">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter models…"
                aria-label="Filter models"
                className="studio-input h-[40px] w-full pl-8 pr-8 text-[13px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>

            <select
              aria-label="Sort models"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'most' | 'lowest' | 'name')}
              className="studio-input h-[40px] px-2.5 text-[12.5px] font-medium cursor-pointer"
            >
              <option value="most">Most generations</option>
              <option value="lowest">Lowest cost</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
        </div>

        {/* Video Models Table */}
        {(categoryTab === 'all' || categoryTab === 'video') && (
          <div className="overflow-hidden border border-[var(--line)] bg-[#111113]">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[#0E0E10] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <Clapperboard className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]">
                  Video Models
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
                  ({filteredVideoRows.length})
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                Live /jobs/estimate
              </span>
            </div>

            {!catalogLoaded && filteredVideoRows.length === 0 ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : filteredVideoRows.length === 0 ? (
              <EmptyState
                borderless
                title="No matching video models"
                description="Try clearing your search filter."
              />
            ) : (
              <div className="divide-y divide-[var(--line-subtle)]">
                <div className="hidden grid-cols-[minmax(0,2fr)_1.1fr_1.1fr_1fr_auto] items-center gap-4 px-5 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)] md:grid">
                  <span>Model</span>
                  <span>Tested spec</span>
                  <span className="text-right">Cost / clip</span>
                  <span className="text-right">With ৳{selectedAmount.toLocaleString('en-US')}</span>
                  <span className="w-9" />
                </div>

                {filteredVideoRows.map((row) => {
                  const leftoverBdt =
                    row.leftoverCredits !== null
                      ? formatCreditsToBdt(row.leftoverCredits, row.rate ?? effectiveCreditsPerBdt, 'balance')
                      : null;

                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.025] sm:px-5 md:grid-cols-[minmax(0,2fr)_1.1fr_1.1fr_1fr_auto] md:gap-4"
                    >
                      {/* Model */}
                      <div className="flex min-w-0 items-center gap-3">
                        <ModelLogo modelId={row.id} modelName={row.name} kind="video" size={22} />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                            {row.name}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--muted)]">
                            {row.company}
                          </p>
                        </div>
                      </div>

                      {/* Spec */}
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11.5px] text-[var(--ink-secondary)]">
                        <span className="border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-0.5 tabular-nums">
                          {row.testedSeconds}s
                        </span>
                        <span className="border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-0.5 tabular-nums">
                          {row.testedResolution}
                        </span>
                        {row.testedAudio && (
                          <span className="border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent)]">
                            Audio
                          </span>
                        )}
                      </div>

                      {/* Unit cost */}
                      <div className="flex items-center justify-between md:block md:text-right">
                        <span className="text-[11.5px] text-[var(--text-muted)] md:hidden">Cost / clip</span>
                        {row.status === 'loading' ? (
                          <Skeleton className="ml-auto h-5 w-20" />
                        ) : row.status === 'error' ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-[var(--danger)]">
                            <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                            <span>Unavailable</span>
                          </span>
                        ) : row.valid && row.costCredits !== null ? (
                          <div>
                            <p className="font-mono text-[13.5px] font-bold tabular-nums text-[var(--ink)]">
                              {formatTaka(row.unitBdt)}
                            </p>
                            <p className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                              {row.costCredits.toLocaleString('en-US')} cr
                            </p>
                          </div>
                        ) : (
                          <span className="font-mono text-[11.5px] text-[var(--text-muted)]">
                            {row.note || '—'}
                          </span>
                        )}
                      </div>

                      {/* Count for selected taka */}
                      <div className="flex items-center justify-between md:block md:text-right">
                        <span className="text-[11.5px] text-[var(--text-muted)] md:hidden">
                          With ৳{selectedAmount.toLocaleString('en-US')}
                        </span>
                        {row.status === 'loading' ? (
                          <Skeleton className="ml-auto h-5 w-16" />
                        ) : row.count !== null ? (
                          <div>
                            <p className="font-mono text-[15px] font-extrabold tabular-nums text-[var(--accent)]">
                              {row.count.toLocaleString('en-US')} clips
                            </p>
                            {leftoverBdt && (
                              <p className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                                {leftoverBdt} left
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-[12px] text-[var(--text-muted)]">—</span>
                        )}
                      </div>

                      {/* Launch icon button */}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenVideo({
                              model: row.id,
                              aspectRatio: row.aspectRatio,
                              settings: {
                                seconds: row.testedSeconds,
                                resolution: row.testedResolution,
                                ...(row.supportsAudio ? { generate_audio: row.testedAudio } : {}),
                              },
                            })
                          }
                          aria-label={`Open ${row.name} in Video Studio`}
                          title={`Try ${row.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center border border-[var(--line)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Image Models Table */}
        {(categoryTab === 'all' || categoryTab === 'image') && (
          <div className="overflow-hidden border border-[var(--line)] bg-[#111113]">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[#0E0E10] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]">
                  Image Models
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
                  ({filteredImageRows.length})
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                Live catalog pricing
              </span>
            </div>

            {!catalogLoaded && filteredImageRows.length === 0 ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : filteredImageRows.length === 0 ? (
              <EmptyState
                borderless
                title="No matching image models"
                description="Try clearing your search filter."
              />
            ) : (
              <div className="divide-y divide-[var(--line-subtle)]">
                <div className="hidden grid-cols-[minmax(0,2fr)_1.1fr_1.1fr_1fr_auto] items-center gap-4 px-5 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)] md:grid">
                  <span>Model</span>
                  <span>Variants</span>
                  <span className="text-right">Cost / image</span>
                  <span className="text-right">With ৳{selectedAmount.toLocaleString('en-US')}</span>
                  <span className="w-9" />
                </div>

                {filteredImageRows.map((row) => {
                  const isFlat =
                    row.minCr !== null && row.maxCr !== null && row.minCr === row.maxCr;
                  const priceLabel =
                    row.minBdt === null
                      ? '—'
                      : isFlat || row.maxBdt === null || row.maxBdt === row.minBdt
                        ? formatTaka(row.minBdt)
                        : `${formatTaka(row.minBdt)}–${formatTaka(row.maxBdt)}`;
                  const countLabel =
                    row.maxCount === null
                      ? '—'
                      : row.minCount !== null && row.minCount !== row.maxCount
                        ? `${row.minCount.toLocaleString('en-US')}–${row.maxCount.toLocaleString('en-US')} imgs`
                        : `${row.maxCount.toLocaleString('en-US')} imgs`;
                  const leftoverBdt =
                    row.leftoverAtMin !== null
                      ? formatCreditsToBdt(row.leftoverAtMin, effectiveCreditsPerBdt, 'balance')
                      : null;

                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.025] sm:px-5 md:grid-cols-[minmax(0,2fr)_1.1fr_1.1fr_1fr_auto] md:gap-4"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ModelLogo modelId={row.id} modelName={row.name} kind="image" size={22} />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                            {row.name}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--muted)]">
                            {row.company}
                          </p>
                        </div>
                      </div>

                      <div className="font-mono text-[11.5px] text-[var(--ink-secondary)]">
                        {row.specCount > 0 ? `${row.specCount} pricing tier${row.specCount === 1 ? '' : 's'}` : 'Standard'}
                      </div>

                      <div className="flex items-center justify-between md:block md:text-right">
                        <span className="text-[11.5px] text-[var(--text-muted)] md:hidden">Cost / image</span>
                        <div>
                          <p className="font-mono text-[13.5px] font-bold tabular-nums text-[var(--ink)]">
                            {priceLabel}
                          </p>
                          {row.minCr !== null && (
                            <p className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                              {isFlat || !row.maxCr
                                ? `${row.minCr.toLocaleString('en-US')} cr`
                                : `${row.minCr.toLocaleString('en-US')}–${row.maxCr.toLocaleString('en-US')} cr`}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:block md:text-right">
                        <span className="text-[11.5px] text-[var(--text-muted)] md:hidden">
                          With ৳{selectedAmount.toLocaleString('en-US')}
                        </span>
                        <div>
                          <p className="font-mono text-[15px] font-extrabold tabular-nums text-[var(--accent)]">
                            {countLabel}
                          </p>
                          {leftoverBdt && isFlat && (
                            <p className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                              {leftoverBdt} left
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenImage({ model: row.id })}
                          aria-label={`Open ${row.name} in Image Studio`}
                          title={`Try ${row.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center border border-[var(--line)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Transparent Billing & Payment Footer Strip */}
      <section className="grid grid-cols-1 gap-3 border border-[var(--line)] bg-[#111113] p-5 sm:grid-cols-3 sm:p-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.9} aria-hidden="true" />
            <span>Exact pre-flight quotes</span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
            Video and image studios show the exact credit quote from the server before you press generate.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
            <Check className="h-4 w-4 text-[var(--accent)]" strokeWidth={2.2} aria-hidden="true" />
            <span>Local BDT payments</span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
            {paymentLabels.length > 0
              ? `Top up using ${paymentLabels.join(', ')}${methodsInfo?.hosted_checkout_available ? ', or hosted checkout' : ''}.`
              : 'Top up directly from your Wallet page using supported mobile banking methods.'}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
            <RefreshCw className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.9} aria-hidden="true" />
            <span>Failed jobs are refunded</span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
            Counts are floored so you never get less than shown. Unused balance stays in your wallet with no expiry.
          </p>
        </div>
      </section>
    </div>
  );
}
