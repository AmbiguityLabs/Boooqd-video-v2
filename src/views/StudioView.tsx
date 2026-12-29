import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clapperboard,
  Image as ImageIcon,
  Loader2,
  Search,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { CalligraphicFlourish, ViewfinderCorners } from '../components/MotionChrome';
import { StudioDialog } from '../components/ShellChrome';
import {
  ApiError,
  cancelGeneration,
  cancelVideoJob,
  createGeneration,
  createVideoJob,
  estimateGeneration,
  estimateVideoJob,
  fetchCatalogModelDetail,
  formatCreditsToBdt,
  generateIdempotencyKey,
  uploadMediaFile,
} from '../lib/api';
import { aspectRatioToCss } from '../lib/aspect';
import { useAuth } from '../lib/auth';
import {
  buildDefaultImageValues,
  deriveImageFamily,
  extractImageSchemaControls,
  formatModelName,
  getVideoModelSpec,
  reconcileValuesForSchema,
} from '../lib/schema';
import {
  cacheJobPrompt,
  loadImageDraft,
  loadVideoDraft,
  saveImageDraft,
  saveVideoDraft,
} from '../lib/storage';
import type {
  CatalogImageModel,
  EstimateResult,
  JsonSchema,
  UploadedRef,
  VideoModelSummary,
} from '../types/studio';

interface StudioViewProps {
  mode: 'video' | 'image';
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  creditsPerBdt: number | null;
  initialPrompt?: string;
  initialModel?: string;
  initialAspectRatio?: string;
  onRequireAuth: (note?: string) => void;
  onWalletUpdated: () => void;
  onOpenLibrary: () => void;
}

const DEFAULT_IMAGE_ASPECTS = ['1:1', '3:4', '4:3', '16:9', '9:16'];

