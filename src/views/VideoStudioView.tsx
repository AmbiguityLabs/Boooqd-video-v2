import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Clapperboard,
  Download,
  ImagePlus,
  Loader2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AmbientBackdrop } from '../components/AmbientBackdrop';
import { ModelLogo } from '../components/ModelLogo';
import { buildVideoModelListItems, ModelList } from '../components/ModelList';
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
import { getDurationPresets, getVideoModelSpec } from '../lib/schema';
import {
  cacheJobPrompt,
  loadVideoDraft,
  loadVideoTakes,
  saveVideoDraft,
  saveVideoTakes,
  type VideoTake,
} from '../lib/storage';
import { SCREEN_ART } from '../lib/studioAssets';
import type { EstimateResult, UploadedRef, VideoModelSummary } from '../types/studio';

type InlineControlKey = 'duration' | 'ratio' | 'resolution' | null;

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

  const [openInline, setOpenInline] = useState<InlineControlKey>(null);

  // Global keyboard shortcuts: `/` focuses prompt, `Ctrl/Cmd+Enter` runs primary Generate action, `Esc` closes inline bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pickerOpen) return;

      if (e.key === 'Escape' && openInline) {
        e.preventDefault();
        setOpenInline(null);
        return;
      }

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
  }, [executePrimaryAction, pickerOpen, openInline]);

  const durationOptions = useMemo(() => {
    const set = new Set<number>(getDurationPresets(videoSpec));
    set.add(videoSpec.defaultSeconds);
    if (seconds >= videoSpec.minSeconds && seconds <= videoSpec.maxSeconds) set.add(seconds);
    return Array.from(set).sort((a, b) => a - b);
  }, [videoSpec, seconds]);

  const modelListItems = useMemo(() => {
    const all = buildVideoModelListItems(videoModels);
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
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

  const toggleInline = (key: Exclude<InlineControlKey, null>) => {
    setOpenInline((prev) => (prev === key ? null : key));
  };

  const enabledStripModels = useMemo(
    () => videoModels.filter((m) => m.enabled).slice(0, 12),
    [videoModels],
  );

  return (
    <section
      className="relative mx-auto flex min-h-[calc(100dvh-var(--header-h)-62px-env(safe-area-inset-bottom))] w-full max-w-[1600px] flex-col px-3 pb-[calc(72px+env(safe-area-inset-bottom))] pt-3 md:min-h-[calc(100dvh-var(--header-h))] md:px-5 md:pb-6 md:pt-4 lg:px-6"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <AmbientBackdrop
        src={SCREEN_ART.videoStudio.src}
        position={SCREEN_ART.videoStudio.position}
        variant="studio"
        opacityClass="opacity-35"
      />
      <h1 className="sr-only">Video studio</h1>

      {/* Higgsfield-style live horizontal video model strip (real API models + official PNG logos) */}
      <div className="relative z-10 mb-3 flex shrink-0 items-center gap-2 border-b border-[var(--line)] pb-2.5">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {enabledStripModels.map((m) => {
            const active = m.id === selectedModel;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModel(m.id)}
                className={`inline-flex h-8 shrink-0 items-center gap-2 rounded-[7px] px-2.5 text-[12.5px] whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--surface-elevated)] font-semibold text-[var(--ink)] ring-1 ring-[var(--accent-border)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
                }`}
              >
                <ModelLogo modelId={m.id} modelName={m.name} kind="video" size={14} />
                <span>{m.name}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="studio-btn-secondary inline-flex h-8 shrink-0 items-center gap-1 px-2.5 text-[12px] cursor-pointer"
        >
          <span>All models</span>
          <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>

      {/* Main layout: Mobile stacked (stage above controls) | Desktop 2-column Higgsfield workbench */}
      <div className="relative z-10 grid flex-1 grid-cols-1 gap-3 lg:grid-cols-[316px_1fr] lg:items-stretch lg:gap-4">
        {/* Controls Rail (Left on desktop, below stage on mobile) */}
        <aside className="order-2 flex flex-col gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--surface)]/95 p-3.5 backdrop-blur-md lg:order-1">
          {/* Active model banner (matches Higgsfield left rail top card) */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--surface-elevated)] px-3 py-2.5 text-left transition-colors hover:border-[var(--line-strong)] cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--line)] bg-[var(--bg)]">
                <ModelLogo
                  modelId={selectedModel}
                  modelName={currentModel?.name}
                  kind="video"
                  size={18}
                />
              </span>
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--accent)]">
                  Model
                </p>
                <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                  {currentModel ? currentModel.name : 'Choose a model'}
                </p>
              </div>
            </div>
            <span className="shrink-0 text-[12px] font-medium text-[var(--muted)]">
              Change
            </span>
          </button>

          {/* Reference / start-end frames dropzone (only for models supporting images) */}
          {videoSpec.maxImages > 0 && (
            <div className="space-y-2">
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
                aria-label="Add frame"
                className={`flex min-h-[76px] w-full flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed bg-[var(--surface-subtle)] px-3 py-3 text-center transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                  dragActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line-strong)] hover:border-[var(--accent-border)]'
                }`}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                    <span className="font-mono text-[12px] tabular-nums text-[var(--ink)]">
                      Uploading {uploadingPct}%
                    </span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
                    <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                      Add start / end frame
                    </span>
                  </>
                )}
              </button>

              {uploads.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {uploads.map((ref, idx) => {
                    const frameLabel =
                      videoSpec.maxImages === 2
                        ? idx === 0
                          ? 'Start'
                          : 'End'
                        : String(idx + 1);
                    return (
                      <div
                        key={ref.key}
                        className="flex h-11 items-center gap-2 overflow-hidden rounded-[8px] border border-[var(--line)] bg-[var(--surface-elevated)] pl-1.5 pr-0.5"
                      >
                        {ref.previewUrl ? (
                          <img
                            src={ref.previewUrl}
                            alt={`${frameLabel} frame`}
                            className="h-8 w-8 rounded-none object-cover"
                          />
                        ) : (
                          <ImagePlus className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                        )}
                        <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                          {frameLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveUpload(ref.key)}
                          aria-label={`Remove ${frameLabel} frame`}
                          className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Prompt input card */}
          <div className="space-y-1.5">
            <label
              htmlFor="video-prompt-input"
              className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--muted)]"
            >
              Prompt
            </label>
            <textarea
              id="video-prompt-input"
              ref={promptRef}
              dir="auto"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onPaste={handlePromptPaste}
              rows={3}
              placeholder="Describe the scene, camera motion, and light…"
              className="studio-input min-h-[96px] w-full resize-none bg-[var(--surface-elevated)] px-3 py-2.5 text-[13.5px] leading-relaxed"
            />
          </div>

          {/* Inline options wrap grid (opens directly above 2x2 parameter tiles) */}
          {openInline && (
            <div
              role="group"
              aria-label={
                openInline === 'duration'
                  ? 'Select duration'
                  : openInline === 'ratio'
                    ? 'Select aspect ratio'
                    : 'Select resolution'
              }
              className="flex flex-wrap gap-1.5 rounded-[10px] border border-[var(--line-strong)] bg-[var(--bg)] p-2.5"
            >
              {openInline === 'duration' &&
                durationOptions.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    data-selected={seconds === sec}
                    onClick={() => {
                      setSeconds(sec);
                      setOpenInline(null);
                    }}
                    className="studio-chip font-mono tabular-nums cursor-pointer"
                  >
                    {sec}s
                  </button>
                ))}

              {openInline === 'ratio' &&
                videoSpec.aspectRatios.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    data-selected={videoAspect === ratio}
                    onClick={() => {
                      setVideoAspect(ratio);
                      setOpenInline(null);
                    }}
                    className="studio-chip font-mono tabular-nums cursor-pointer"
                  >
                    {ratio}
                  </button>
                ))}

              {openInline === 'resolution' &&
                videoSpec.resolutions.map((res) => (
                  <button
                    key={res}
                    type="button"
                    data-selected={resolution === res}
                    onClick={() => {
                      setResolution(res);
                      setOpenInline(null);
                    }}
                    className="studio-chip font-mono tabular-nums cursor-pointer"
                  >
                    {res}
                  </button>
                ))}
            </div>
          )}

          {/* Higgsfield 2x2 parameter tile grid */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-expanded={openInline === 'duration'}
              onClick={() => toggleInline('duration')}
              className={`flex flex-col items-start rounded-[10px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                openInline === 'duration'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
              }`}
            >
              <span className="text-[11px] text-[var(--muted)]">Duration</span>
              <span className="mt-0.5 flex w-full items-center justify-between font-mono text-[13px] font-semibold tabular-nums text-[var(--ink)]">
                <span>{seconds}s</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              aria-expanded={openInline === 'ratio'}
              onClick={() => toggleInline('ratio')}
              className={`flex flex-col items-start rounded-[10px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                openInline === 'ratio'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
              }`}
            >
              <span className="text-[11px] text-[var(--muted)]">Aspect Ratio</span>
              <span className="mt-0.5 flex w-full items-center justify-between font-mono text-[13px] font-semibold tabular-nums text-[var(--ink)]">
                <span>{videoAspect}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              aria-expanded={openInline === 'resolution'}
              onClick={() => toggleInline('resolution')}
              className={`flex flex-col items-start rounded-[10px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                openInline === 'resolution'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
              } ${videoSpec.supportsAudio ? '' : 'col-span-2'}`}
            >
              <span className="text-[11px] text-[var(--muted)]">Quality</span>
              <span className="mt-0.5 flex w-full items-center justify-between font-mono text-[13px] font-semibold tabular-nums text-[var(--ink)]">
                <span>{resolution}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </span>
            </button>

            {videoSpec.supportsAudio && (
              <button
                type="button"
                onClick={() => setGenerateAudio((prev) => !prev)}
                aria-pressed={generateAudio}
                className={`flex flex-col items-start rounded-[10px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                  generateAudio
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
                }`}
              >
                <span className="text-[11px] text-[var(--muted)]">Audio</span>
                <span className="mt-0.5 flex w-full items-center justify-between text-[13px] font-semibold text-[var(--ink)]">
                  <span>{generateAudio ? 'On' : 'Off'}</span>
                  {generateAudio ? (
                    <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
                  )}
                </span>
              </button>
            )}
          </div>

          {actionError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[8px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-[12.5px] text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Electric Acid-Lime Generate CTA */}
          <div className={`mt-auto pt-1 ${keyboardOpen ? '' : 'short-h-sticky-bar'}`}>
            <GenerateButton
              state={submitState}
              loading={submitting || estimating || isUploading}
              onClick={executePrimaryAction}
            />
          </div>
        </aside>

        {/* Right Stage Canvas (Top on mobile) */}
        <div className="order-1 flex min-h-[260px] flex-col gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--bg)]/70 p-3 sm:min-h-[360px] lg:order-2 lg:min-h-[520px] lg:p-4">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold uppercase tracking-[0.03em] text-[var(--ink)]">
                {currentModel ? currentModel.name : 'Video workspace'}
              </p>
              <p className="text-[11.5px] text-[var(--muted)]">
                {activeFrameRatio} · {seconds}s · {resolution}
              </p>
            </div>
            {selectedTake && (
              <button
                type="button"
                onClick={() => setSelectedTakeId(null)}
                className="studio-btn-secondary h-8 px-3 text-[12px] cursor-pointer"
              >
                New frame
              </button>
            )}
          </div>

          <StudioFrame
            kind="video"
            aspectRatio={activeFrameRatio}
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
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" strokeWidth={1.7} aria-hidden="true" />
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
                      className="video-frame-reveal h-full w-full bg-[var(--bg)] object-contain"
                    />
                    <a
                      href={videoUrl}
                      download={`boooqd-${selectedTake.id}.mp4`}
                      aria-label="Download video"
                      className="studio-btn-secondary absolute right-3 top-3 inline-flex h-9 items-center gap-1.5 px-3 text-[12.5px]"
                    >
                      <Download className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      <span>Download</span>
                    </a>
                  </>
                )}
              </>
            }
          />

          <div className="shrink-0">
            <TakesStrip
              takes={takes}
              selectedId={selectedTakeId}
              onSelect={handleSelectTake}
            />
          </div>
        </div>
      </div>

      {/* Full-Screen Model Picker Dialog using shared ModelList */}
      <StudioDialog
        open={pickerOpen}
        title="Choose a video model"
        badge={<Clapperboard className="h-4 w-4" strokeWidth={1.6} />}
        fullBleed
        onClose={() => setPickerOpen(false)}
      >
        <ModelList
          items={modelListItems}
          selectedId={selectedModel}
          query={pickerQuery}
          onQueryChange={setPickerQuery}
          searchPlaceholder="Search video models…"
          onSelect={(item) => {
            setSelectedModel(item.id);
            setPickerOpen(false);
            setPickerQuery('');
          }}
        />
      </StudioDialog>
    </section>
  );
}
