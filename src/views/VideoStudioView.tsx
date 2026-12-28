import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Loader2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuthedMedia } from '../components/AuthedMedia';
import { MediaUpload } from '../components/MediaUpload';
import { ModelPicker, type PickerModelOption } from '../components/ModelPicker';
import {
  CornerBrackets,
  IconArchiveVault,
  IconArrowRightSharp,
  IconFilmStrip,
  IconShutterSpark,
  IconSlidersMatrix,
} from '../components/StudioIcons';
import { Button, ErrorState, Skeleton, StatusLabel } from '../components/ui/Primitives';
import {
  ApiError,
  cancelVideoJob,
  createVideoJob,
  estimateVideoJob,
  formatCreditNumber,
  formatCreditsToBdt,
  generateIdempotencyKey,
} from '../lib/api';
import { aspectRatioToCss } from '../lib/aspect';
import { getVideoModelSpec } from '../lib/schema';
import { cacheJobPrompt } from '../lib/storage';
import { VIDEO_STYLE_PRESETS, type VideoStylePreset } from '../lib/visuals';
import type {
  ActiveTrackedJob,
  EstimateResult,
  VideoDraft,
  VideoModelSummary,
  WalletData,
} from '../types/studio';

interface VideoStudioViewProps {
  models: VideoModelSummary[];
  modelsLoading: boolean;
  modelsError: string | null;
  onRetryModels: () => void;
  draft: VideoDraft;
  onDraftChange: (next: VideoDraft) => void;
  token: string | null;
  wallet: WalletData | null;
  creditsPerBdt: number | null;
  activeJobs: ActiveTrackedJob[];
  onTrackJob: (job: ActiveTrackedJob) => void;
  onUpdateJob: (id: string, patch: Partial<ActiveTrackedJob>) => void;
  onRequireAuth: (note?: string) => void;
  onRequireTopUp: () => void;
  onRefreshWallet: () => void;
  onOpenHistory?: () => void;
}