export function StudioView({
  mode,
  videoModels,
  imageModels,
  creditsPerBdt,
  initialPrompt,
  initialModel,
  initialAspectRatio,
  onRequireAuth,
  onWalletUpdated,
  onOpenLibrary,
}: StudioViewProps) {
  const { token } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate drafts from localStorage so prompts & settings survive tab switch / reload
  const [prompt, setPrompt] = useState<string>(() => {
    if (initialPrompt) return initialPrompt;
    return mode === 'video' ? loadVideoDraft().prompt : loadImageDraft().prompt;
  });
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    if (initialModel) return initialModel;
    return mode === 'video' ? loadVideoDraft().model : loadImageDraft().model;
  });

  // Video parameters
  const [seconds, setSeconds] = useState<number>(() => loadVideoDraft().seconds || 5);
  const [resolution, setResolution] = useState<string>(() => loadVideoDraft().resolution || '720p');
  const [videoAspect, setVideoAspect] = useState<string>(
    () => initialAspectRatio || loadVideoDraft().aspect_ratio || '16:9',
  );
  const [generateAudio, setGenerateAudio] = useState<boolean>(() => loadVideoDraft().generate_audio);

  // Dynamic Image schema & values
  const [imageSchema, setImageSchema] = useState<JsonSchema | null>(null);
  const [imageValues, setImageValues] = useState<Record<string, unknown>>(() => {
    const saved = loadImageDraft().values || {};
    if (initialAspectRatio) return { ...saved, aspect_ratio: initialAspectRatio };
    return saved;
  });
  const [schemaNote, setSchemaNote] = useState<string | null>(null);

  // Uploads
  const [uploads, setUploads] = useState<UploadedRef[]>(() =>
    mode === 'video' ? loadVideoDraft().uploads : loadImageDraft().uploads,
  );
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);

  // Model picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  // Live quote & submission state
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedJob, setSubmittedJob] = useState<{
    id: string;
    kind: 'video' | 'image';
    modelLabel: string;
  } | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const activeList = useMemo(
    () =>
      mode === 'video'
        ? videoModels.map((m) => ({
            id: m.id,
            title: m.name,
            subtitle: `${m.family}${m.enabled ? '' : ' · Unavailable'}`,
            raw: m,
          }))
        : imageModels.map((m) => ({
            id: m.id,
            title: formatModelName(m.id),
            subtitle:
              m.pricing?.min_bdt != null
                ? `${deriveImageFamily(m.id)} · From ৳${m.pricing.min_bdt}`
                : deriveImageFamily(m.id),
            raw: m,
          })),
    [mode, videoModels, imageModels],
  );

  const filteredModels = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q),
    );
  }, [activeList, pickerQuery]);

  // Apply external presets when launched from Explore or Library
  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (initialModel) {
      setSelectedModel(initialModel);
    } else if (activeList.length > 0 && !activeList.some((m) => m.id === selectedModel)) {
      setSelectedModel(activeList[0].id);
    }
  }, [initialModel, activeList, selectedModel]);

  useEffect(() => {
    if (!initialAspectRatio) return;
    if (mode === 'video') setVideoAspect(initialAspectRatio);
    else setImageValues((prev) => ({ ...prev, aspect_ratio: initialAspectRatio }));
  }, [initialAspectRatio, mode]);

  const currentVideoModel = useMemo(
    () => (mode === 'video' ? videoModels.find((m) => m.id === selectedModel) || null : null),
    [mode, videoModels, selectedModel],
  );

  const videoSpec = useMemo(
    () =>
      getVideoModelSpec(
        selectedModel,
        currentVideoModel?.input_modes,
        currentVideoModel?.capabilities,
      ),
    [selectedModel, currentVideoModel],
  );

  // Clamp video parameters when switching models
  useEffect(() => {
    if (mode !== 'video') return;
    setSeconds((prev) => Math.min(videoSpec.maxSeconds, Math.max(videoSpec.minSeconds, prev)));
    setResolution((prev) =>
      videoSpec.resolutions.includes(prev) ? prev : videoSpec.defaultResolution,
    );
    setVideoAspect((prev) =>
      videoSpec.aspectRatios.includes(prev) ? prev : videoSpec.defaultAspectRatio,
    );
  }, [mode, videoSpec]);

  // Fetch dynamic image model input schema
  useEffect(() => {
    if (mode !== 'image' || !selectedModel) {
      setImageSchema(null);
      return;
    }
    const existing = imageModels.find((m) => m.id === selectedModel)?.input_schema || null;
    if (existing) {
      setImageSchema(existing);
      setImageValues((prev) => {
        const reconciled = reconcileValuesForSchema(prev, existing);
        if (reconciled.resetFields.length > 0) {
          setSchemaNote(`Adjusted for model: ${reconciled.resetFields.join(', ')}`);
        } else {
          setSchemaNote(null);
        }
        return Object.keys(reconciled.values).length > 0
          ? reconciled.values
          : buildDefaultImageValues(existing);
      });
      return;
    }
    const ctrl = new AbortController();
    fetchCatalogModelDetail('image', selectedModel, ctrl.signal)
      .then((detail) => {
        if (ctrl.signal.aborted) return;
        const schema = detail?.input_schema || null;
        setImageSchema(schema);
        if (schema) {
          setImageValues((prev) => {
            const reconciled = reconcileValuesForSchema(prev, schema);
            if (reconciled.resetFields.length > 0) {
              setSchemaNote(`Adjusted for model: ${reconciled.resetFields.join(', ')}`);
            } else {
              setSchemaNote(null);
            }
            return reconciled.values;
          });
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setImageSchema(null);
      });
    return () => ctrl.abort();
  }, [mode, selectedModel, imageModels]);

  const imageControls = useMemo(() => extractImageSchemaControls(imageSchema), [imageSchema]);

  const activeAspect = useMemo(() => {
    if (mode === 'video') return videoAspect;
    const key = imageControls.aspectKey || 'aspect_ratio';
    const val = imageValues[key];
    return typeof val === 'string' && val ? val : '3:4';
  }, [mode, videoAspect, imageControls.aspectKey, imageValues]);

  // Persist draft edits
  useEffect(() => {
    if (mode === 'video') {
      saveVideoDraft({
        model: selectedModel,
        prompt,
        seconds,
        resolution,
        aspect_ratio: videoAspect,
        generate_audio: generateAudio,
        draft: false,
        draft_task_id: '',
        uploads,
      });
    } else {
      saveImageDraft({
        model: selectedModel,
        prompt,
        values: imageValues,
        uploads,
      });
    }
  }, [mode, selectedModel, prompt, seconds, resolution, videoAspect, generateAudio, imageValues, uploads]);

  // Live cost estimate — clears stale quote immediately on any parameter change
  useEffect(() => {
    if (!selectedModel) {
      setEstimate(null);
      setEstimating(false);
      return;
    }
    setEstimate(null);
    setEstimating(true);
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      const req =
        mode === 'video'
          ? estimateVideoJob(
              {
                model: selectedModel,
                seconds,
                resolution,
                aspect_ratio: videoAspect,
                ...(videoSpec.supportsAudio ? { generate_audio: generateAudio } : {}),
              },
              token,
              ctrl.signal,
            )
          : estimateGeneration(
              {
                category: 'image',
                model: selectedModel,
                input: {
                  ...imageValues,
                  prompt: prompt.trim() || 'preview',
                },
              },
              token,
              ctrl.signal,
            );

      req
        .then((res) => {
          if (!ctrl.signal.aborted) setEstimate(res);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setEstimate(null);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setEstimating(false);
        });
    }, 300);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [mode, selectedModel, seconds, resolution, videoAspect, generateAudio, videoSpec.supportsAudio, imageValues, prompt, token]);

  const currentModelInfo = activeList.find((m) => m.id === selectedModel);
  const priceLabel =
    estimate?.estimated_bdt != null
      ? `৳${estimate.estimated_bdt}`
      : estimate?.cost_credits != null
        ? formatCreditsToBdt(estimate.cost_credits, estimate.credits_per_bdt ?? creditsPerBdt, 'cost')
        : null;

  const canUploadRef =
    mode === 'video' ? videoSpec.maxImages > 0 : Boolean(imageControls.imagesKey);
  const maxRefUploads = mode === 'video' ? videoSpec.maxImages : imageControls.imagesProp?.maxItems ?? 4;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!token) {
      onRequireAuth('Sign in to upload reference media.');
      return;
    }
    setError(null);
    setUploadingPct(1);
    try {
      const uploaded = await uploadMediaFile(file, token, (pct) => setUploadingPct(pct));
      const previewUrl = URL.createObjectURL(file);
      const kind: UploadedRef['kind'] = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image';
      setUploads((prev) =>
        [...prev, { key: uploaded.key, name: file.name, kind, mime: uploaded.mime || file.type, previewUrl }].slice(
          0,
          Math.max(1, maxRefUploads),
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setUploadingPct(null);
    }
  };

  const handleRemoveUpload = (key: string) => {
    setUploads((prev) => {
      const target = prev.find((u) => u.key === key);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((u) => u.key !== key);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedJob(null);

    if (!token) {
      onRequireAuth('Sign in to start generating.');
      return;
    }
    if (!prompt.trim()) {
      setError('Enter a prompt first.');
      return;
    }
    if (!selectedModel) {
      setError('Choose a model first.');
      return;
    }

    setBusy(true);
    try {
      const idem = generateIdempotencyKey(mode === 'video' ? 'vid' : 'img');
      const trimmedPrompt = prompt.trim();
      const imageKeys = uploads.filter((u) => u.kind === 'image').map((u) => u.key);

      if (mode === 'video') {
        const res = await createVideoJob(
          {
            model: selectedModel,
            prompt: trimmedPrompt,
            seconds,
            resolution,
            aspect_ratio: videoAspect,
            ...(videoSpec.supportsAudio ? { generate_audio: generateAudio } : {}),
            ...(imageKeys.length > 0 ? { images: imageKeys } : {}),
          },
          token,
          idem,
        );
        cacheJobPrompt(res.id, {
          prompt: trimmedPrompt,
          model: selectedModel,
          aspectRatio: videoAspect,
          settings: { seconds, resolution },
        });
        setSubmittedJob({
          id: res.id,
          kind: 'video',
          modelLabel: currentModelInfo?.title || selectedModel,
        });
      } else {
        const inputPayload: Record<string, unknown> = {
          ...imageValues,
          prompt: trimmedPrompt,
        };
        if (imageControls.imagesKey && imageKeys.length > 0) {
          inputPayload[imageControls.imagesKey] =
            imageControls.imagesKey === 'image' ? imageKeys[0] : imageKeys;
        }
        const res = await createGeneration(
          { category: 'image', model: selectedModel, input: inputPayload },
          token,
          idem,
        );
        cacheJobPrompt(res.id, {
          prompt: trimmedPrompt,
          model: selectedModel,
          aspectRatio: activeAspect,
          settings: imageValues,
        });
        setSubmittedJob({
          id: res.id,
          kind: 'image',
          modelLabel: currentModelInfo?.title || formatModelName(selectedModel),
        });
      }
      onWalletUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start generation.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelSubmitted = async () => {
    if (!submittedJob || !token) return;
    setCancelling(true);
    try {
      if (submittedJob.kind === 'video') await cancelVideoJob(submittedJob.id, token);
      else await cancelGeneration(submittedJob.id, token);
      setSubmittedJob(null);
      onWalletUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel job.');
    } finally {
      setCancelling(false);
    }
  };

  const aspectChoices = useMemo(() => {
    if (mode === 'video') return videoSpec.aspectRatios;
    const enumList = imageControls.aspectProp?.enum;
    if (Array.isArray(enumList) && enumList.length > 0) {
      return enumList.map((v) => String(v));
    }
    return DEFAULT_IMAGE_ASPECTS;
  }, [mode, videoSpec.aspectRatios, imageControls.aspectProp]);

  const durationOptions = useMemo(() => {
    const presets = [4, 5, 6, 8, 10, 15].filter(
      (n) => n >= videoSpec.minSeconds && n <= videoSpec.maxSeconds,
    );
    return presets.length > 0 ? presets : [videoSpec.minSeconds, videoSpec.maxSeconds];
  }, [videoSpec.minSeconds, videoSpec.maxSeconds]);

  const aspectCss = aspectRatioToCss(activeAspect, mode === 'video' ? '16 / 9' : '3 / 4');

  return (
    <div className="bg-[var(--bg)] pb-24 md:pb-12 pt-5 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="animate-calligraphy-rise text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-[var(--ink)]">
              {mode === 'video' ? 'Video Studio' : 'Image Studio'}
            </h1>
            <CalligraphicFlourish className="mt-1 h-2.5 w-28" />
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              {mode === 'video'
                ? 'Model-aware duration, resolution, and live BDT quotes.'
                : 'Schema-driven controls and reference uploads per model.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="studio-btn-secondary chroma-sweep inline-flex h-10 items-center justify-center px-4 text-[13px] cursor-pointer"
          >
            View Library →
          </button>
        </div>

        {/* Clean 2-column Higgsfield-inspired workspace */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left Control Rail */}
          <form
            onSubmit={handleSubmit}
            className="studio-panel anim-rail-glide space-y-4 p-4 sm:p-5 lg:col-span-5 xl:col-span-4"
          >
            {/* Model selector */}
            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--muted)]">Model</span>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="studio-input flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:border-[var(--line-strong)] cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                    {currentModelInfo?.title || 'Select model'}
                  </p>
                  {currentModelInfo?.subtitle && (
                    <p className="truncate text-[11.5px] text-[var(--muted)]">
                      {currentModelInfo.subtitle}
                    </p>
                  )}
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" />
              </button>
            </div>

            {/* Optional Reference Media Upload */}
            {canUploadRef && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px] font-medium text-[var(--muted)]">
                  <span>References</span>
                  <span className="tabular-nums">
                    {uploads.length}/{maxRefUploads}
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {uploads.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {uploads.map((u) => (
                      <div
                        key={u.key}
                        className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)]"
                      >
                        {u.previewUrl ? (
                          <img src={u.previewUrl} alt={u.name} className="h-full w-full object-cover" />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-[var(--muted)]" />
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveUpload(u.key)}
                          aria-label={`Remove ${u.name}`}
                          className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded bg-black/75 text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {uploads.length < maxRefUploads && (
                  <button
                    type="button"
                    disabled={uploadingPct !== null}
                    onClick={() => fileInputRef.current?.click()}
                    className="studio-btn-secondary relative overflow-hidden flex h-11 w-full items-center justify-center gap-2 px-5 text-[13.5px] disabled:opacity-75 cursor-pointer"
                  >
                    {uploadingPct !== null && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 origin-left bg-white/15 transition-transform duration-150"
                        style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, uploadingPct / 100))})` }}
                      />
                    )}
                    {uploadingPct !== null ? (
                      <>
                        <Loader2 className="relative h-4 w-4 animate-spin" />
                        <span className="relative tabular-nums">Uploading {uploadingPct}%</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        <span>Add reference image</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Prompt textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="studio-prompt"
                  className="text-[12px] font-medium text-[var(--muted)]"
                >
                  Prompt
                </label>
                {prompt && (
                  <button
                    type="button"
                    onClick={() => setPrompt('')}
                    className="text-[11.5px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                id="studio-prompt"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === 'video'
                    ? 'Describe camera motion, lighting, subject, and atmosphere…'
                    : 'Describe subject, lens, lighting, palette, and framing…'
                }
                className="studio-input w-full resize-y px-3.5 py-2.5 text-[13.5px] leading-relaxed"
              />
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--muted)]">
                Aspect ratio
              </span>
              <div className="flex flex-wrap gap-2">
                {aspectChoices.map((ratio, idx) => {
                  const selected = activeAspect === ratio;
                  return (
                    <button
                      key={ratio}
                      type="button"
                      data-selected={selected ? 'true' : 'false'}
                      style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                      onClick={() => {
                        if (mode === 'video') setVideoAspect(ratio);
                        else {
                          const key = imageControls.aspectKey || 'aspect_ratio';
                          setImageValues((prev) => ({ ...prev, [key]: ratio }));
                        }
                      }}
                      className="studio-chip anim-chip-pop font-mono tabular-nums"
                    >
                      {ratio}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Video-specific dynamic controls */}
            {mode === 'video' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <div className="space-y-1.5">
                  <span className="block text-[12px] font-medium text-[var(--muted)]">
                    Duration
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {durationOptions.map((sec, idx) => (
                      <button
                        key={sec}
                        type="button"
                        data-selected={seconds === sec ? 'true' : 'false'}
                        style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                        onClick={() => setSeconds(sec)}
                        className="studio-chip anim-chip-pop font-mono tabular-nums"
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[12px] font-medium text-[var(--muted)]">
                    Resolution
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {videoSpec.resolutions.map((res, idx) => (
                      <button
                        key={res}
                        type="button"
                        data-selected={resolution === res ? 'true' : 'false'}
                        style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                        onClick={() => setResolution(res)}
                        className="studio-chip anim-chip-pop font-mono tabular-nums"
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>

                {videoSpec.supportsAudio && (
                  <button
                    type="button"
                    onClick={() => setGenerateAudio((v) => !v)}
                    className={`flex h-11 items-center justify-between rounded-[11px] border px-4 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      generateAudio
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--ink)]'
                        : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Volume2 className="h-4 w-4" />
                      Generate audio
                    </span>
                    <span>{generateAudio ? 'On' : 'Off'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Image-specific schema controls */}
            {mode === 'image' && (
              <>
                {imageControls.resolutionKey && Array.isArray(imageControls.resolutionProp?.enum) && (
                  <div className="space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--muted)]">
                      Resolution
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {imageControls.resolutionProp.enum.map((opt, idx) => {
                        const val = String(opt);
                        const active = String(imageValues[imageControls.resolutionKey!] ?? '') === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            data-selected={active ? 'true' : 'false'}
                            style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                            onClick={() =>
                              setImageValues((prev) => ({
                                ...prev,
                                [imageControls.resolutionKey!]: opt,
                              }))
                            }
                            className="studio-chip anim-chip-pop font-mono tabular-nums"
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {imageControls.qualityKey && Array.isArray(imageControls.qualityProp?.enum) && (
                  <div className="space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--muted)]">
                      Quality
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {imageControls.qualityProp.enum.map((opt, idx) => {
                        const val = String(opt);
                        const active = String(imageValues[imageControls.qualityKey!] ?? '') === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            data-selected={active ? 'true' : 'false'}
                            style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                            onClick={() =>
                              setImageValues((prev) => ({
                                ...prev,
                                [imageControls.qualityKey!]: opt,
                              }))
                            }
                            className="studio-chip anim-chip-pop capitalize"
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {schemaNote && (
                  <p className="text-[11.5px] text-[var(--muted)]">{schemaNote}</p>
                )}
              </>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/25 bg-[var(--danger-bg)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {submittedJob && (
              <div className="anim-seal-stamp space-y-2.5 rounded-[12px] border border-[var(--ok)]/30 bg-[var(--ok-bg)] p-3.5 text-[12.5px]">
                <div className="flex items-start gap-2.5 text-[var(--ok)]">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--ok)]/40 bg-[var(--ok)]/15">
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      className="anim-check-draw h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path
                        d="M4.5 10.5L8.2 14.2L15.5 6.5"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="font-semibold text-[var(--ink)]">
                      {submittedJob.kind === 'video' ? 'Video job queued' : 'Image job started'}
                    </p>
                    <p className="text-[var(--muted)]">{submittedJob.modelLabel}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenLibrary}
                    className="studio-btn-secondary chroma-sweep h-10 flex-1 px-4 text-[13px] cursor-pointer"
                  >
                    Open in Library
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => void handleCancelSubmitted()}
                    className="h-10 rounded-[11px] border border-[var(--line)] px-4 text-[13px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] disabled:opacity-50 cursor-pointer"
                  >
                    {cancelling ? 'Cancelling…' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}

            {/* Submit bar with live non-stale quote */}
            <div className="border-t border-[var(--line-subtle)] pt-3.5">
              <div className="mb-3 flex items-center justify-between text-[13px]">
                <span className="text-[var(--muted)]">Estimated cost</span>
                <span className="font-mono font-medium text-[var(--ink)] tabular-nums">
                  {estimating ? 'Estimating…' : priceLabel || '—'}
                </span>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="studio-btn-primary chroma-sweep flex h-12 w-full items-center justify-center gap-2 px-6 text-[14px] disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {busy ? 'Starting…' : mode === 'video' ? 'Generate video' : 'Generate image'}
                </span>
              </button>
            </div>
          </form>

          {/* Right Preview Stage: Cinema Viewfinder Studio Canvas */}
          <div className="anim-stage-aperture lg:col-span-7 xl:col-span-8">
            <div className="studio-panel flex min-h-[340px] sm:min-h-[460px] lg:min-h-[580px] flex-col items-center justify-center p-6 sm:p-10">
              <div
                className="group relative flex w-full max-w-[680px] max-h-[480px] flex-col items-center justify-center overflow-hidden rounded-[14px] border border-white/[0.12] bg-[var(--bg)]/80 p-6 text-center transition-all duration-300"
                style={{ aspectRatio: aspectCss }}
              >
                <ViewfinderCorners />
                {/* Subtle static optical crosshair (zero animation overhead) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 h-px w-8 -translate-x-1/2 -translate-y-1/2 bg-white/[0.10]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-px -translate-x-1/2 -translate-y-1/2 bg-white/[0.10]"
                />
                <span
                  aria-hidden="true"
                  className="font-calligraphy pointer-events-none absolute right-4 top-3 italic text-[22px] text-white/[0.12] select-none"
                >
                  {activeAspect}
                </span>

                <div className="relative z-10 max-w-md space-y-2">
                  <p className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
                    {currentModelInfo?.title || 'Select model'} · {activeAspect}
                    {mode === 'video' ? ` · ${seconds}s · ${resolution}` : ''}
                  </p>
                  <p className="text-[14px] font-medium text-[var(--ink-secondary)] line-clamp-4">
                    {prompt.trim()
                      ? prompt.trim()
                      : `Your ${mode} canvas adjusts automatically to the selected aspect ratio.`}
                  </p>
                  {uploads.length > 0 && (
                    <p className="text-[12px] text-[var(--muted)] tabular-nums">
                      {uploads.length} reference image{uploads.length === 1 ? '' : 's'} attached
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Model Browser */}
      <StudioDialog
        open={pickerOpen}
        title={mode === 'video' ? 'Select video model' : 'Select image model'}
        subtitle={`${activeList.length} ${mode} model${activeList.length === 1 ? '' : 's'} available`}
        badge={
          mode === 'video' ? (
            <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.9} />
          ) : (
            <ImageIcon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          )
        }
        onClose={() => {
          setPickerOpen(false);
          setPickerQuery('');
        }}
      >
        <div className="space-y-6">
          {activeList.length > 6 && (
            <div className="relative max-w-2xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                autoFocus
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Filter models…"
                className="studio-input h-14 w-full pl-12 pr-12 text-[15px]"
              />
              {pickerQuery && (
                <button
                  type="button"
                  onClick={() => setPickerQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.08] text-zinc-300 hover:bg-white/[0.15] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {filteredModels.length === 0 ? (
            <p className="py-16 text-center text-[14px] text-zinc-400">
              {activeList.length === 0
                ? 'No models are available from the API right now.'
                : 'No models match your filter.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredModels.map((m) => {
                const selected = m.id === selectedModel;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-selected={selected ? 'true' : 'false'}
                    onClick={() => {
                      setSelectedModel(m.id);
                      setPickerOpen(false);
                      setPickerQuery('');
                    }}
                    className={`studio-card chroma-sweep flex items-center justify-between gap-3 p-4 text-left cursor-pointer ${
                      selected ? '!border-white/50 !bg-white/[0.07]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-white">{m.title}</p>
                      <p className="mt-0.5 truncate text-[12px] text-zinc-400">{m.subtitle}</p>
                    </div>
                    {selected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-black">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </StudioDialog>
    </div>
  );
}
