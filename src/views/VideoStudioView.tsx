import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clapperboard,
  Download,
  ImagePlus,
  Loader2,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { StudioDialog } from '../components/ShellChrome';
import { ErrorState } from '../components/States';
import { GenerateButton } from '../components/studio/GenerateButton';
import { StudioFrame } from '../components/studio/StudioFrame';
import { TakesStrip } from '../components/studio/TakesStrip';
import {
  computeGenerateButtonState,
  isActiveStatus,
  MAX_TAKES,
  sliceGraphemes,
} from '../components/studio/studioUtils';
import { useStudioPolling } from '../components/studio/useStudioPolling';
import {
  ApiError,
  cancelVideoJob,
  createVideoJob,
  estimateVideoJob,
  fetchAuthedMediaBlob,
  formatCreditNumber,
  formatCreditsToBdt,
  generateIdempotencyKey,
  getVideoJob,
  uploadMediaFile,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { getVideoModelSpec } from '../lib/schema';
import {
  cacheJobPrompt,
  loadVideoDraft,
  loadVideoTakes,
  saveVideoDraft,
  saveVideoTakes,
  type VideoTake,
} from '../lib/storage';
import type { EstimateResult, UploadedRef, VideoModelSummary } from '../types/studio';

const DURATION_PRESETS = [4, 5, 8, 10, 15, 30, 45];

interface VideoStudioViewProps {
  videoModels: VideoModelSummary[];
  creditsPerBdt: number | null;
  walletBalance: number | null;
  initialPrompt?: string;
  initialModel?: string;
  initialAspectRatio?: string;
  initialSettings?: Record<string, unknown>;
  presetKey?: number;
  onRequireAuth: (note?: string) => void;
  onWalletUpdated: () => void;
  onOpenWallet: () => void;
}

export function VideoStudioView({
  videoModels,
  creditsPerBdt,
  walletBalance,
  initialPrompt,
  initialModel,
  initialAspectRatio,
  initialSettings,
  presetKey,
  onRequireAuth,
  onWalletUpdated,
  onOpenWallet,
}: VideoStudioViewProps) {
  const { user, token } = useAuth();
  const userKey = user?.id || user?.email || '';

  const initialDraft = useMemo(() => loadVideoDraft(), []);

  // Draft / composer state
  const [selectedModel, setSelectedModel] = useState<string>(initialModel || initialDraft.model);
  const [prompt, setPrompt] = useState<string>(initialPrompt ?? initialDraft.prompt);
  const [seconds, setSeconds] = useState<number>(() =>
    typeof initialSettings?.seconds === 'number' && Number.isFinite(initialSettings.seconds)
      ? initialSettings.seconds
      : initialDraft.seconds,
  );
  const [resolution, setResolution] = useState<string>(() =>
    typeof initialSettings?.resolution === 'string' && initialSettings.resolution
      ? initialSettings.resolution
      : initialDraft.resolution,
  );
  const [videoAspect, setVideoAspect] = useState<string>(initialAspectRatio || initialDraft.aspect_ratio);
  const [generateAudio, setGenerateAudio] = useState<boolean>(() =>
    typeof initialSettings?.generate_audio === 'boolean'
      ? initialSettings.generate_audio
      : initialDraft.generate_audio,
  );
  const [uploads, setUploads] = useState<UploadedRef[]>(initialDraft.uploads);

  // Picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  // Upload & submit states
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Pricing estimate
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState(false);
  const [estimateTick, setEstimateTick] = useState(0);

  // Per-user takes & active take selection
  const [takes, setTakes] = useState<VideoTake[]>(() => (userKey ? loadVideoTakes(userKey) : []));
  const [selectedTakeId, setSelectedTakeId] = useState<string | null>(() => {
    if (!userKey) return null;
    const saved = loadVideoTakes(userKey);
    const active = [...saved].reverse().find((t) => isActiveStatus(t.status));
    return active ? active.id : null;
  });

  // Active video blob state
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaRetryTick, setMediaRetryTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Magic moment: accepted prompt flight
  const [flyingPrompt, setFlyingPrompt] = useState<{ id: number; text: string } | null>(null);
  const flyTimerRef = useRef<number | null>(null);

  // Mobile soft-keyboard visibility (keeps sticky Generate button visible)
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Refs
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoBlobUrlRef = useRef<string | null>(null);
  const idemRef = useRef<{ payload: string; key: string } | null>(null);
  const takesRef = useRef<VideoTake[]>(takes);
  takesRef.current = takes;
  const userKeyRef = useRef<string>(userKey);
  userKeyRef.current = userKey;

  // Apply external presets when launched from Home / Search / Library
  useEffect(() => {
    if (initialPrompt !== undefined && initialPrompt !== '') setPrompt(initialPrompt);
  }, [initialPrompt, presetKey]);

  useEffect(() => {
    if (initialAspectRatio) setVideoAspect(initialAspectRatio);
  }, [initialAspectRatio, presetKey]);

  useEffect(() => {
    if (initialModel) setSelectedModel(initialModel);
  }, [initialModel, presetKey]);

  useEffect(() => {
    if (!initialSettings) return;
    if (typeof initialSettings.seconds === 'number' && Number.isFinite(initialSettings.seconds)) {
      setSeconds(initialSettings.seconds);
    }
    if (typeof initialSettings.resolution === 'string' && initialSettings.resolution) {
      setResolution(initialSettings.resolution);
    }
    if (typeof initialSettings.generate_audio === 'boolean') {
      setGenerateAudio(initialSettings.generate_audio);
    }
  }, [initialSettings, presetKey]);

  // Auto-select first enabled model when model is missing
  useEffect(() => {
    if (initialModel) return;
    if (!videoModels.length) return;
    if (!selectedModel) {
      const firstEnabled = videoModels.find((m) => m.enabled);
      if (firstEnabled) setSelectedModel(firstEnabled.id);
    }
  }, [videoModels, selectedModel, initialModel]);

  // Reload per-user takes when auth user changes
  useEffect(() => {
    if (!userKey) {
      setTakes([]);
      setSelectedTakeId(null);
      return;
    }
    const loaded = loadVideoTakes(userKey);
    setTakes(loaded);
    const active = [...loaded].reverse().find((t) => isActiveStatus(t.status));
    setSelectedTakeId(active ? active.id : null);
  }, [userKey]);

  const currentModel = useMemo(
    () => videoModels.find((m) => m.id === selectedModel) || null,
    [videoModels, selectedModel],
  );
  const hasEnabledModel = Boolean(currentModel && currentModel.enabled);

  const videoSpec = useMemo(
    () => getVideoModelSpec(selectedModel, currentModel?.input_modes, currentModel?.capabilities),
    [selectedModel, currentModel],
  );

  // Clamp parameters when switching models
  useEffect(() => {
    setSeconds((prev) => Math.min(videoSpec.maxSeconds, Math.max(videoSpec.minSeconds, prev)));
    setResolution((prev) =>
      videoSpec.resolutions.includes(prev) ? prev : videoSpec.defaultResolution,
    );
    setVideoAspect((prev) =>
      videoSpec.aspectRatios.includes(prev) ? prev : videoSpec.defaultAspectRatio,
    );
  }, [videoSpec]);

  // Persist draft edits
  useEffect(() => {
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
  }, [selectedModel, prompt, seconds, resolution, videoAspect, generateAudio, uploads]);

  // Cleanup preview/video blob URLs on unmount
  useEffect(() => {
    return () => {
      if (videoBlobUrlRef.current) {
        URL.revokeObjectURL(videoBlobUrlRef.current);
        videoBlobUrlRef.current = null;
      }
      if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  // Track mobile virtual keyboard via visualViewport so sticky Generate stays visible
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      setKeyboardOpen(window.innerHeight - vv.height > 120);
    };
    onResize();
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  // Live cost estimate
  useEffect(() => {
    if (!hasEnabledModel || !selectedModel) {
      setEstimate(null);
      setEstimating(false);
      setEstimateError(false);
      return;
    }
    setEstimate(null);
    setEstimateError(false);
    setEstimating(true);
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      estimateVideoJob(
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
        .then((res) => {
          if (ctrl.signal.aborted) return;
          if (!res || res.valid === false || res.enabled === false || res.cost_credits == null) {
            setEstimate(null);
            setEstimateError(true);
          } else {
            setEstimate(res);
            setEstimateError(false);
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setEstimate(null);
            setEstimateError(true);
          }
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setEstimating(false);
        });
    }, 280);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [hasEnabledModel, selectedModel, seconds, resolution, videoAspect, generateAudio, videoSpec.supportsAudio, token, estimateTick]);

  const mutateTakes = useCallback((updater: (prev: VideoTake[]) => VideoTake[]) => {
    setTakes((prev) => {
      const next = updater(prev).slice(-MAX_TAKES);
      if (userKeyRef.current) saveVideoTakes(userKeyRef.current, next);
      return next;
    });
  }, []);

  const selectedTake = useMemo(
    () => (selectedTakeId ? takes.find((t) => t.id === selectedTakeId) || null : null),
    [takes, selectedTakeId],
  );

  // Elapsed timer tick for active displayed take
  useEffect(() => {
    if (!selectedTake || !isActiveStatus(selectedTake.status)) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [selectedTake?.id, selectedTake?.status]);

  // Fetch video blob when selected take is done
  useEffect(() => {
    if (videoBlobUrlRef.current) {
      URL.revokeObjectURL(videoBlobUrlRef.current);
      videoBlobUrlRef.current = null;
    }
    setVideoUrl(null);
    setMediaError(null);

    if (!selectedTake || selectedTake.status !== 'done' || !token) {
      setMediaLoading(false);
      return;
    }

    const ctrl = new AbortController();
    setMediaLoading(true);
    fetchAuthedMediaBlob('video', selectedTake.id, token, ctrl.signal)
      .then(({ url }) => {
        if (ctrl.signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        videoBlobUrlRef.current = url;
        setVideoUrl(url);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setMediaError(err instanceof ApiError ? err.message : 'Could not load video.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setMediaLoading(false);
      });

    return () => {
      ctrl.abort();
    };
  }, [selectedTake?.id, selectedTake?.status, token, mediaRetryTick]);

  // Polling hook shared with Image Studio
  const activeTakeIdsKey = useMemo(
    () =>
      takes
        .filter((t) => isActiveStatus(t.status))
        .map((t) => t.id)
        .join(','),
    [takes],
  );

  const { pollErrors, registerJob, stopJob, retryJob } = useStudioPolling({
    token,
    activeIdsKey: activeTakeIdsKey,
    resetKey: userKey,
    fetchJob: (id, tok) => getVideoJob(id, tok),
    onJobData: (id, job) => {
      const prevTake = takesRef.current.find((t) => t.id === id);
      const finishedNow =
        prevTake && isActiveStatus(prevTake.status) && (job.status === 'done' || job.status === 'failed');

      mutateTakes((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: job.status,
                cost: job.cost ?? t.cost,
                refunded_credits: job.refunded_credits ?? t.refunded_credits ?? null,
                video_key: job.video_key ?? t.video_key ?? null,
                errorMessage: job.status === 'failed' ? 'This video could not be created.' : null,
              }
            : t,
        ),
      );

      if (finishedNow) onWalletUpdated();
    },
  });

  // File upload handler (tap, drag-drop, paste)
  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!files.length || videoSpec.maxImages <= 0) return;
      if (!token) {
        onRequireAuth('Sign in to upload reference images.');
        return;
      }
      const remaining = videoSpec.maxImages - uploads.length;
      if (remaining <= 0) {
        setActionError(`This model accepts up to ${videoSpec.maxImages} reference image${videoSpec.maxImages === 1 ? '' : 's'}.`);
        return;
      }
      const accepted = files.filter((f) => f.type.startsWith('image/')).slice(0, remaining);
      if (!accepted.length) {
        setActionError('Choose an image file (JPG, PNG, or WebP).');
        return;
      }

      setActionError(null);
      for (const file of accepted) {
        setUploadingPct(1);
        try {
          const uploaded = await uploadMediaFile(file, token, (pct) => setUploadingPct(pct));
          const previewUrl = URL.createObjectURL(file);
          setUploads((prev) =>
            [
              ...prev,
              {
                key: uploaded.key,
                name: file.name || 'reference.png',
                kind: 'image' as const,
                mime: uploaded.mime || file.type,
                previewUrl,
              },
            ].slice(0, videoSpec.maxImages),
          );
        } catch (err) {
          setActionError(err instanceof ApiError ? err.message : 'Upload failed.');
          break;
        } finally {
          setUploadingPct(null);
        }
      }
    },
    [token, uploads.length, videoSpec.maxImages, onRequireAuth],
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    void uploadFiles(list);
  };

  const handleRemoveUpload = (key: string) => {
    setUploads((prev) => {
      const target = prev.find((u) => u.key === key);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((u) => u.key !== key);
    });
  };

  const handlePromptPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (videoSpec.maxImages <= 0) return;
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData.items || [])) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void uploadFiles(files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (videoSpec.maxImages <= 0) return;
    if (Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
      setDragActive(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    setDragActive(false);
    if (videoSpec.maxImages <= 0) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      e.preventDefault();
      void uploadFiles(files);
    }
  };

  // Price label & balance comparison (strictly credit units; unknown !== low)
  const priceLabel = useMemo(() => {
    if (!estimate) return null;
    if (estimate.estimated_bdt != null) return `৳${estimate.estimated_bdt}`;
    return formatCreditsToBdt(estimate.cost_credits, estimate.credits_per_bdt ?? creditsPerBdt, 'cost');
  }, [estimate, creditsPerBdt]);

  const balanceLow =
    walletBalance !== null &&
    estimate !== null &&
    estimate.cost_credits !== null &&
    Number.isFinite(estimate.cost_credits) &&
    walletBalance < estimate.cost_credits;

  const isUploading = uploadingPct !== null;
  const trimmedPrompt = prompt.trim();

  const submitState = useMemo(
    () =>
      computeGenerateButtonState({
        hasEnabledModel,
        isUploading,
        submitting,
        hasPrompt: Boolean(trimmedPrompt),
        isSignedIn: Boolean(token),
        estimating,
        estimateReady: !estimateError && Boolean(estimate),
        balanceLow,
        priceLabel,
      }),
    [hasEnabledModel, isUploading, submitting, trimmedPrompt, token, estimating, estimateError, estimate, balanceLow, priceLabel],
  );

  const submitVideo = useCallback(async () => {
    if (!token || !hasEnabledModel || !trimmedPrompt) return;
    setActionError(null);
    setSubmitting(true);

    const imageKeys = uploads
      .filter((u) => u.kind === 'image')
      .map((u) => u.key)
      .slice(0, videoSpec.maxImages);

    const body: Record<string, unknown> = {
      model: selectedModel,
      prompt: trimmedPrompt,
      seconds,
      resolution,
      aspect_ratio: videoAspect,
      ...(videoSpec.supportsAudio ? { generate_audio: generateAudio } : {}),
      ...(imageKeys.length > 0 ? { images: imageKeys } : {}),
    };

    const payloadKey = JSON.stringify(body);
    let idemKey: string;
    if (idemRef.current && idemRef.current.payload === payloadKey) {
      idemKey = idemRef.current.key;
    } else {
      idemKey = generateIdempotencyKey('vid');
      idemRef.current = { payload: payloadKey, key: idemKey };
    }

    try {
      const res = await createVideoJob(body, token, idemKey);
      idemRef.current = null;

      cacheJobPrompt(userKeyRef.current, res.id, {
        prompt: trimmedPrompt,
        model: selectedModel,
        aspectRatio: videoAspect,
        settings: {
          seconds,
          resolution,
          ...(videoSpec.supportsAudio ? { generate_audio: generateAudio } : {}),
        },
      });

      const createdAt = Date.now();
      const newTake: VideoTake = {
        id: res.id,
        createdAt,
        status: 'queued',
        model: selectedModel,
        prompt: trimmedPrompt,
        seconds,
        resolution,
        aspect_ratio: videoAspect,
        generate_audio: generateAudio,
        uploads: uploads.map((u) => ({ ...u, previewUrl: '' })),
        cost: res.cost ?? estimate?.cost_credits ?? null,
        refunded_credits: null,
        video_key: null,
        errorMessage: null,
      };

      registerJob(res.id);
      mutateTakes((prev) => [...prev, newTake]);
      setSelectedTakeId(res.id);
      setNowMs(createdAt);

      const snippet = sliceGraphemes(trimmedPrompt, 60);
      if (snippet) {
        if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
        setFlyingPrompt({ id: createdAt, text: snippet });
        flyTimerRef.current = window.setTimeout(() => setFlyingPrompt(null), 650);
      }

      onWalletUpdated();
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        idemRef.current = null;
      }
      setActionError(err instanceof ApiError ? err.message : 'Could not start video. Try again.');
    } finally {
      setSubmitting(false);
    }
  }, [
    token,
    hasEnabledModel,
    trimmedPrompt,
    uploads,
    videoSpec.maxImages,
    videoSpec.supportsAudio,
    selectedModel,
    seconds,
    resolution,
    videoAspect,
    generateAudio,
    estimate?.cost_credits,
    registerJob,
    mutateTakes,
    onWalletUpdated,
  ]);

  const executePrimaryAction = useCallback(() => {
    if (submitState.disabled) return;
    if (submitState.action === 'picker') {
      setPickerOpen(true);
    } else if (submitState.action === 'auth') {
      onRequireAuth('Sign in to generate videos.');
    } else if (submitState.action === 'retry-price') {
      setEstimateTick((n) => n + 1);
    } else if (submitState.action === 'wallet') {
      onOpenWallet();
    } else if (submitState.action === 'submit') {
      void submitVideo();
    }
  }, [submitState, onRequireAuth, onOpenWallet, submitVideo]);

  const handleCancelTake = async () => {
    if (!selectedTake || !token || !isActiveStatus(selectedTake.status)) return;
    setCanceling(true);
    setActionError(null);
    try {
      await cancelVideoJob(selectedTake.id, token);
      stopJob(selectedTake.id);
      try {
        const latest = await getVideoJob(selectedTake.id, token);
        mutateTakes((prev) =>
          prev.map((t) =>
            t.id === selectedTake.id
              ? {
                  ...t,
                  status: latest.status,
                  refunded_credits: latest.refunded_credits ?? t.refunded_credits ?? null,
                  errorMessage: latest.status === 'failed' ? 'Video canceled.' : null,
                }
              : t,
          ),
        );
      } catch {
        mutateTakes((prev) =>
          prev.map((t) =>
            t.id === selectedTake.id ? { ...t, status: 'failed', errorMessage: 'Video canceled.' } : t,
          ),
        );
      }
      onWalletUpdated();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not cancel video.');
    } finally {
      setCanceling(false);
    }
  };

  const handleSelectTake = (take: VideoTake) => {
    setSelectedTakeId(take.id);
    setActionError(null);
    if (take.model) setSelectedModel(take.model);
    setPrompt(take.prompt);
    setSeconds(take.seconds);
    setResolution(take.resolution);
    setVideoAspect(take.aspect_ratio);
    setGenerateAudio(take.generate_audio);
    setUploads(take.uploads.map((u) => ({ ...u, previewUrl: '' })));
  };

  // Global keyboard shortcuts: `/` focuses prompt, `Ctrl/Cmd+Enter` runs primary Generate action
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pickerOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        executePrimaryAction();
        return;
      }

      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean(target?.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          promptRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executePrimaryAction, pickerOpen]);

  const durationOptions = useMemo(() => {
    const set = new Set<number>();
    for (const d of DURATION_PRESETS) {
      if (d >= videoSpec.minSeconds && d <= videoSpec.maxSeconds) set.add(d);
    }
    set.add(videoSpec.defaultSeconds);
    if (seconds >= videoSpec.minSeconds && seconds <= videoSpec.maxSeconds) set.add(seconds);
    return Array.from(set).sort((a, b) => a - b);
  }, [videoSpec.minSeconds, videoSpec.maxSeconds, videoSpec.defaultSeconds, seconds]);

  const filteredModels = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return videoModels;
    return videoModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.family.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q),
    );
  }, [videoModels, pickerQuery]);

  const activeFrameRatio = selectedTake?.aspect_ratio || videoAspect;
  const selectedTakePollError = selectedTake ? Boolean(pollErrors[selectedTake.id]) : false;

  const refundText = useMemo(() => {
    if (!selectedTake || selectedTake.status !== 'failed') return null;
    const refunded = selectedTake.refunded_credits;
    if (typeof refunded !== 'number' || refunded <= 0) return null;
    const bdt = formatCreditsToBdt(refunded, creditsPerBdt, 'balance');
    return bdt
      ? `Refunded ${bdt}`
      : `Refunded ${formatCreditNumber(refunded, creditsPerBdt, 'balance')} credits`;
  }, [selectedTake, creditsPerBdt]);

  return (
    <section
      className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-4 pb-28 pt-5 md:pb-12 md:pt-7"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 1. Model button */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="studio-btn-secondary inline-flex h-11 max-w-full items-center gap-2.5 px-4 text-[14px] cursor-pointer"
        >
          <Clapperboard className="h-[18px] w-[18px] shrink-0 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
          <span className="truncate font-medium text-[var(--ink)]">
            {currentModel ? currentModel.name : 'Choose a model'}
          </span>
          {currentModel && !currentModel.enabled && (
            <span className="shrink-0 text-[12px] text-[var(--warn)]">Unavailable</span>
          )}
        </button>

        {selectedTake && (
          <button
            type="button"
            onClick={() => setSelectedTakeId(null)}
            className="text-[13px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            New frame
          </button>
        )}
      </div>

      {/* 2. Frame */}
      <StudioFrame
        aspectRatio={activeFrameRatio}
        maxHeightCss="60dvh"
        selectedTake={selectedTake}
        pollError={selectedTakePollError}
        nowMs={nowMs}
        canceling={canceling}
        refundText={refundText}
        retryDisabled={submitState.disabled}
        flyingPrompt={flyingPrompt}
        failedFallbackMessage="This video could not be created."
        onCancel={() => void handleCancelTake()}
        onRetryPoll={retryJob}
        onTryAgain={executePrimaryAction}
        doneContent={
          <>
            {mediaLoading && (
              <div className="flex h-full w-full items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
              </div>
            )}
            {!mediaLoading && mediaError && (
              <div className="flex h-full w-full items-center justify-center p-4">
                <ErrorState
                  message={mediaError}
                  onRetry={() => {
                    setMediaError(null);
                    setMediaRetryTick((n) => n + 1);
                  }}
                />
              </div>
            )}
            {!mediaLoading && videoUrl && selectedTake && (
              <>
                <video
                  key={selectedTake.id}
                  src={videoUrl}
                  controls
                  playsInline
                  className="video-frame-reveal h-full w-full object-contain"
                />
                <a
                  href={videoUrl}
                  download={`boooqd-${selectedTake.id}.mp4`}
                  aria-label="Download video"
                  className="studio-btn-secondary absolute right-3 top-3 inline-flex h-10 items-center gap-2 px-3.5 text-[13px]"
                >
                  <Download className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Download</span>
                </a>
              </>
            )}
          </>
        }
      />

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* 3. Prompt textarea + reference upload beside it */}
      <div
        className={`flex items-stretch gap-2.5 rounded-[var(--radius-panel)] transition-colors ${
          dragActive ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="video-prompt-input" className="sr-only">
            Video prompt
          </label>
          <textarea
            id="video-prompt-input"
            ref={promptRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onPaste={handlePromptPaste}
            rows={3}
            placeholder="Describe the scene, camera motion, and light…"
            className="studio-input min-h-[88px] w-full resize-none px-4 py-3 text-[15px] leading-relaxed"
          />
        </div>

        {videoSpec.maxImages > 0 && (
          <div className="flex shrink-0 flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple={videoSpec.maxImages > 1}
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || uploads.length >= videoSpec.maxImages}
              aria-label="Upload reference image"
              className="studio-btn-secondary flex h-full min-h-[88px] w-[76px] flex-col items-center justify-center gap-1.5 px-2 text-[12px] text-[var(--muted)] cursor-pointer disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={1.5} aria-hidden="true" />
                  <span className="font-mono tabular-nums">{uploadingPct}%</span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    {uploads.length}/{videoSpec.maxImages}
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {uploads.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {uploads.map((ref) => (
            <div
              key={ref.key}
              className="relative flex h-14 items-center gap-2 overflow-hidden rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-elevated)] pl-2 pr-1"
            >
              {ref.previewUrl ? (
                <img
                  src={ref.previewUrl}
                  alt={ref.name}
                  className="h-10 w-10 rounded-[6px] object-cover"
                />
              ) : (
                <ImagePlus className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span className="max-w-[120px] truncate text-[12px] text-[var(--ink-secondary)]">
                {ref.name}
              </span>
              <button
                type="button"
                onClick={() => handleRemoveUpload(ref.key)}
                aria-label={`Remove ${ref.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 4. Chips */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {durationOptions.map((sec) => (
            <button
              key={sec}
              type="button"
              data-selected={seconds === sec}
              onClick={() => setSeconds(sec)}
              className="studio-chip font-mono tabular-nums"
            >
              {sec}s
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {videoSpec.aspectRatios.map((ratio) => (
            <button
              key={ratio}
              type="button"
              data-selected={videoAspect === ratio}
              onClick={() => setVideoAspect(ratio)}
              className="studio-chip font-mono tabular-nums"
            >
              {ratio}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {videoSpec.resolutions.map((res) => (
            <button
              key={res}
              type="button"
              data-selected={resolution === res}
              onClick={() => setResolution(res)}
              className="studio-chip font-mono tabular-nums"
            >
              {res}
            </button>
          ))}

          {videoSpec.supportsAudio && (
            <button
              type="button"
              data-selected={generateAudio}
              onClick={() => setGenerateAudio((prev) => !prev)}
              aria-pressed={generateAudio}
              className="studio-chip gap-1.5"
            >
              {generateAudio ? (
                <Volume2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>Audio</span>
            </button>
          )}
        </div>
      </div>

      {/* 5. Generate button */}
      <div
        className={`sticky z-20 transition-[bottom] duration-150 md:static ${
          keyboardOpen
            ? 'bottom-3'
            : 'bottom-[calc(88px+env(safe-area-inset-bottom))]'
        }`}
      >
        <GenerateButton
          state={submitState}
          loading={submitting || estimating || isUploading}
          onClick={executePrimaryAction}
        />
      </div>

      {/* 6. Takes strip */}
      <TakesStrip
        takes={takes}
        selectedId={selectedTakeId}
        onSelect={handleSelectTake}
      />

      {/* Full-Screen Model Picker Dialog */}
      <StudioDialog
        open={pickerOpen}
        title="Choose a video model"
        subtitle="Select an engine for this frame"
        badge={<Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.5} />}
        onClose={() => setPickerOpen(false)}
      >
        <div className="space-y-4">
          {videoModels.length > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--muted)]" strokeWidth={1.5} />
              <input
                type="search"
                autoFocus
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search video models…"
                className="studio-input h-12 w-full pl-11 pr-4 text-[15px]"
              />
            </div>
          )}

          {filteredModels.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-[var(--muted)]">
              No matching models.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredModels.map((model) => {
                const isSelected = model.id === selectedModel;
                return (
                  <button
                    key={model.id}
                    type="button"
                    disabled={!model.enabled}
                    onClick={() => {
                      setSelectedModel(model.id);
                      setPickerOpen(false);
                      setPickerQuery('');
                    }}
                    data-selected={isSelected}
                    className={`studio-card flex min-h-[60px] items-center justify-between gap-3 p-4 text-left ${
                      model.enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-[var(--ink)]">
                        {model.name}
                      </p>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {model.enabled ? model.family : `${model.family} · Unavailable`}
                      </p>
                    </div>
                    {isSelected && (
                      <Check className="h-[18px] w-[18px] shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </StudioDialog>
    </section>
  );
}