function formatElapsed(createdAt: number, now: number): string {
  const sec = Math.max(0, Math.floor((now - createdAt) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

export function VideoStudioView({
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
  onOpenHistory,
}: VideoStudioViewProps) {
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [composerMode, setComposerMode] = useState<'create' | 'upgrade'>('create');
  const [activePreset, setActivePreset] = useState<VideoStylePreset>(VIDEO_STYLE_PRESETS[0]);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const estSeqRef = useRef(0);

  const videoJobs = useMemo(
    () => activeJobs.filter((j) => j.kind === 'video'),
    [activeJobs],
  );
  const currentJob =
    videoJobs.find((j) => j.id === selectedJobId) || videoJobs[0] || null;

  const enabledModels = useMemo(() => models.filter((m) => m.enabled), [models]);
  const selectedModel =
    enabledModels.find((m) => m.id === draft.model) || enabledModels[0] || null;
  const spec = useMemo(
    () =>
      getVideoModelSpec(
        selectedModel?.id || draft.model,
        selectedModel?.input_modes,
        selectedModel?.capabilities,
      ),
    [draft.model, selectedModel],
  );

  const hasRunning = videoJobs.some(
    (j) => j.status === 'queued' || j.status === 'sending' || j.status === 'running',
  );
  useEffect(() => {
    if (!hasRunning) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunning]);

  const pickerOptions = useMemo<PickerModelOption[]>(
    () =>
      models.map((m) => ({
        id: m.id,
        name: m.name,
        family: m.family.charAt(0).toUpperCase() + m.family.slice(1),
        enabled: m.enabled,
        capabilities: m.input_modes || [],
      })),
    [models],
  );

  const handleSelectModel = useCallback(
    (nextId: string) => {
      const target = enabledModels.find((m) => m.id === nextId);
      if (!target) return;
      const nextSpec = getVideoModelSpec(target.id, target.input_modes, target.capabilities);
      const resets: string[] = [];

      let nextRes = draft.resolution;
      if (!nextSpec.resolutions.includes(nextRes)) {
        nextRes = nextSpec.defaultResolution;
        resets.push('Resolution');
      }
      let nextRatio = draft.aspect_ratio;
      if (!nextSpec.aspectRatios.includes(nextRatio)) {
        nextRatio = nextSpec.defaultAspectRatio;
        resets.push('Aspect ratio');
      }
      let nextSec = draft.seconds;
      if (nextSec < nextSpec.minSeconds || nextSec > nextSpec.maxSeconds) {
        nextSec = Math.min(Math.max(nextSec, nextSpec.minSeconds), nextSpec.maxSeconds);
        resets.push('Duration');
      }
      let nextAudio = draft.generate_audio;
      if (!nextSpec.supportsAudio && nextAudio) {
        nextAudio = false;
        resets.push('Audio');
      }
      let nextUploads = draft.uploads;
      if (nextUploads.length > nextSpec.maxImages) {
        nextUploads = nextUploads.slice(0, nextSpec.maxImages);
        resets.push('References');
      }
      let nextDraft = draft.draft;
      if (!nextSpec.supportsDraft && nextDraft) {
        nextDraft = false;
        resets.push('Mode');
      }

      onDraftChange({
        ...draft,
        model: target.id,
        resolution: nextRes,
        aspect_ratio: nextRatio,
        seconds: nextSec,
        generate_audio: nextAudio,
        uploads: nextUploads,
        draft: nextDraft,
      });
      setResetNotice(resets.length > 0 ? `Adjusted for ${target.name}: ${resets.join(', ')}` : null);
    },
    [draft, enabledModels, onDraftChange],
  );

  useEffect(() => {
    if (enabledModels.length > 0 && !enabledModels.some((m) => m.id === draft.model)) {
      onDraftChange({ ...draft, model: enabledModels[0].id });
    }
  }, [draft, enabledModels, onDraftChange]);

  const applyPreset = (preset: VideoStylePreset) => {
    setActivePreset(preset);
    const nextRes = spec.resolutions.includes(preset.resolution)
      ? preset.resolution
      : spec.defaultResolution;
    const nextRatio = spec.aspectRatios.includes(preset.aspectRatio)
      ? preset.aspectRatio
      : spec.defaultAspectRatio;
    const nextSec = Math.min(Math.max(preset.seconds, spec.minSeconds), spec.maxSeconds);

    onDraftChange({
      ...draft,
      prompt: preset.prompt,
      resolution: nextRes,
      aspect_ratio: nextRatio,
      seconds: nextSec,
      draft: nextRes === '480p' ? draft.draft : false,
    });
    setComposerMode('create');
    promptRef.current?.focus();
  };

  useEffect(() => {
    if (!selectedModel) return;
    if (!draft.prompt.trim() && !draft.draft_task_id.trim()) {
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
      const payload: Record<string, unknown> = draft.draft_task_id.trim()
        ? {
            model: selectedModel.id,
            draft_task_id: draft.draft_task_id.trim(),
            resolution: '1080p',
          }
        : {
            model: selectedModel.id,
            prompt: draft.prompt.trim(),
            seconds: draft.seconds,
            resolution: draft.resolution,
            aspect_ratio: draft.aspect_ratio,
            ...(draft.uploads.length > 0 ? { images: draft.uploads.map((u) => u.key) } : {}),
            ...(spec.supportsAudio && (draft.resolution === '1080p' || draft.draft)
              ? { generate_audio: draft.generate_audio }
              : {}),
            ...(draft.draft ? { draft: true } : {}),
          };

      estimateVideoJob(payload, token, ctrl.signal)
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
  }, [draft, selectedModel, spec.supportsAudio, token]);

  const effectiveCreditsPerBdt = estimate?.credits_per_bdt ?? wallet?.credits_per_bdt ?? creditsPerBdt;
  const estCredits = estimate?.cost_credits ?? null;
  const insufficientBalance =
    Boolean(token) && wallet !== null && estCredits !== null && wallet.balance < estCredits;
  const costLabel =
    estCredits !== null ? formatCreditNumber(estCredits, effectiveCreditsPerBdt, 'cost') : null;
  const costBdtLabel = formatCreditsToBdt(estCredits, effectiveCreditsPerBdt, 'cost');

  const durationPresets = useMemo(() => {
    const candidates = [4, 5, 8, 10, 15].filter(
      (n) => n >= spec.minSeconds && n <= spec.maxSeconds,
    );
    if (!candidates.includes(draft.seconds)) {
      return [...candidates, draft.seconds].sort((a, b) => a - b);
    }
    return candidates;
  }, [draft.seconds, spec.maxSeconds, spec.minSeconds]);

  const handleGenerate = useCallback(async () => {
    setSubmitError(null);
    if (!selectedModel) return;
    if (!draft.prompt.trim() && !draft.draft_task_id.trim()) {
      promptRef.current?.focus();
      setSubmitError('Describe the scene before generating.');
      return;
    }
    if (!token) {
      onRequireAuth('Sign in to generate your video. Your prompt and settings are saved.');
      return;
    }
    if (insufficientBalance) {
      onRequireTopUp();
      return;
    }
    if (estCredits === null && !estimating) {
      setSubmitError('Live pricing is temporarily unavailable for this model.');
      return;
    }

    setSubmitting(true);
    const idempotencyKey = generateIdempotencyKey('vid');
    const payload: Record<string, unknown> = draft.draft_task_id.trim()
      ? {
          model: selectedModel.id,
          draft_task_id: draft.draft_task_id.trim(),
          resolution: '1080p',
        }
      : {
          model: selectedModel.id,
          prompt: draft.prompt.trim(),
          seconds: draft.seconds,
          resolution: draft.resolution,
          aspect_ratio: draft.aspect_ratio,
          ...(draft.uploads.length > 0 ? { images: draft.uploads.map((u) => u.key) } : {}),
          ...(spec.supportsAudio && (draft.resolution === '1080p' || draft.draft)
            ? { generate_audio: draft.generate_audio }
            : {}),
          ...(draft.draft ? { draft: true } : {}),
        };

    try {
      const created = await createVideoJob(payload, token, idempotencyKey);
      const tracked: ActiveTrackedJob = {
        id: created.id,
        kind: 'video',
        model: created.model || selectedModel.id,
        status: 'queued',
        createdAt: Date.now(),
        cost: typeof created.cost === 'number' ? created.cost : estCredits,
        refundedCredits: null,
        aspectRatio: draft.aspect_ratio,
        prompt: draft.prompt.trim(),
      };
      cacheJobPrompt(created.id, {
        prompt: draft.prompt.trim(),
        model: tracked.model,
        aspectRatio: draft.aspect_ratio,
        settings: {
          seconds: draft.seconds,
          resolution: draft.resolution,
          generate_audio: draft.generate_audio,
          draft: draft.draft,
        },
      });
      onTrackJob(tracked);
      setSelectedJobId(created.id);
      setMobileSheetOpen(false);
      onRefreshWallet();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'no_balance') {
        onRequireTopUp();
      } else {
        setSubmitError(err instanceof ApiError ? err.message : 'Unable to start generation.');
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    draft,
    estCredits,
    estimating,
    insufficientBalance,
    onRefreshWallet,
    onRequireAuth,
    onRequireTopUp,
    onTrackJob,
    selectedModel,
    spec.supportsAudio,
    token,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleGenerate();
        return;
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        promptRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleGenerate]);

  const handleCancel = async (jobId: string) => {
    if (!token) return;
    setCancellingId(jobId);
    try {
      await cancelVideoJob(jobId, token);
      onUpdateJob(jobId, { status: 'failed', errorMessage: 'Cancelled.' });
      onRefreshWallet();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Could not cancel this job.');
    } finally {
      setCancellingId(null);
    }
  };

  /* Right-hand Inspector Dock */
  const inspectorContent = (
    <div className="flex flex-col h-full bg-[var(--surface)]">
      {/* Mode underline strip */}
      <div className="flex items-center justify-between px-4 border-b border-[var(--border)] shrink-0">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => {
              setComposerMode('create');
              onDraftChange({ ...draft, draft_task_id: '' });
            }}
            className={`py-3 text-[12px] font-bold uppercase tracking-wide border-b-2 studio-transition cursor-pointer whitespace-nowrap ${
              composerMode === 'create'
                ? 'text-white border-[var(--accent)]'
                : 'text-[var(--muted)] border-transparent hover:text-white'
            }`}
          >
            Direct
          </button>
          {spec.supportsDraft ? (
            <button
              type="button"
              onClick={() => setComposerMode('upgrade')}
              className={`py-3 text-[12px] font-bold uppercase tracking-wide border-b-2 studio-transition cursor-pointer whitespace-nowrap ${
                composerMode === 'upgrade'
                  ? 'text-white border-[var(--accent)]'
                  : 'text-[var(--muted)] border-transparent hover:text-white'
              }`}
            >
              Upgrade Draft
            </button>
          ) : null}
        </div>
        {onOpenHistory ? (
          <button
            type="button"
            onClick={onOpenHistory}
            aria-label="Open archive"
            className="text-[var(--muted)] hover:text-[var(--accent)] studio-transition cursor-pointer"
          >
            <IconArchiveVault size={16} />
          </button>
        ) : null}
      </div>

      {/* Scrollable Inspector Sections with sharp horizontal dividers */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
        {/* 01 Model Selector */}
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            <span>01 / Model</span>
            <span className="text-[var(--accent)] tabular-nums">{enabledModels.length} live</span>
          </div>
          {modelsError ? (
            <ErrorState message={modelsError} onRetry={onRetryModels} />
          ) : (
            <ModelPicker
              label="Video model"
              models={pickerOptions}
              selectedId={selectedModel?.id || ''}
              onSelect={handleSelectModel}
              totalCatalogCount={models.length}
              loading={modelsLoading}
            />
          )}
          {resetNotice ? <p className="text-[11px] text-[var(--accent)]">{resetNotice}</p> : null}
        </div>

        {/* 02 Parameter Matrix Bar (inline 4-column strip) */}
        <div className="p-4 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            02 / Parameters
          </div>
          <div className="grid grid-cols-2 border border-[var(--border)] rounded-[4px] divide-x divide-y divide-[var(--border)] bg-[var(--rail)]">
            <label className="relative px-3 py-2 cursor-pointer hover:bg-white/[0.03] studio-transition">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--subtle)]">Duration</span>
              <div className="flex items-center justify-between mt-0.5">
                <span className="text-[13px] font-bold text-white tabular-nums">{draft.seconds}s</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <select
                aria-label="Duration"
                value={draft.seconds}
                onChange={(e) => onDraftChange({ ...draft, seconds: Number(e.target.value) })}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {durationPresets.map((sec) => (
                  <option key={sec} value={sec} className="bg-[#121419] text-white">
                    {sec}s
                  </option>
                ))}
              </select>
            </label>

            <label className="relative px-3 py-2 cursor-pointer hover:bg-white/[0.03] studio-transition">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--subtle)]">Ratio</span>
              <div className="flex items-center justify-between mt-0.5">
                <span className="text-[13px] font-bold text-white tabular-nums">{draft.aspect_ratio}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <select
                aria-label="Aspect Ratio"
                value={draft.aspect_ratio}
                onChange={(e) => onDraftChange({ ...draft, aspect_ratio: e.target.value })}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {spec.aspectRatios.map((ratio) => (
                  <option key={ratio} value={ratio} className="bg-[#121419] text-white">
                    {ratio}
                  </option>
                ))}
              </select>
            </label>

            <label className="relative px-3 py-2 cursor-pointer hover:bg-white/[0.03] studio-transition">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--subtle)]">Quality</span>
              <div className="flex items-center justify-between mt-0.5">
                <span className="text-[13px] font-bold text-white tabular-nums">{draft.resolution}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <select
                aria-label="Quality"
                value={draft.resolution}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    resolution: e.target.value,
                    draft: e.target.value === '480p' ? draft.draft : false,
                  })
                }
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {spec.resolutions.map((res) => (
                  <option key={res} value={res} className="bg-[#121419] text-white">
                    {res}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={!spec.supportsDraft}
              onClick={() =>
                onDraftChange({
                  ...draft,
                  draft: !draft.draft,
                  resolution: !draft.draft ? '480p' : draft.resolution,
                })
              }
              className="px-3 py-2 text-left hover:bg-white/[0.03] studio-transition cursor-pointer disabled:opacity-45"
            >
              <span className="block text-[10px] uppercase tracking-wider text-[var(--subtle)]">Lane</span>
              <span className={`block text-[13px] font-bold mt-0.5 ${draft.draft ? 'text-[var(--accent)]' : 'text-white'}`}>
                {draft.draft ? 'Draft' : 'Standard'}
              </span>
            </button>
          </div>
        </div>

        {composerMode === 'create' ? (
          <>
            {/* 03 Prompt */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <label htmlFor="video-prompt">03 / Direction</label>
                <span className="tabular-nums text-[var(--subtle)]">{draft.prompt.length}/5000</span>
              </div>
              <textarea
                ref={promptRef}
                id="video-prompt"
                rows={5}
                maxLength={5000}
                value={draft.prompt}
                onChange={(e) => onDraftChange({ ...draft, prompt: e.target.value })}
                placeholder="Camera move, subject action, lighting, lens mood..."
                className="w-full p-3 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[13px] text-white placeholder:text-[var(--subtle)] resize-none leading-relaxed"
              />
              <div className="flex items-center gap-2">
                {spec.supportsAudio && (draft.resolution === '1080p' || draft.draft) ? (
                  <button
                    type="button"
                    onClick={() => onDraftChange({ ...draft, generate_audio: !draft.generate_audio })}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] text-[11px] font-semibold border studio-transition cursor-pointer ${
                      draft.generate_audio
                        ? 'bg-[var(--accent)]/12 text-[var(--accent)] border-[var(--accent)]/45'
                        : 'bg-transparent text-[var(--muted)] border-[var(--border)] hover:text-white'
                    }`}
                  >
                    {draft.generate_audio ? (
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>{draft.generate_audio ? 'Audio enabled' : 'Audio muted'}</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* 04 Reference Media */}
            <div className="p-4 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                04 / Reference Frame
              </div>
              <MediaUpload
                uploads={draft.uploads}
                maxItems={spec.maxImages}
                acceptKinds={['image']}
                token={token}
                onRequireAuth={() => onRequireAuth('Sign in to upload reference images.')}
                onChange={(uploads) => onDraftChange({ ...draft, uploads })}
                label={spec.maxImages === 2 ? 'Start & end frames' : 'Upload frame'}
              />
            </div>
          </>
        ) : (
          <div className="p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              03 / Upgrade Task
            </div>
            <p className="text-[12px] text-[var(--muted)] leading-relaxed">
              Enter a completed 480p draft task ID to re-render at 1080p.
            </p>
            <input
              id="draft-task-id"
              type="text"
              value={draft.draft_task_id}
              onChange={(e) => onDraftChange({ ...draft, draft_task_id: e.target.value })}
              placeholder="task_..."
              className="w-full h-10 px-3 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[13px] text-white placeholder:text-[var(--subtle)]"
            />
          </div>
        )}
      </div>

      {/* Bottom Sticky Split-Action Generate Button */}
      <div className="p-4 border-t border-[var(--border)] bg-[var(--rail)] space-y-2 shrink-0">
        {estimateError ? (
          <p className="text-[12px] text-[var(--danger)] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{estimateError}</span>
          </p>
        ) : null}
        {submitError ? (
          <p className="text-[12px] text-[var(--danger)] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{submitError}</span>
          </p>
        ) : null}
        {estimate && estCredits === null && !estimating ? (
          <p className="text-[11px] text-[var(--muted)]">
            Live estimate unavailable while pricing config is pending.
          </p>
        ) : null}

        <Button
          variant="primary"
          size="lg"
          className="w-full h-12 justify-between px-4 tabular-nums"
          loading={submitting || estimating}
          disabled={
            modelsLoading ||
            !selectedModel ||
            (Boolean(estimate) && estCredits === null && !insufficientBalance && Boolean(token))
          }
          onClick={handleGenerate}
        >
          <span className="inline-flex items-center gap-2 uppercase font-display tracking-wide">
            <IconShutterSpark size={14} />
            <span>
              {insufficientBalance
                ? 'Add credits'
                : estimating
                  ? 'Estimating'
                  : estCredits === null && estimate
                    ? 'Pricing pending'
                    : 'Generate clip'}
            </span>
          </span>
          <span className="pl-3 border-l border-black/20 inline-flex items-center gap-1.5 text-[12px]">
            {costLabel && !insufficientBalance && !estimating ? <span>{costLabel} cr</span> : null}
            <IconArrowRightSharp size={15} />
          </span>
        </Button>
        {costBdtLabel && !insufficientBalance ? (
          <p className="text-[11px] text-center text-[var(--muted)] tabular-nums">
            Estimated cost: {costBdtLabel}
          </p>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-[calc(100dvh-48px)] bg-[var(--bg)]">
      {/* LEFT DOMINANT CINEMA VIEWPORT + BOTTOM FILMSTRIP PRESET BAR */}
      <section className="flex-1 min-w-0 flex flex-col arch-grid-bg">
        {/* Viewport Status Ribbon */}
        <div className="flex items-center justify-between px-4 md:px-6 py-2.5 border-b border-[var(--border)] bg-[var(--bg)]/85 text-[11px] text-[var(--muted)] tabular-nums">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-white font-semibold truncate">
              <IconFilmStrip size={14} className="text-[var(--accent)]" />
              <span>{activePreset.label}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{selectedModel ? selectedModel.name : 'Video model'}</span>
          </div>
          <span className="shrink-0">
            {draft.aspect_ratio} · {draft.resolution} · {draft.seconds}s
          </span>
        </div>

        {/* Center Frame Stage with Architectural Crop Brackets */}
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 min-h-[340px]">
          <div
            className="relative w-full max-w-[920px] max-h-[60dvh] rounded-[4px] bg-[#07080A] border border-[var(--border-strong)] overflow-hidden flex items-center justify-center studio-shadow"
            style={{ aspectRatio: aspectRatioToCss(currentJob?.aspectRatio || draft.aspect_ratio) }}
          >
            <CornerBrackets />

            {modelsLoading ? (
              <Skeleton className="w-full h-full rounded-none" />
            ) : currentJob?.status === 'done' && token ? (
              <AuthedMedia
                kind="video"
                id={currentJob.id}
                token={token}
                alt={currentJob.prompt || 'Generated video'}
                controls
              />
            ) : currentJob &&
              (currentJob.status === 'queued' ||
                currentJob.status === 'sending' ||
                currentJob.status === 'running') ? (
              <div className="flex flex-col items-center justify-center gap-4 p-6 text-center">
                <Loader2 className="w-8 h-8 text-[var(--accent)] animate-spin" strokeWidth={1.75} aria-hidden="true" />
                <div className="space-y-1">
                  <StatusLabel
                    status={currentJob.status}
                    elapsed={formatElapsed(currentJob.createdAt, nowTick)}
                  />
                  <p className="text-[13px] text-[var(--muted)] max-w-md line-clamp-2">
                    {currentJob.prompt || selectedModel?.name}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={cancellingId === currentJob.id}
                  onClick={() => handleCancel(currentJob.id)}
                >
                  Cancel
                </Button>
              </div>
            ) : currentJob?.status === 'failed' ? (
              <div className="flex flex-col items-center justify-center gap-3 p-6 text-center max-w-md">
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
            ) : (
              /* Active Scene Viewfinder Preview (instead of 3-card empty wall) */
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 1024) setMobileSheetOpen(true);
                  else promptRef.current?.focus();
                }}
                className="group relative w-full h-full text-left cursor-pointer"
              >
                <img
                  src={activePreset.image}
                  alt={activePreset.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-75 transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/25 to-black/35"
                  aria-hidden="true"
                />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1 max-w-lg">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--accent)]">
                      Scene preset loaded
                    </p>
                    <h1 className="text-[26px] md:text-[34px] font-extrabold font-display uppercase leading-none text-white">
                      {activePreset.label}
                    </h1>
                    <p className="text-[13px] text-[#D1D5DB]">{activePreset.subtitle}</p>
                  </div>
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-white/10 backdrop-blur-sm border border-white/20 text-[12px] font-semibold text-white">
                    <span>Click filmstrip below or write prompt</span>
                    <IconArrowRightSharp size={13} />
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Horizontal Preset Filmstrip + Session Outputs Bar */}
        <div className="border-t border-[var(--border)] bg-[var(--rail)] px-4 md:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span className="font-semibold uppercase tracking-wider">
              {videoJobs.length > 0 ? 'Session outputs & style filmstrip' : 'Camera & style filmstrip'}
            </span>
            <span className="tabular-nums">{VIDEO_STYLE_PRESETS.length} presets</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {videoJobs.map((job) => {
              const active = job.id === currentJob?.id;
              return (
                <button
                  key={`job-${job.id}`}
                  type="button"
                  onClick={() => setSelectedJobId(job.id)}
                  className={`w-36 shrink-0 aspect-video rounded-[4px] overflow-hidden border bg-[var(--surface)] relative cursor-pointer studio-transition ${
                    active ? 'border-[var(--accent)]' : 'border-[var(--border)] hover:border-white/35'
                  }`}
                >
                  {job.status === 'done' && token ? (
                    <AuthedMedia
                      kind="video"
                      id={job.id}
                      token={token}
                      alt={job.prompt || 'Video result'}
                      autoPlayVisible={false}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2">
                      <StatusLabel status={job.status} />
                    </div>
                  )}
                </button>
              );
            })}

            {VIDEO_STYLE_PRESETS.map((preset) => {
              const selected = !currentJob && activePreset.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`group relative w-36 shrink-0 aspect-video rounded-[4px] overflow-hidden border text-left cursor-pointer studio-transition ${
                    selected
                      ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                      : 'border-[var(--border)] hover:border-white/40'
                  }`}
                >
                  <img
                    src={preset.image}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" aria-hidden="true" />
                  <span
                    className={`absolute bottom-1.5 left-2 right-2 text-[10px] font-bold font-display uppercase tracking-wide truncate ${
                      selected ? 'text-[var(--accent)]' : 'text-white'
                    }`}
                  >
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Inspector Toggle Bar */}
        <div className="lg:hidden sticky bottom-[68px] z-20 px-3 py-2.5 bg-[var(--bg)]/95 backdrop-blur-md border-t border-[var(--border)] flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => setMobileSheetOpen(true)}
            className="shrink-0"
          >
            <IconSlidersMatrix size={15} />
            <span>Inspector</span>
          </Button>
          <Button
            variant="primary"
            className="flex-1 justify-between px-4 tabular-nums"
            loading={submitting || estimating}
            onClick={() => {
              if (!draft.prompt.trim() && !draft.draft_task_id.trim()) setMobileSheetOpen(true);
              else void handleGenerate();
            }}
          >
            <span>{insufficientBalance ? 'Add credits' : costLabel ? `Generate · ${costLabel}` : 'Generate'}</span>
            <IconArrowRightSharp size={14} />
          </Button>
        </div>
      </section>

      {/* RIGHT-SIDE INSPECTOR DOCK — 360px */}
      <aside className="hidden lg:flex lg:w-[360px] lg:shrink-0 border-l border-[var(--border)] bg-[var(--surface)] lg:h-[calc(100dvh-48px)] lg:sticky lg:top-[48px] flex-col">
        {inspectorContent}
      </aside>

      {/* Mobile Inspector Sheet */}
      {mobileSheetOpen ? (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/78"
          role="dialog"
          aria-modal="true"
          aria-label="Video inspector"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileSheetOpen(false);
          }}
        >
          <div className="w-full h-[86dvh] bg-[var(--surface)] border-t border-[var(--border-strong)] rounded-t-[8px] studio-shadow animate-sheet flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] shrink-0">
              <span className="text-[14px] font-bold text-white font-display uppercase tracking-wide">
                Video Inspector
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close inspector"
                className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-[var(--muted)] hover:text-white"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{inspectorContent}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
