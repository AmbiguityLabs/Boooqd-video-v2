import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clapperboard,
  Download,
  History,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Maximize2,
  Plus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { ModelLogo } from '../components/ModelLogo';
import { buildVideoModelListItems, ModelList } from '../components/ModelList';
import { ErrorState } from '../components/States';
import { aspectRatioToCss } from '../lib/aspect';
import { FullScreenPromptEditor } from '../components/studio/FullScreenPromptEditor';
import { GenerateButton } from '../components/studio/GenerateButton';
import { ModelSlideRail } from '../components/studio/ModelSlideRail';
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

  // Picker & full-screen prompt editor modals
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [promptEditorOpen, setPromptEditorOpen] = useState(false);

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

  const videoRailItems = useMemo(
    () =>
      enabledStripModels.map((m) => ({
        id: m.id,
        name: m.name?.trim() || m.id,
        company: resolveModelLogo(m.id, m.name)?.company,
      })),
    [enabledStripModels],
  );

  const activeLogoInfo = resolveModelLogo(selectedModel, currentModel?.name);
  const videoPromptStarters = useMemo(
    () => CREATIVE_MOODS.filter((m) => m.kind === 'video').slice(0, 3),
    [],
  );

  const ratioCss = aspectRatioToCss(activeFrameRatio, '16 / 9');
  const isVerticalPreview = activeFrameRatio === '9:16' || activeFrameRatio === '3:4' || activeFrameRatio === '2:3' || activeFrameRatio === '4:5';

  return (
    <section
      className={`relative flex w-full flex-col overflow-hidden bg-transparent md:h-[calc(100dvh-var(--header-h))] ${
        keyboardOpen
          ? 'h-[calc(100dvh-var(--header-h))]'
          : 'h-[calc(100dvh-var(--header-h)-70px-env(safe-area-inset-bottom))]'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <h1 className="sr-only">Video studio</h1>

      {/* Hidden frame file input */}
      {videoSpec.maxImages > 0 && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple={videoSpec.maxImages > 1}
          onChange={handleFileInputChange}
          className="hidden"
        />
      )}

      {/* Top borderless Studio header bar */}
      <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 bg-black/30 px-3 py-1.5 sm:px-5">
        {/* Left: borderless icon-only Video / Image Studio switcher */}
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            aria-current="page"
            aria-label="Video studio"
            title="Video studio"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border-0 bg-transparent text-[var(--accent)] cursor-default"
          >
            <Clapperboard className="h-[18px] w-[18px]" strokeWidth={2.15} aria-hidden="true" />
          </button>
          {onOpenImage && (
            <button
              type="button"
              onClick={onOpenImage}
              aria-label="Image studio"
              title="Image studio"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border-0 bg-transparent text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
            >
              <ImageIcon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Right: borderless actions */}
        <div className="flex min-w-0 items-center gap-1.5">
          {selectedTake && (
            <button
              type="button"
              onClick={() => setSelectedTakeId(null)}
              aria-label="New clip"
              title="New clip"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border-0 bg-transparent text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent)] cursor-pointer"
            >
              <Plus className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            </button>
          )}

          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              aria-label="History"
              title="History"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border-0 bg-transparent text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
            >
              <History className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Sliding Video Model Rail — selected model stays pinned in primary spot */}
      <ModelSlideRail
        kind="video"
        items={videoRailItems}
        selectedId={selectedModel}
        onSelect={(id) => setSelectedModel(id)}
        onOpenPicker={() => setPickerOpen(true)}
      />

      {/* Main HeyGen centered preview canvas — independent scroll area so nothing slips under composer */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6 sm:py-5">
        <div
          className={`mx-auto flex w-full max-w-[1040px] flex-col gap-4 ${
            selectedTake ? 'h-full min-h-[260px]' : 'min-h-full justify-center'
          }`}
        >
        {!selectedTake ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-1 sm:gap-5 sm:py-3">
            {/* Borderless aspect-ratio-morphing ambient preview canvas */}
            <div
              className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[18px] border-0 bg-transparent transition-all duration-300 ${
                isVerticalPreview
                  ? 'min-h-[240px] max-w-[270px] sm:max-w-[300px]'
                  : 'min-h-[190px] max-w-[680px]'
              }`}
              style={{ aspectRatio: ratioCss }}
            >
              <img
                src={SCREEN_ART.videoStudio.src}
                alt={SCREEN_ART.videoStudio.alt}
                style={{ objectPosition: SCREEN_ART.videoStudio.position }}
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 [mask-image:radial-gradient(ellipse_78%_76%_at_50%_50%,black_45%,transparent_100%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_62%_at_50%_46%,rgba(215,255,0,0.09)_0%,rgba(10,10,11,0.5)_65%,transparent_100%)]"
              />

              <div className="relative z-10 flex w-full flex-col items-center gap-2.5 px-4 py-5 text-center sm:gap-3 sm:px-6 sm:py-6">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  aria-label="Choose video model"
                  title={currentModel ? currentModel.name : 'Choose model'}
                  className="flex shrink-0 items-center justify-center border-0 bg-transparent transition-transform duration-150 hover:scale-105 cursor-pointer"
                >
                  <ModelLogo
                    modelId={selectedModel}
                    modelName={currentModel?.name}
                    kind="video"
                    size={38}
                  />
                </button>
                <div className="max-w-full space-y-1">
                  <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                    {activeLogoInfo?.company || 'Video Studio'} · {activeFrameRatio}
                  </p>
                  <h2 className="break-words text-[18px] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)] sm:text-[24px]">
                    {currentModel ? currentModel.name : 'Create a video'}
                  </h2>
                  <p className="mx-auto max-w-[320px] text-[12px] text-[var(--ink-secondary)] sm:text-[12.5px]">
                    Describe your shot below{videoSpec.maxImages > 0 ? ' or attach a start frame' : ''}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 font-mono text-[11px] tabular-nums text-[var(--muted)]">
                  <span>{seconds}s</span>
                  <span aria-hidden="true">·</span>
                  <span>{resolution}</span>
                  {videoSpec.supportsAudio && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Audio {generateAudio ? 'On' : 'Off'}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Borderless quick tap-to-fill prompt starters */}
            {videoPromptStarters.length > 0 && (
              <div className="no-scrollbar flex w-full max-w-[720px] items-center gap-4 overflow-x-auto pb-0.5 sm:flex-wrap sm:justify-center sm:overflow-visible">
                {videoPromptStarters.map((mood) => (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => {
                      setPrompt(mood.prompt);
                      promptRef.current?.focus();
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 border-0 bg-transparent text-[12px] text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                    <span>{mood.title}</span>
                  </button>
                ))}
              </div>
            )}

            {takes.length > 0 && (
              <div className="w-full max-w-[760px] pt-1">
                <TakesStrip
                  takes={takes}
                  selectedId={selectedTakeId}
                  onSelect={handleSelectTake}
                />
              </div>
            )}
          </div>
        ) : (
          /* Active / done generation canvas */
          <div className="flex h-full min-h-[240px] flex-1 flex-col gap-3">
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
                        title="Download video"
                        className="absolute right-3 top-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border-0 bg-black/68 text-[var(--ink)] transition-colors hover:text-[var(--accent)]"
                      >
                        <Download className="h-[18px] w-[18px]" strokeWidth={1.85} aria-hidden="true" />
                      </a>
                    </>
                  )}
                </>
              }
            />

            <TakesStrip
              takes={takes}
              selectedId={selectedTakeId}
              onSelect={handleSelectTake}
            />
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mx-auto flex w-full max-w-[820px] items-center gap-2 rounded-[12px] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}
        </div>
      </div>

      {/* Borderless Bottom Prompt Composer */}
      <div
        className={`heygen-composer-borderless relative z-30 mx-auto mb-2.5 mt-1 w-[calc(100%-20px)] max-w-[820px] shrink-0 p-3 md:mb-4 md:p-3.5 ${
          dragActive ? 'bg-[var(--accent-soft)]' : ''
        }`}
      >
        <div className="flex flex-col gap-2.5">
          {/* Uploaded start / end frame chips */}
          {uploads.length > 0 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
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
                    className="flex h-10 shrink-0 items-center gap-1.5 overflow-hidden rounded-[9px] border-0 bg-white/[0.06] pl-1 pr-0.5"
                  >
                    {ref.previewUrl ? (
                      <img
                        src={ref.previewUrl}
                        alt={`${frameLabel} frame`}
                        className="h-8 w-8 rounded-[6px] object-cover"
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
                      className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Prompt area (tap to open full-screen editor) */}
          <div className="relative flex items-start gap-2">
            <label htmlFor="video-prompt-input" className="sr-only">
              Video prompt
            </label>
            <textarea
              id="video-prompt-input"
              ref={promptRef}
              dir="auto"
              readOnly
              value={prompt}
              onClick={() => setPromptEditorOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPromptEditorOpen(true);
                }
              }}
              onPaste={handlePromptPaste}
              rows={2}
              placeholder="Describe your video idea, camera motion, or scene…"
              className="min-h-[44px] max-h-[96px] w-full flex-1 resize-none overflow-y-auto bg-transparent px-1.5 py-1 text-[14px] leading-snug text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:outline-none cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setPromptEditorOpen(true)}
              aria-label="Open full-screen prompt editor"
              title="Expand prompt"
              className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border-0 bg-white/[0.05] text-[var(--muted)] transition-colors hover:bg-white/[0.11] hover:text-[var(--ink)] cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>

          {/* Bottom inline chip toolbar + Acid-Lime Generate CTA */}
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto pb-0.5 md:pb-0">
              {videoSpec.maxImages > 0 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || uploads.length >= videoSpec.maxImages}
                  aria-label="Add start or end frame"
                  title="Add frame"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer disabled:text-[var(--text-muted)]"
                >
                  {isUploading ? (
                    <span className="font-mono text-[10.5px] tabular-nums text-[var(--accent)]">
                      {uploadingPct}%
                    </span>
                  ) : (
                    <Plus className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              )}

              {/* Borderless Aspect Ratio trigger */}
              <button
                type="button"
                onClick={() => setOpenInline('ratio')}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border-0 bg-transparent px-2 font-mono text-[12px] tabular-nums text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>{videoAspect}</span>
                <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </button>

              {/* Borderless Duration trigger */}
              <button
                type="button"
                onClick={() => setOpenInline('duration')}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border-0 bg-transparent px-2 font-mono text-[12px] tabular-nums text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>{seconds}s</span>
                <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </button>

              {/* Borderless Quality trigger */}
              <button
                type="button"
                onClick={() => setOpenInline('resolution')}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border-0 bg-transparent px-2 font-mono text-[12px] tabular-nums text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>{resolution}</span>
                <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </button>

              {/* Borderless Audio toggle icon button (only when model supports it) */}
              {videoSpec.supportsAudio && (
                <button
                  type="button"
                  onClick={() => setGenerateAudio((prev) => !prev)}
                  aria-pressed={generateAudio}
                  aria-label={generateAudio ? 'Audio on' : 'Muted'}
                  title={generateAudio ? 'Audio on' : 'Muted'}
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-0 bg-transparent transition-colors hover:bg-white/[0.06] cursor-pointer ${
                    generateAudio ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {generateAudio ? (
                    <Volume2 className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <div className="w-full shrink-0 md:w-auto md:min-w-[168px]">
              <GenerateButton
                state={submitState}
                loading={submitting || estimating || isUploading}
                onClick={executePrimaryAction}
              />
            </div>
          </div>
        </div>
      </div>

      {/* HeyGen-style Mobile Bottom Sheet: Model Picker */}
      <BottomSheet
        open={pickerOpen}
        title="Choose video model"
        subtitle={`${enabledStripModels.length} live video engines`}
        badge={<Clapperboard className="h-4 w-4" strokeWidth={1.7} />}
        flushBody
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
      </BottomSheet>

      {/* HeyGen-style Mobile Bottom Sheet: Ratio / Duration / Quality */}
      <BottomSheet
        open={Boolean(openInline)}
        title={
          openInline === 'duration'
            ? 'Duration'
            : openInline === 'ratio'
              ? 'Aspect ratio'
              : 'Video quality'
        }
        subtitle={currentModel ? currentModel.name : undefined}
        onClose={() => setOpenInline(null)}
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {openInline === 'duration' &&
            durationOptions.map((sec) => {
              const isSelected = seconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setSeconds(sec);
                    setOpenInline(null);
                  }}
                  className={`flex h-12 items-center justify-between rounded-[12px] px-4 font-mono text-[14px] tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-0 bg-white/[0.06] text-[var(--ink-secondary)] hover:bg-white/[0.11] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{sec}s</span>
                  {isSelected && <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
                </button>
              );
            })}

          {openInline === 'ratio' &&
            videoSpec.aspectRatios.map((ratio) => {
              const isSelected = videoAspect === ratio;
              return (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => {
                    setVideoAspect(ratio);
                    setOpenInline(null);
                  }}
                  className={`flex h-12 items-center justify-between rounded-[12px] px-4 font-mono text-[14px] tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-0 bg-white/[0.06] text-[var(--ink-secondary)] hover:bg-white/[0.11] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{ratio}</span>
                  {isSelected && <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
                </button>
              );
            })}

          {openInline === 'resolution' &&
            videoSpec.resolutions.map((res) => {
              const isSelected = resolution === res;
              return (
                <button
                  key={res}
                  type="button"
                  onClick={() => {
                    setResolution(res);
                    setOpenInline(null);
                  }}
                  className={`flex h-12 items-center justify-between rounded-[12px] px-4 font-mono text-[14px] tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-0 bg-white/[0.06] text-[var(--ink-secondary)] hover:bg-white/[0.11] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{res}</span>
                  {isSelected && <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
                </button>
              );
            })}
        </div>
      </BottomSheet>

      <FullScreenPromptEditor
        open={promptEditorOpen}
        kind="video"
        modelId={selectedModel}
        modelName={currentModel ? currentModel.name : 'Video Studio'}
        metaLabel={`${videoAspect} · ${seconds}s · ${resolution}${videoSpec.supportsAudio ? (generateAudio ? ' · Audio' : ' · Muted') : ''}`}
        prompt={prompt}
        placeholder="Describe your video idea, camera motion, or scene…"
        onChange={setPrompt}
        onPaste={handlePromptPaste}
        onClose={() => setPromptEditorOpen(false)}
        onGenerate={executePrimaryAction}
        generateState={submitState}
        generating={submitting || estimating || isUploading}
        uploads={uploads}
        maxUploads={videoSpec.maxImages}
        isUploading={isUploading}
        uploadingPct={uploadingPct}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onRemoveUpload={handleRemoveUpload}
        getUploadLabel={(_ref, idx) =>
          videoSpec.maxImages === 2 ? (idx === 0 ? 'Start' : 'End') : `Frame ${idx + 1}`
        }
      />
    </section>
  );
}
