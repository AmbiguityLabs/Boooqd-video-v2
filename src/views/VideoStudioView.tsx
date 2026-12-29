import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Download,
  History,
  ImagePlus,
  Loader2,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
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
import { resolveModelLogo } from '../lib/modelLogos';
import { getDurationPresets, getVideoModelSpec } from '../lib/schema';
import {
  cacheJobPrompt,
  loadVideoDraft,
  loadVideoTakes,
  saveVideoDraft,
  saveVideoTakes,
  type VideoTake,
} from '../lib/storage';
import { CREATIVE_MOODS, SCREEN_ART } from '../lib/studioAssets';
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
  onOpenLibrary?: () => void;
  onOpenImage?: () => void;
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
  onOpenLibrary,
  onOpenImage,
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
    () => videoModels.filter((m) => m.enabled),
    [videoModels],
  );

  const filteredStripModels = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return enabledStripModels.slice(0, 14);
    return enabledStripModels
      .filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
      .slice(0, 14);
  }, [enabledStripModels, pickerQuery]);

  const activeLogoInfo = resolveModelLogo(selectedModel, currentModel?.name);

  return (
    <section
      className="relative flex min-h-[calc(100dvh-var(--header-h)-58px-env(safe-area-inset-bottom))] w-full flex-col bg-[var(--bg)] md:min-h-[calc(100dvh-var(--header-h))]"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <h1 className="sr-only">Video studio</h1>

      {/* Mobile-only compact horizontal live model strip */}
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-2 lg:hidden">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {enabledStripModels.slice(0, 10).map((m) => {
            const active = m.id === selectedModel;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModel(m.id)}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--surface-elevated)] font-semibold text-[var(--ink)] ring-1 ring-[var(--accent-border)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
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
          className="studio-btn-secondary inline-flex h-8 shrink-0 items-center gap-1 rounded-[7px] px-2.5 text-[11.5px] cursor-pointer"
        >
          <span>All</span>
          <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      {/* Main Higgsfield-core edge-to-edge 2-column studio workbench */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[296px_1fr]">
        {/* Left Controls Rail (flush #111113 sidebar on desktop, below stage on mobile) */}
        <aside className="order-2 flex flex-col gap-3 border-t border-[var(--line)] bg-[var(--surface)] px-3.5 pb-[calc(76px+env(safe-area-inset-bottom))] pt-3 lg:order-1 lg:border-r lg:border-t-0 lg:px-3.5 lg:pb-4 lg:pt-2.5">
          {/* Rail top mode tabs (matches Higgsfield "Create Video | Edit Video" — wired to real Video / Image studios) */}
          <div className="hidden items-center gap-4 border-b border-[var(--line)] lg:flex">
            <button
              type="button"
              aria-current="page"
              className="relative py-2.5 text-[12.5px] font-semibold text-[var(--ink)] cursor-default"
            >
              <span>Create Video</span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--ink)]"
              />
            </button>
            {onOpenImage && (
              <button
                type="button"
                onClick={onOpenImage}
                className="py-2.5 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
              >
                Create Image
              </button>
            )}
          </div>

          {/* Model Visual Card (matches Higgsfield top thumbnail banner with Change button — sharp 0px!) */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="group relative flex h-[108px] w-full flex-col justify-end overflow-hidden rounded-none border border-[var(--line-strong)] bg-black p-3 text-left transition-colors hover:border-[var(--accent-border)] cursor-pointer"
          >
            <img
              src={SCREEN_ART.videoStudio.src}
              alt=""
              aria-hidden="true"
              style={{ objectPosition: SCREEN_ART.videoStudio.position }}
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(10,10,11,0.28)_0%,rgba(10,10,11,0.88)_100%)]"
            />
            <span className="absolute right-2.5 top-2.5 z-10 inline-flex h-6 items-center gap-1 rounded-[6px] border border-white/20 bg-black/65 px-2 text-[11px] font-semibold text-[var(--ink)] backdrop-blur-md group-hover:border-[var(--accent-border)] group-hover:text-[var(--accent)]">
              Change
            </span>
            <div className="relative z-10 flex items-center gap-2">
              <ModelLogo
                modelId={selectedModel}
                modelName={currentModel?.name}
                kind="video"
                size={18}
              />
              <div className="min-w-0">
                <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--accent)]">
                  {activeLogoInfo?.company || 'Video model'}
                </p>
                <p className="truncate text-[13px] font-bold text-[var(--ink)]">
                  {currentModel ? currentModel.name : 'Choose a model'}
                </p>
              </div>
            </div>
          </button>

          {/* Start / end frames dropzone (matches Higgsfield dashed reference box) */}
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
                className={`flex min-h-[82px] w-full flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed bg-[var(--surface-elevated)]/65 px-3 py-3 text-center transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                  dragActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-white/15 hover:border-white/30'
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
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-[var(--ink-secondary)]">
                      <ImagePlus className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="text-[12px] font-semibold text-[var(--ink)]">
                      Add start / end frame
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">
                      {videoSpec.maxImages > 1 ? `Up to ${videoSpec.maxImages} frames` : 'Optional image input'}
                    </span>
                  </>
                )}
              </button>

              {uploads.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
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
                        className="flex h-10 items-center gap-1.5 overflow-hidden rounded-[7px] border border-[var(--line)] bg-[var(--surface-elevated)] pl-1 pr-0.5"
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
                        <span className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                          {frameLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveUpload(ref.key)}
                          aria-label={`Remove ${frameLabel} frame`}
                          className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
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

          {/* Prompt box with bottom inline Audio chip when supported (matches Higgsfield rail prompt card) */}
          <div className="flex flex-col rounded-[10px] border border-[var(--line)] bg-[var(--surface-elevated)] p-2.5 focus-within:border-[var(--accent-border)]">
            <label
              htmlFor="video-prompt-input"
              className="mb-1 text-[11.5px] font-semibold text-[var(--ink)]"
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
              className="min-h-[84px] w-full resize-none bg-transparent text-[13px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {videoSpec.supportsAudio && (
              <div className="mt-2 flex items-center gap-1.5 border-t border-[var(--line)] pt-2">
                <button
                  type="button"
                  onClick={() => setGenerateAudio((prev) => !prev)}
                  aria-pressed={generateAudio}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    generateAudio
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                      : 'bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {generateAudio ? (
                    <Volume2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  )}
                  <span>Audio {generateAudio ? 'On' : 'Off'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Compact Model row (matches Higgsfield rail Model row above 2x2 tiles) */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--surface-elevated)] px-3 py-2 text-left transition-colors hover:border-[var(--line-strong)] cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-[10.5px] text-[var(--muted)]">Model</p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] font-semibold text-[var(--ink)]">
                <ModelLogo
                  modelId={selectedModel}
                  modelName={currentModel?.name}
                  kind="video"
                  size={14}
                />
                <span className="truncate">{currentModel ? currentModel.name : 'Choose model'}</span>
              </p>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
          </button>

          {/* Inline picker tray (opens right above 2x2 parameter tiles) */}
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
                    className="studio-chip h-8 min-h-[32px] font-mono text-[12px] tabular-nums cursor-pointer"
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
                    className="studio-chip h-8 min-h-[32px] font-mono text-[12px] tabular-nums cursor-pointer"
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
                    className="studio-chip h-8 min-h-[32px] font-mono text-[12px] tabular-nums cursor-pointer"
                  >
                    {res}
                  </button>
                ))}
            </div>
          )}

          {/* Higgsfield 2x2 parameter tile grid */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              aria-expanded={openInline === 'duration'}
              onClick={() => toggleInline('duration')}
              className={`flex flex-col items-start rounded-[9px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                openInline === 'duration'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
              }`}
            >
              <span className="text-[10.5px] text-[var(--muted)]">Duration</span>
              <span className="mt-0.5 flex w-full items-center justify-between font-mono text-[12.5px] font-semibold tabular-nums text-[var(--ink)]">
                <span>{seconds}s</span>
                <ChevronRight className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              aria-expanded={openInline === 'ratio'}
              onClick={() => toggleInline('ratio')}
              className={`flex flex-col items-start rounded-[9px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                openInline === 'ratio'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
              }`}
            >
              <span className="text-[10.5px] text-[var(--muted)]">Aspect Ratio</span>
              <span className="mt-0.5 flex w-full items-center justify-between font-mono text-[12.5px] font-semibold tabular-nums text-[var(--ink)]">
                <span>{videoAspect}</span>
                <ChevronRight className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              aria-expanded={openInline === 'resolution'}
              onClick={() => toggleInline('resolution')}
              className={`col-span-2 flex flex-col items-start rounded-[9px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                openInline === 'resolution'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)]'
              }`}
            >
              <span className="text-[10.5px] text-[var(--muted)]">Quality</span>
              <span className="mt-0.5 flex w-full items-center justify-between font-mono text-[12.5px] font-semibold tabular-nums text-[var(--ink)]">
                <span>{resolution}</span>
                <ChevronRight className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
              </span>
            </button>
          </div>

          {actionError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[8px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-[12px] text-[var(--danger)]"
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

        {/* Right Stage Canvas (pure #0A0A0B obsidian canvas) */}
        <div className="order-1 flex min-w-0 flex-1 flex-col bg-[var(--bg)] lg:order-2">
          {/* Desktop top stage bar: History link + Higgsfield horizontal model preset strip (12) */}
          <div className="hidden items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-2 lg:flex">
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-4 overflow-x-auto">
              {filteredStripModels.map((m) => {
                const active = m.id === selectedModel;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedModel(m.id)}
                    className={`relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap text-[12.5px] transition-colors cursor-pointer ${
                      active
                        ? 'font-semibold text-[var(--ink)]'
                        : 'font-medium text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <ModelLogo modelId={m.id} modelName={m.name} kind="video" size={14} />
                    <span>{m.name}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-[9px] h-[1.5px] bg-[var(--ink)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                <input
                  type="search"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Filter models…"
                  aria-label="Filter video models"
                  className="h-8 w-[150px] rounded-[7px] border border-[var(--line)] bg-[var(--surface)] pl-8 pr-2.5 text-[12px] text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-border)] focus:outline-none"
                />
              </div>
              {onOpenLibrary && (
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <History className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>History</span>
                </button>
              )}
            </div>
          </div>

          {/* Stage body */}
          <div className="flex flex-1 flex-col justify-center gap-5 px-3 py-4 sm:px-6 lg:px-8 lg:py-8">
            {!selectedTake ? (
              /* Faithful Higgsfield 01 idle centerpiece: MAKE VIDEOS IN ONE CLICK + 3-step sharp visual cards */
              <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 sm:gap-7">
                <div className="space-y-1.5">
                  <h2 className="text-[22px] font-extrabold uppercase leading-none tracking-[-0.025em] text-[var(--ink)] sm:text-[32px]">
                    Make videos in one click
                  </h2>
                  <p className="max-w-[560px] text-[13px] text-[var(--muted)] sm:text-[14px]">
                    Pick a live model, add an optional frame, describe your motion, and pay per generation in taka.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 sm:gap-4">
                  {/* Step 1 */}
                  <button
                    type="button"
                    onClick={() => (videoSpec.maxImages > 0 ? fileInputRef.current?.click() : promptRef.current?.focus())}
                    className="group flex flex-col text-left cursor-pointer"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)] transition-colors group-hover:border-[var(--accent-border)]">
                      <img
                        src={SCREEN_ART.videoStudio.src}
                        alt={SCREEN_ART.videoStudio.alt}
                        style={{ objectPosition: SCREEN_ART.videoStudio.position }}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-75 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 text-center">
                        <ImagePlus className="h-5 w-5 text-[var(--ink)]" strokeWidth={1.7} aria-hidden="true" />
                        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
                          {videoSpec.maxImages > 0 ? 'Add frame' : 'Write prompt'}
                        </span>
                      </div>
                    </div>
                    <p className="pt-2.5 text-[12.5px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
                      1. {videoSpec.maxImages > 0 ? 'Add image or prompt' : 'Describe your scene'}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                      Start from a frame or describe the shot directly.
                    </p>
                  </button>

                  {/* Step 2 */}
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="group flex flex-col text-left cursor-pointer"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)] transition-colors group-hover:border-[var(--accent-border)]">
                      <img
                        src={CREATIVE_MOODS[0].image}
                        alt={CREATIVE_MOODS[0].alt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-80 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                      <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 bg-black/65 px-2.5 py-2 backdrop-blur-md">
                        <ModelLogo modelId={selectedModel} modelName={currentModel?.name} kind="video" size={16} />
                        <span className="truncate text-[12px] font-semibold text-[var(--ink)]">
                          {currentModel ? currentModel.name : 'Choose model'}
                        </span>
                      </div>
                    </div>
                    <p className="pt-2.5 text-[12.5px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
                      2. Choose model
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                      Switch between {enabledStripModels.length || 'live'} enabled video engines.
                    </p>
                  </button>

                  {/* Step 3 */}
                  <button
                    type="button"
                    onClick={() => promptRef.current?.focus()}
                    className="group flex flex-col text-left cursor-pointer"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-none border border-[var(--line)] bg-[var(--surface)] transition-colors group-hover:border-[var(--accent-border)]">
                      <img
                        src={SCREEN_ART.homeHeroVideo.src}
                        alt={SCREEN_ART.homeHeroVideo.alt}
                        style={{ objectPosition: SCREEN_ART.homeHeroVideo.position }}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-85 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <div className="cinema-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
                      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between bg-black/65 px-2.5 py-1.5 backdrop-blur-md">
                        <span className="font-mono text-[11px] tabular-nums text-[var(--ink)]">
                          {activeFrameRatio} · {seconds}s
                        </span>
                        <span className="text-[11px] font-bold uppercase text-[var(--accent)]">
                          {resolution}
                        </span>
                      </div>
                    </div>
                    <p className="pt-2.5 text-[12.5px] font-bold uppercase tracking-[0.02em] text-[var(--ink)]">
                      3. Get video
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                      Generate in one tap and save straight to Library.
                    </p>
                  </button>
                </div>

                {takes.length > 0 && (
                  <div className="pt-2">
                    <TakesStrip
                      takes={takes}
                      selectedId={selectedTakeId}
                      onSelect={handleSelectTake}
                    />
                  </div>
                )}
              </div>
            ) : (
              /* Active / done generation stage */
              <div className="flex flex-1 flex-col gap-3">
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold uppercase tracking-[0.025em] text-[var(--ink)]">
                      {currentModel ? currentModel.name : 'Video output'}
                    </p>
                    <p className="font-mono text-[11.5px] tabular-nums text-[var(--muted)]">
                      {activeFrameRatio} · {seconds}s · {resolution}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTakeId(null)}
                    className="studio-btn-secondary h-8 rounded-[7px] px-3 text-[12px] cursor-pointer"
                  >
                    New clip
                  </button>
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
            )}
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
