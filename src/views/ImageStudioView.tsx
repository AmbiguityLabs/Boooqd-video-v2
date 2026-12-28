import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2, Minus, Plus, RotateCcw } from 'lucide-react';
import { AuthedMedia } from '../components/AuthedMedia';
import { MediaUpload } from '../components/MediaUpload';
import { ModelPicker, type PickerModelOption } from '../components/ModelPicker';
import {
  CornerBrackets,
  IconArrowRightSharp,
  IconShutterSpark,
  IconSlidersMatrix,
} from '../components/StudioIcons';
import { Button, ErrorState, Skeleton, StatusLabel } from '../components/ui/Primitives';
import {
  ApiError,
  cancelGeneration,
  createGeneration,
  estimateGeneration,
  fetchCatalogModelDetail,
  formatCreditNumber,
  generateIdempotencyKey,
} from '../lib/api';
import { aspectRatioToCss, formatRatioLabel } from '../lib/aspect';
import {
  buildDefaultImageValues,
  deriveImageFamily,
  extractImageSchemaControls,
  formatModelName,
  reconcileValuesForSchema,
} from '../lib/schema';
import { cacheJobPrompt } from '../lib/storage';
import { STUDIO_VISUALS } from '../lib/visuals';
import type {
  ActiveTrackedJob,
  CatalogImageModel,
  CatalogModelDetail,
  EstimateResult,
  ImageDraft,
  WalletData,
} from '../types/studio';

interface ImageStudioViewProps {
  models: CatalogImageModel[];
  modelsLoading: boolean;
  modelsError: string | null;
  onRetryModels: () => void;
  draft: ImageDraft;
  onDraftChange: (next: ImageDraft) => void;
  token: string | null;
  wallet: WalletData | null;
  creditsPerBdt: number | null;
  activeJobs: ActiveTrackedJob[];
  onTrackJob: (job: ActiveTrackedJob) => void;
  onUpdateJob: (id: string, patch: Partial<ActiveTrackedJob>) => void;
  onRequireAuth: (note?: string) => void;
  onRequireTopUp: () => void;
  onRefreshWallet: () => void;
}

const IMAGE_STARTERS = [
  {
    id: 'street',
    label: 'Street Editorial',
    image: STUDIO_VISUALS.limeStreet,
    prompt:
      'Editorial twilight street portrait in technical outerwear, wet asphalt reflections, 50mm lens, crisp shadows.',
  },
  {
    id: 'armor',
    label: 'Studio Product',
    image: STUDIO_VISUALS.armorPortrait,
    prompt:
      'Close-up matte obsidian and brushed titanium industrial portrait with crisp directional rim lighting.',
  },
  {
    id: 'forest',
    label: 'Mist Portrait',
    image: STUDIO_VISUALS.presetForest,
    prompt:
      'Quiet natural portrait in a misty mossy forest, soft overcast light, rich organic texture, 85mm shallow depth.',
  },
  {
    id: 'trails',
    label: 'Night Motion',
    image: STUDIO_VISUALS.nightTrails,
    prompt:
      'Urban crosswalk at night with streaking long-exposure traffic light trails and documentary grain.',
  },
];

function formatElapsed(createdAt: number, now: number): string {
  const sec = Math.max(0, Math.floor((now - createdAt) / 1000));
  return sec >= 60 ? `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s` : `${sec}s`;
}

export function ImageStudioView({
  models,
  modelsLoading,
  modelsError,
  onRetryModels,
  draft,
  onDraftChange,
  token,
  wallet,
  creditsPerBdt,
  activeJobs,
  onTrackJob,
  onUpdateJob,
  onRequireAuth,
  onRequireTopUp,
  onRefreshWallet,
}: ImageStudioViewProps) {
  const promptRef = useRef<HTMLInputElement>(null);
  const [detail, setDetail] = useState<CatalogModelDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const estSeqRef = useRef(0);

  const imageJobs = useMemo(() => activeJobs.filter((j) => j.kind === 'image'), [activeJobs]);
  const currentJob = imageJobs.find((j) => j.id === selectedJobId) || imageJobs[0] || null;
  const enabledModels = useMemo(() => models.filter((m) => m.enabled), [models]);

  const hasRunning = imageJobs.some(
    (j) => j.status === 'queued' || j.status === 'sending' || j.status === 'running',
  );
  useEffect(() => {
    if (!hasRunning) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunning]);

  useEffect(() => {
    if (!draft.model && enabledModels.length > 0) {
      onDraftChange({ ...draft, model: enabledModels[0].id });
    }
  }, [draft, enabledModels, onDraftChange]);

  useEffect(() => {
    if (!draft.model) return;
    const ctrl = new AbortController();
    setDetailLoading(true);
    setEstimate(null);
    setEstimateError(null);
    fetchCatalogModelDetail('image', draft.model, ctrl.signal)
      .then((res) => {
        setDetail(res);
        setDetailLoading(false);
        const hasValues = Object.keys(draft.values).length > 0;
        if (!hasValues) {
          onDraftChange({ ...draft, values: buildDefaultImageValues(res.input_schema) });
        } else {
          const { values, resetFields } = reconcileValuesForSchema(draft.values, res.input_schema);
          if (resetFields.length > 0) {
            onDraftChange({ ...draft, values });
            setResetNotice(`Adjusted for ${formatModelName(res.id)}: ${resetFields.join(', ')}`);
          }
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setDetailLoading(false);
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.model]);

  const controls = useMemo(
    () => extractImageSchemaControls(detail?.input_schema),
    [detail?.input_schema],
  );

  const selectedAspect =
    (controls.aspectKey ? (draft.values[controls.aspectKey] as string | undefined) : undefined) ||
    '1:1';

  const countMin = controls.countProp?.minimum ?? 1;
  const countMax = Math.min(4, controls.countProp?.maximum ?? 4);
  const currentCount = controls.countKey ? Number(draft.values[controls.countKey] ?? countMin) : 1;

  const pickerOptions = useMemo<PickerModelOption[]>(
    () =>
      models.map((m) => ({
        id: m.id,
        name: formatModelName(m.id),
        family: deriveImageFamily(m.id),
        enabled: m.enabled,
        capabilities: m.availability === 'available' ? ['text_to_image'] : [],
      })),
    [models],
  );

  const handleSelectModel = (modelId: string) => {
    setResetNotice(null);
    onDraftChange({ ...draft, model: modelId });
  };

  const setField = (key: string, value: unknown) => {
    onDraftChange({ ...draft, values: { ...draft.values, [key]: value } });
  };

  useEffect(() => {
    if (!draft.model || !draft.prompt.trim()) {
      setEstimate(null);
      setEstimateError(null);
      setEstimating(false);
      return;
    }

    const seq = ++estSeqRef.current;
    const ctrl = new AbortController();
    setEstimating(true);
    setEstimateError(null);

    const timer = window.setTimeout(() => {
      const payload: Record<string, unknown> = {
        category: 'image',
        model: draft.model,
        prompt: draft.prompt.trim(),
        ...draft.values,
      };
      if (controls.imagesKey && draft.uploads.length > 0) {
        payload[controls.imagesKey] =
          controls.imagesKey === 'image'
            ? draft.uploads[0].key
            : draft.uploads.map((u) => u.key);
      }

      estimateGeneration(payload, token, ctrl.signal)
        .then((res) => {
          if (estSeqRef.current !== seq) return;
          setEstimate(res);
          setEstimating(false);
        })
        .catch((err) => {
          if (ctrl.signal.aborted || estSeqRef.current !== seq) return;
          setEstimate(null);
          setEstimateError(err instanceof ApiError ? err.message : 'Unable to estimate cost.');
          setEstimating(false);
        });
    }, 400);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [controls.imagesKey, draft, token]);

  const effectiveCreditsPerBdt =
    estimate?.credits_per_bdt ?? wallet?.credits_per_bdt ?? creditsPerBdt;
  const estCredits = estimate?.cost_credits ?? null;
  const insufficientBalance =
    Boolean(token) && wallet !== null && estCredits !== null && wallet.balance < estCredits;
  const costLabel =
    estCredits !== null ? formatCreditNumber(estCredits, effectiveCreditsPerBdt, 'cost') : null;

  const handleGenerate = useCallback(async () => {
    setSubmitError(null);
    if (!draft.model) return;
    if (!draft.prompt.trim()) {
      promptRef.current?.focus();
      setSubmitError('Describe the image you want to create.');
      return;
    }
    if (!token) {
      onRequireAuth('Sign in to generate your image. Your prompt and settings are saved.');
      return;
    }
    if (insufficientBalance) {
      onRequireTopUp();
      return;
    }

    setSubmitting(true);
    const idempotencyKey = generateIdempotencyKey('img');
    const payload: Record<string, unknown> = {
      category: 'image',
      model: draft.model,
      prompt: draft.prompt.trim(),
      ...draft.values,
    };
    if (controls.imagesKey && draft.uploads.length > 0) {
      payload[controls.imagesKey] =
        controls.imagesKey === 'image' ? draft.uploads[0].key : draft.uploads.map((u) => u.key);
    }

    try {
      const created = await createGeneration(payload, token, idempotencyKey);
      const tracked: ActiveTrackedJob = {
        id: created.id,
        kind: 'image',
        model: created.model || draft.model,
        status: created.status || 'running',
        createdAt: Date.now(),
        cost: typeof created.cost === 'number' ? created.cost : estCredits,
        refundedCredits: null,
        aspectRatio: selectedAspect,
        prompt: draft.prompt.trim(),
      };
      cacheJobPrompt(created.id, {
        prompt: draft.prompt.trim(),
        model: tracked.model,
        aspectRatio: selectedAspect,
        settings: draft.values,
      });
      onTrackJob(tracked);
      setSelectedJobId(created.id);
      onRefreshWallet();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'no_balance') {
        onRequireTopUp();
      } else {
        setSubmitError(err instanceof ApiError ? err.message : 'Unable to start image generation.');
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    controls.imagesKey,
    draft,
    estCredits,
    insufficientBalance,
    onRefreshWallet,
    onRequireAuth,
    onRequireTopUp,
    onTrackJob,
    selectedAspect,
    token,
  ]);

  const maxUploadItems = controls.imagesKey
    ? controls.imagesKey === 'image'
      ? 1
      : controls.imagesProp?.maxItems ?? 4
    : 0;

  const activeStarter = IMAGE_STARTERS[previewIdx];

  return (
    <div className="flex-1 flex flex-col min-h-[calc(100dvh-48px)] bg-[var(--bg)]">
      {modelsError ? (
        <div className="max-w-xl mx-auto my-auto w-full p-6">
          <ErrorState message={modelsError} onRetry={onRetryModels} />
        </div>
      ) : (
        <>
          {/* TOP COMMAND & PARAMETER BAR */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerate();
            }}
            className="border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6 py-4 space-y-3"
          >
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="flex-1 flex items-center gap-2.5 h-12 px-3.5 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] studio-transition">
                <IconShutterSpark size={15} className="text-[var(--accent)] shrink-0" />
                <input
                  ref={promptRef}
                  type="text"
                  value={draft.prompt}
                  onChange={(e) => onDraftChange({ ...draft, prompt: e.target.value })}
                  placeholder="Describe the image — subject, lighting, lens, mood..."
                  aria-label="Image prompt"
                  className="flex-1 min-w-0 bg-transparent text-[14px] text-white placeholder:text-[var(--subtle)] focus:shadow-none"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="h-12 md:w-[190px] justify-between px-4 tabular-nums shrink-0"
                loading={submitting || estimating}
                disabled={modelsLoading || !draft.model}
              >
                <span className="font-display uppercase tracking-wide">
                  {insufficientBalance ? 'Add credits' : estimating ? 'Estimating' : 'Generate'}
                </span>
                <span className="pl-3 border-l border-black/20 inline-flex items-center gap-1.5 text-[12px]">
                  {costLabel && !insufficientBalance && !estimating ? <span>{costLabel}</span> : null}
                  <IconArrowRightSharp size={14} />
                </span>
              </Button>
            </div>

            {/* Slim inline model + dynamic schema controls bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {maxUploadItems > 0 ? (
                  <MediaUpload
                    compact
                    uploads={draft.uploads}
                    maxItems={maxUploadItems}
                    acceptKinds={['image']}
                    token={token}
                    onRequireAuth={() => onRequireAuth('Sign in to attach reference images.')}
                    onChange={(uploads) => onDraftChange({ ...draft, uploads })}
                  />
                ) : null}

                <div className="w-[190px] sm:w-[220px]">
                  <ModelPicker
                    label="Image model"
                    models={pickerOptions}
                    selectedId={draft.model}
                    onSelect={handleSelectModel}
                    totalCatalogCount={models.length}
                    loading={modelsLoading}
                    placement="down"
                    customTrigger={({ selected, loading, toggle }) => (
                      <button
                        type="button"
                        onClick={toggle}
                        disabled={loading}
                        className="w-full flex items-center justify-between gap-2 h-9 px-3 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[12px] font-semibold text-white whitespace-nowrap studio-transition cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <IconSlidersMatrix size={13} className="text-[var(--accent)] shrink-0" />
                          <span className="truncate">
                            {loading ? 'Loading...' : selected ? selected.name : 'Select model'}
                          </span>
                        </span>
                      </button>
                    )}
                  />
                </div>

                {detailLoading ? (
                  <Skeleton className="h-9 w-24" />
                ) : (
                  <>
                    {controls.aspectKey && Array.isArray(controls.aspectProp?.enum) ? (
                      <select
                        aria-label="Aspect ratio"
                        value={String(draft.values[controls.aspectKey] ?? controls.aspectProp.enum[0])}
                        onChange={(e) => setField(controls.aspectKey!, e.target.value)}
                        className="h-9 px-2.5 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[12px] font-medium text-white tabular-nums cursor-pointer"
                      >
                        {controls.aspectProp.enum.map((opt) => (
                          <option key={String(opt)} value={String(opt)} className="bg-[#121419]">
                            {formatRatioLabel(opt)}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    {controls.qualityKey && Array.isArray(controls.qualityProp?.enum) ? (
                      <select
                        aria-label="Quality"
                        value={String(draft.values[controls.qualityKey] ?? controls.qualityProp.enum[0])}
                        onChange={(e) => setField(controls.qualityKey!, e.target.value)}
                        className="h-9 px-2.5 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[12px] font-medium text-white cursor-pointer"
                      >
                        {controls.qualityProp.enum.map((opt) => (
                          <option key={String(opt)} value={String(opt)} className="bg-[#121419]">
                            {String(opt)}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    {controls.resolutionKey && Array.isArray(controls.resolutionProp?.enum) ? (
                      <select
                        aria-label="Resolution"
                        value={String(draft.values[controls.resolutionKey] ?? controls.resolutionProp.enum[0])}
                        onChange={(e) => setField(controls.resolutionKey!, e.target.value)}
                        className="h-9 px-2.5 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[12px] font-medium text-white tabular-nums cursor-pointer"
                      >
                        {controls.resolutionProp.enum.map((opt) => (
                          <option key={String(opt)} value={String(opt)} className="bg-[#121419]">
                            {String(opt)}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    {controls.countKey ? (
                      <div className="inline-flex items-center h-9 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] px-1 gap-1 tabular-nums">
                        <button
                          type="button"
                          aria-label="Decrease count"
                          disabled={currentCount <= countMin}
                          onClick={() => setField(controls.countKey!, Math.max(countMin, currentCount - 1))}
                          className="w-6 h-7 inline-flex items-center justify-center rounded-[2px] text-[var(--muted)] hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                        </button>
                        <span className="text-[12px] font-semibold text-white min-w-[26px] text-center">
                          {currentCount}/{countMax}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase count"
                          disabled={currentCount >= countMax}
                          onClick={() => setField(controls.countKey!, Math.min(countMax, currentCount + 1))}
                          className="w-6 h-7 inline-flex items-center justify-center rounded-[2px] text-[var(--muted)] hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              </div>

              <span className="text-[11px] text-[var(--muted)] tabular-nums">
                {formatRatioLabel(selectedAspect)} · {draft.model ? formatModelName(draft.model) : 'Image'}
              </span>
            </div>

            {resetNotice ? <p className="text-[11px] text-[var(--accent)]">{resetNotice}</p> : null}
            {estimateError || submitError ? (
              <p className="text-[12px] text-[var(--danger)] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{submitError || estimateError}</span>
              </p>
            ) : null}
          </form>

          {/* FULL-WIDTH DARKROOM STAGE + CONTACT SHEET */}
          <div className="flex-1 flex flex-col arch-grid-bg">
            <div className="flex-1 flex items-center justify-center p-5 md:p-8 min-h-[380px]">
              {currentJob ? (
                <div
                  className="relative w-full max-w-[700px] max-h-[60dvh] rounded-[4px] bg-[#07080A] border border-[var(--border-strong)] overflow-hidden flex items-center justify-center studio-shadow"
                  style={{ aspectRatio: aspectRatioToCss(currentJob.aspectRatio || selectedAspect, '1 / 1') }}
                >
                  <CornerBrackets />
                  {modelsLoading ? (
                    <Skeleton className="w-full h-full rounded-none" />
                  ) : currentJob.status === 'done' && token ? (
                    <AuthedMedia
                      kind="asset"
                      id={currentJob.id}
                      token={token}
                      alt={currentJob.prompt || 'Generated image'}
                    />
                  ) : currentJob.status === 'queued' ||
                    currentJob.status === 'sending' ||
                    currentJob.status === 'running' ? (
                    <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                      <Loader2 className="w-8 h-8 text-[var(--accent)] animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      <StatusLabel status={currentJob.status} elapsed={formatElapsed(currentJob.createdAt, nowTick)} />
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          if (!token) return;
                          await cancelGeneration(currentJob.id, token).catch(() => {});
                          onUpdateJob(currentJob.id, { status: 'failed', errorMessage: 'Cancelled.' });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-3 p-6 text-center max-w-sm">
                      <StatusLabel status="failed" />
                      <p className="text-[14px] text-white">
                        {currentJob.errorMessage || 'Generation could not be completed.'}
                      </p>
                      {typeof currentJob.refundedCredits === 'number' && currentJob.refundedCredits > 0 ? (
                        <p className="text-[12px] text-[var(--success)] tabular-nums">
                          Refunded {formatCreditNumber(currentJob.refundedCredits, effectiveCreditsPerBdt, 'balance')} credits
                        </p>
                      ) : null}
                      <Button variant="secondary" onClick={handleGenerate}>
                        <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                        Try again
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                /* Asymmetric Darkroom Preview Split */
                <div className="max-w-[1160px] w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 relative rounded-[4px] border border-[var(--border-strong)] bg-[#07080A] overflow-hidden min-h-[280px] md:min-h-[380px] studio-shadow">
                    <CornerBrackets />
                    <img
                      src={activeStarter.image}
                      alt={activeStarter.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
                      aria-hidden="true"
                    />
                    <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--accent)]">
                          Active frame preview
                        </p>
                        <h1 className="text-[28px] md:text-[36px] font-extrabold font-display uppercase leading-[1.02] text-white mt-1">
                          {draft.model ? formatModelName(draft.model) : 'Image Studio'}
                        </h1>
                      </div>
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => {
                          onDraftChange({ ...draft, prompt: activeStarter.prompt });
                          promptRef.current?.focus();
                        }}
                      >
                        Load prompt
                      </Button>
                    </div>
                  </div>

                  {/* Right Contact Sheet Index */}
                  <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                    {IMAGE_STARTERS.map((item, idx) => {
                      const active = idx === previewIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setPreviewIdx(idx);
                            onDraftChange({ ...draft, prompt: item.prompt });
                            promptRef.current?.focus();
                          }}
                          className={`group relative rounded-[4px] overflow-hidden border text-left studio-transition cursor-pointer min-h-[130px] ${
                            active
                              ? 'border-[var(--accent)]'
                              : 'border-[var(--border)] hover:border-white/40'
                          }`}
                        >
                          <img
                            src={item.image}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div
                            className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/20 to-transparent"
                            aria-hidden="true"
                          />
                          <span className="absolute top-2 right-2 text-[10px] font-bold tabular-nums text-white/75">
                            0{idx + 1}
                          </span>
                          <p
                            className={`absolute bottom-2.5 left-2.5 right-2.5 text-[12px] font-bold font-display uppercase truncate ${
                              active ? 'text-[var(--accent)]' : 'text-white'
                            }`}
                          >
                            {item.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {imageJobs.length > 1 ? (
              <div className="border-t border-[var(--border)] bg-[var(--rail)] px-4 md:px-6 py-3 flex gap-2.5 overflow-x-auto">
                {imageJobs.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setSelectedJobId(job.id)}
                    className={`w-24 h-24 shrink-0 rounded-[4px] overflow-hidden border bg-[var(--surface)] cursor-pointer studio-transition ${
                      job.id === currentJob?.id
                        ? 'border-[var(--accent)]'
                        : 'border-[var(--border)] hover:border-white/35'
                    }`}
                  >
                    {job.status === 'done' && token ? (
                      <AuthedMedia kind="asset" id={job.id} token={token} alt={job.prompt || 'Image'} />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-2">
                        <StatusLabel status={job.status} />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
