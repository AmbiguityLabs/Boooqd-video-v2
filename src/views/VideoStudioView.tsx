import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clapperboard,
  Clock,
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
import { AspectGlyph } from '../components/studio/AspectGlyph';
import { FullScreenPromptEditor } from '../components/studio/FullScreenPromptEditor';
import { GenerateButton } from '../components/studio/GenerateButton';
import { RecentPromptsDrawer } from '../components/studio/RecentPromptsDrawer';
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
import { useI18n } from '../lib/i18n';
import {
  clearPromptDraft,
  clearRecentPrompts,
  computeProjectedBalance,
  loadPromptDraft,
  loadRecentPrompts,
  pushRecentPrompt,
  savePromptDraft,
  type RecentPromptEntry,
} from '../lib/studioConvenience';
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
  const { t } = useI18n();
  const userKey = user?.id || user?.email || '';

  const initialDraft = useMemo(() => loadVideoDraft(), []);
  const initialSelectedModel = initialModel || initialDraft.model;

  // Draft / composer state
  const [selectedModel, setSelectedModel] = useState<string>(initialSelectedModel);
  const [prompt, setPrompt] = useState<string>(() => {
    if (initialPrompt !== undefined && initialPrompt !== '') return initialPrompt;
    return loadPromptDraft('video', initialSelectedModel) || initialDraft.prompt;
  });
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

  // Picker, history & full-screen prompt editor modals
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [promptEditorOpen, setPromptEditorOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recentPrompts, setRecentPrompts] = useState<RecentPromptEntry[]>(() =>
    loadRecentPrompts('video'),
  );
  const [draftSaved, setDraftSaved] = useState(false);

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
  const draftModelRef = useRef<string>(initialSelectedModel);
  const lastSubmittedPromptRef = useRef<string | null>(null);
  const presetSkipDraftModelRef = useRef<string | null>(
    initialPrompt !== undefined && initialPrompt !== '' ? initialSelectedModel : null,
  );

  // Apply external presets when launched from Home / Search / Library
  useEffect(() => {
    if (initialPrompt !== undefined && initialPrompt !== '') {
      presetSkipDraftModelRef.current = initialModel || selectedModel;
      setPrompt(initialPrompt);
      lastSubmittedPromptRef.current = null;
    }
  }, [initialPrompt, presetKey]);

  useEffect(() => {
    if (initialAspectRatio) setVideoAspect(initialAspectRatio);
  }, [initialAspectRatio, presetKey]);

  useEffect(() => {
    if (initialModel) setSelectedModel(initialModel);
  }, [initialModel, presetKey]);

  // Restore saved prompt draft when switching models (unless overridden by an incoming preset)
  useEffect(() => {
    if (draftModelRef.current === selectedModel) return;
    draftModelRef.current = selectedModel;
    if (presetSkipDraftModelRef.current === selectedModel) {
      presetSkipDraftModelRef.current = null;
      return;
    }
    const saved = loadPromptDraft('video', selectedModel);
    setPrompt(saved);
    setDraftSaved(false);
    lastSubmittedPromptRef.current = null;
  }, [selectedModel]);

  // Auto-save prompt draft per model across reloads
  useEffect(() => {
    if (!selectedModel) return;
    if (lastSubmittedPromptRef.current !== null && prompt.trim() === lastSubmittedPromptRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      savePromptDraft('video', selectedModel, prompt);
      setDraftSaved(Boolean(prompt.trim()));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [selectedModel, prompt]);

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

  const projectedBalance = useMemo(
    () =>
      computeProjectedBalance(
        walletBalance,
        estimate?.cost_credits,
        estimate?.credits_per_bdt ?? creditsPerBdt,
      ),
    [walletBalance, estimate, creditsPerBdt],
  );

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

      const submittedModelName =
        videoModels.find((m) => m.id === selectedModel)?.name || selectedModel;
      clearPromptDraft('video', selectedModel);
      lastSubmittedPromptRef.current = trimmedPrompt;
      setDraftSaved(false);
      setRecentPrompts(
        pushRecentPrompt('video', {
          prompt: trimmedPrompt,
          modelId: selectedModel,
          modelName: submittedModelName,
        }),
      );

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
    videoModels,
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

  const activeLogoInfo = resolveModelLogo(selectedModel, currentModel?.name);
  const videoPromptPlaceholder = currentModel
    ? `Generate a video with ${currentModel.name}`
    : 'Generate a video';

  const ratioCss = aspectRatioToCss(activeFrameRatio, '16 / 9');
  const ratioParts = activeFrameRatio.split(':').map(Number);
  const ratioW = ratioParts.length === 2 && ratioParts[0] > 0 ? ratioParts[0] : 16;
  const ratioH = ratioParts.length === 2 && ratioParts[1] > 0 ? ratioParts[1] : 9;
  const tcDuration = `00:00:${String(Math.max(0, Math.round(seconds))).padStart(2, '0')}`;

  return (
    <section
      className={`relative flex w-full flex-col overflow-hidden bg-transparent lg:h-[calc(100dvh-var(--header-h))] ${
        keyboardOpen
          ? 'h-[calc(100dvh-var(--header-h))]'
          : 'h-[calc(100dvh-var(--header-h)-70px-env(safe-area-inset-bottom))]'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <h1 className="sr-only">Video studio</h1>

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

      {/* TOP CINEMA DECK BAR: Quiet mode tabs + centered Engine selector + actions */}
      <header className="slab-brushed-console relative z-20 flex h-[50px] shrink-0 items-center justify-between gap-3 border-b border-dotted border-white/14 px-3 sm:px-5 lg:px-6">
        <div className="flex shrink-0 items-center gap-4 sm:gap-5">
          <span className="relative inline-flex h-[50px] items-center gap-1.5 text-[13px] font-semibold text-[var(--ink)]">
            <Clapperboard className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
            <span>Video</span>
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
          </span>
          {onOpenImage && (
            <button
              type="button"
              onClick={onOpenImage}
              className="inline-flex h-[50px] items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
              <span>Image</span>
            </button>
          )}
        </div>

        {/* Centered pinned Engine selector */}
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          aria-label={`Selected video engine: ${currentModel?.name || 'Choose model'}. Tap to switch`}
          className="flex min-w-0 max-w-[260px] items-center gap-2 rounded-[8px] border border-dotted border-white/16 bg-black/45 px-2.5 py-1.5 transition-colors hover:border-[var(--accent-border)] hover:bg-black/65 cursor-pointer sm:max-w-[320px] sm:px-3"
        >
          <ModelLogo
            modelId={selectedModel}
            modelName={currentModel?.name}
            kind="video"
            size={18}
          />
          <span className="truncate text-[12.5px] font-semibold text-[var(--ink)]">
            {currentModel ? currentModel.name : 'Choose engine'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" />
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {selectedTake && (
            <button
              type="button"
              onClick={() => setSelectedTakeId(null)}
              aria-label="New clip"
              title="New clip"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] border border-dotted border-white/14 bg-black/35 px-3 text-[12px] font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer md:h-9 md:min-h-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline">New cut</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            aria-label={t('studio.recentPrompts')}
            title={t('studio.recentPrompts')}
            className="inline-flex h-10 items-center gap-1.5 rounded-[9px] border border-dotted border-white/14 bg-black/35 px-2.5 text-[12px] text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer md:h-9"
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            {recentPrompts.length > 0 && (
              <span className="font-mono text-[11px] tabular-nums">{recentPrompts.length}</span>
            )}
          </button>
          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              aria-label="History"
              title="History"
              className="bq-icon-btn h-10 w-10 rounded-[9px] text-[var(--muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer md:h-9 md:w-9"
            >
              <History className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* DOMINANT ANAMORPHIC SCREENING ROOM */}
      <div className="slab-slate-stage relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="mx-auto flex min-h-0 w-full max-w-[1320px] flex-1 flex-col gap-3 overflow-y-auto px-3 py-3 sm:px-6 sm:py-4 lg:py-5">
          {!selectedTake ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
              {/* Wide Cinema Screening Monitor */}
              <div className="studio-frame-stage w-full">
                <div
                  className="studio-frame-box relative flex max-h-full max-w-full flex-col justify-between overflow-hidden rounded-[6px] border border-dotted border-white/16 bg-[#060608] p-4 sm:p-6"
                  style={{
                    aspectRatio: ratioCss,
                    width: `min(100cqw, calc(100cqh * ${ratioW} / ${ratioH}))`,
                  }}
                >
                  <img
                    src={SCREEN_ART.videoStudio.src}
                    alt={SCREEN_ART.videoStudio.alt}
                    style={{ objectPosition: SCREEN_ART.videoStudio.position }}
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-52"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(6,6,8,0.52)_0%,rgba(6,6,8,0.18)_44%,rgba(6,6,8,0.90)_100%)]"
                  />

                  {/* Machined cinema frame ticks */}
                  <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 z-10 h-3 w-3 border-l border-t border-white/45" />
                  <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 z-10 h-3 w-3 border-r border-t border-white/45" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 h-3 w-3 border-b border-l border-white/45" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 h-3 w-3 border-b border-r border-white/45" />

                  {/* Top timecode & camera spec strip */}
                  <div className="relative z-10 flex items-center justify-between gap-3 font-mono text-[10.5px] tabular-nums tracking-[0.08em] text-[var(--ink-secondary)]">
                    <span className="truncate uppercase">{activeLogoInfo?.company || 'Screening Room'}</span>
                    <span className="shrink-0 text-[var(--accent)]">
                      00:00:00 → {tcDuration}
                    </span>
                  </div>

                  {/* Bottom director slate overlay with active model icon */}
                  <div className="relative z-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-black/62 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                        <ModelLogo
                          modelId={selectedModel}
                          modelName={currentModel?.name}
                          kind="video"
                          size={26}
                        />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate text-[17px] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)] sm:text-[22px]">
                          {videoPromptPlaceholder}
                        </h2>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--ink-secondary)]">
                      <span>{activeFrameRatio}</span>
                      <span aria-hidden="true">·</span>
                      <span>{seconds}s</span>
                      <span aria-hidden="true">·</span>
                      <span>{resolution}</span>
                      {videoSpec.supportsAudio && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{generateAudio ? 'Audio' : 'Muted'}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[220px] flex-1 flex-col">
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
                          className="slab-opaque-metal absolute right-3 top-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-dotted border-white/18 text-[var(--ink)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
                        >
                          <Download className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                        </a>
                      </>
                    )}
                  </>
                }
              />
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="mx-auto flex w-full max-w-[980px] items-center gap-2 rounded-[10px] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Horizontal Timeline Reel */}
          {takes.length > 0 && (
            <div className="w-full shrink-0 pt-0.5">
              <TakesStrip
                variant="reel"
                takes={takes}
                selectedId={selectedTakeId}
                onSelect={handleSelectTake}
              />
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM HORIZONTAL MULTI-BAY DIRECTOR'S DECK (Brushed Anodized Metal Slab) */}
      <div
        className={`slab-brushed-console relative z-30 shrink-0 border-t border-dotted border-white/16 px-3 pb-3 pt-2.5 sm:px-5 lg:px-6 lg:py-3.5 ${
          dragActive ? 'ring-1 ring-inset ring-[var(--accent)]' : ''
        }`}
      >
        <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-3 lg:flex-row lg:items-stretch lg:gap-4">
          {/* BAY 1 (Desktop only when model supports frames): Start / End Keyframe Slots */}
          {videoSpec.maxImages > 0 && (
            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              {Array.from({ length: Math.min(videoSpec.maxImages, 2) }).map((_, slotIdx) => {
                const ref = uploads[slotIdx];
                const slotLabel = videoSpec.maxImages === 2 ? (slotIdx === 0 ? 'Start' : 'End') : `Ref ${slotIdx + 1}`;
                return ref ? (
                  <div
                    key={ref.key}
                    className="relative h-[82px] w-[72px] shrink-0 overflow-hidden rounded-[8px] border border-dotted border-white/22 bg-black/50"
                  >
                    {ref.previewUrl ? (
                      <img src={ref.previewUrl} alt={`${slotLabel} frame`} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <ImagePlus className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                      </div>
                    )}
                    <span className="absolute bottom-0 inset-x-0 bg-black/80 py-0.5 text-center font-mono text-[11px] uppercase text-[var(--ink-secondary)]">
                      {slotLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveUpload(ref.key)}
                      aria-label={`Remove ${slotLabel} frame`}
                      className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-[4px] bg-black/80 text-[var(--ink)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    key={slotLabel}
                    type="button"
                    disabled={isUploading || uploads.length >= videoSpec.maxImages}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-[82px] w-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-[8px] border border-dotted border-white/18 bg-black/38 text-[var(--muted)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-45"
                  >
                    {isUploading ? (
                      <span className="font-mono text-[11px] tabular-nums text-[var(--accent)]">
                        {uploadingPct}%
                      </span>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                        <span className="font-mono text-[11px] uppercase tracking-[0.06em]">
                          {slotLabel}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* BAY 2: Shot Script Prompt Pad (tap opens FullScreenPromptEditor) */}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {/* Mobile uploaded frame chips */}
            {uploads.length > 0 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
                {uploads.map((ref, idx) => {
                  const frameLabel = videoSpec.maxImages === 2 ? (idx === 0 ? 'Start' : 'End') : `#${idx + 1}`;
                  return (
                    <div
                      key={ref.key}
                      className="flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] border border-dotted border-white/14 bg-black/45 pl-1 pr-0.5"
                    >
                      {ref.previewUrl ? (
                        <img src={ref.previewUrl} alt={`${frameLabel} frame`} className="h-7 w-7 rounded-[4px] object-cover" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                      )}
                      <span className="font-mono text-[10.5px] text-[var(--ink-secondary)]">{frameLabel}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveUpload(ref.key)}
                        aria-label={`Remove ${frameLabel} frame`}
                        className="flex h-7 w-7 items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <X className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="group relative flex h-full items-start rounded-[10px] border border-dotted border-white/16 bg-black/50 p-2.5 transition-colors hover:border-white/30 lg:p-3">
              <label htmlFor="video-prompt-input" className="sr-only">
                Video prompt
              </label>
              {prompt.length === 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-2.5 left-3 right-11 flex items-center gap-2.5 text-[14px] text-[var(--text-muted)]"
                >
                  <ModelLogo
                    modelId={selectedModel}
                    modelName={currentModel?.name}
                    kind="video"
                    size={20}
                  />
                  <span className="truncate">{videoPromptPlaceholder}</span>
                </div>
              )}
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
                placeholder=""
                className="min-h-[42px] max-h-[68px] w-full flex-1 resize-none bg-transparent pr-8 text-[14px] leading-snug text-[var(--ink)] focus:outline-none cursor-pointer lg:min-h-[58px] lg:max-h-[68px]"
              />
              <button
                type="button"
                onClick={() => setPromptEditorOpen(true)}
                aria-label="Open full-screen prompt editor"
                title="Expand prompt editor"
                className="absolute right-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-white/[0.06] text-[var(--muted)] transition-colors group-hover:text-[var(--ink)] hover:bg-white/[0.12] cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </button>
              {draftSaved && prompt.trim().length > 0 && (
                <span className="pointer-events-none absolute bottom-2 right-2.5 font-mono text-[11px] text-[var(--accent)]/80">
                  {t('studio.draftSaved')}
                </span>
              )}
            </div>
          </div>

          {/* BAY 3: Direct Camera & Runtime Controls + Render CTA */}
          <div className="flex shrink-0 flex-col gap-2.5 lg:w-[376px] lg:flex-row lg:items-stretch lg:gap-3">
            {/* Desktop compact stacked spec switches */}
            <div className="hidden flex-1 flex-col justify-between gap-1.5 lg:flex">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenInline('ratio')}
                  className="flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[7px] border border-dotted border-white/14 bg-black/42 px-2 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <AspectGlyph ratio={videoAspect} active />
                  <span>{videoAspect}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpenInline('duration')}
                  className="flex h-[38px] flex-1 items-center justify-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/42 px-2 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <span>{seconds}s</span>
                  <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenInline('resolution')}
                  className="flex h-[38px] flex-1 items-center justify-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/42 px-2 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <span>{resolution}</span>
                  <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
                </button>
                {videoSpec.supportsAudio && (
                  <button
                    type="button"
                    onClick={() => setGenerateAudio((prev) => !prev)}
                    aria-pressed={generateAudio}
                    className={`flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[7px] border border-dotted px-2 font-mono text-[11px] uppercase tracking-[0.04em] transition-colors cursor-pointer ${
                      generateAudio
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-white/14 bg-black/42 text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {generateAudio ? (
                      <Volume2 className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    )}
                    <span>{generateAudio ? 'Audio' : 'Mute'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Mobile horizontal chip strip */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
              {videoSpec.maxImages > 0 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || uploads.length >= videoSpec.maxImages}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 text-[12px] text-[var(--ink-secondary)] cursor-pointer disabled:opacity-45"
                >
                  {isUploading ? (
                    <span className="font-mono text-[10.5px] tabular-nums text-[var(--accent)]">
                      {uploadingPct}%
                    </span>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      <span>Frame{uploads.length > 0 ? ` (${uploads.length})` : ''}</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenInline('ratio')}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] cursor-pointer"
              >
                <AspectGlyph ratio={videoAspect} active />
                <span>{videoAspect}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpenInline('duration')}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] cursor-pointer"
              >
                <span>{seconds}s</span>
                <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpenInline('resolution')}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] cursor-pointer"
              >
                <span>{resolution}</span>
                <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
              </button>
              {videoSpec.supportsAudio && (
                <button
                  type="button"
                  onClick={() => setGenerateAudio((prev) => !prev)}
                  aria-pressed={generateAudio}
                  aria-label={generateAudio ? 'Audio on' : 'Muted'}
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-dotted cursor-pointer ${
                    generateAudio
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-white/14 bg-black/40 text-[var(--muted)]'
                  }`}
                >
                  {generateAudio ? (
                    <Volume2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <div className="flex w-full shrink-0 flex-col gap-1 lg:w-[164px]">
              <GenerateButton
                state={submitState}
                loading={submitting || estimating || isUploading}
                stacked
                className="lg:flex-1"
                onClick={executePrimaryAction}
              />
              {projectedBalance && (
                <div className="flex items-center justify-between gap-1 px-0.5 font-mono text-[11px] tabular-nums leading-tight">
                  <span className="truncate text-[var(--text-muted)]">
                    {projectedBalance.isShort ? t('studio.shortBy') : t('studio.afterBalance')}
                  </span>
                  <span
                    className={`shrink-0 ${
                      projectedBalance.isShort ? 'text-[var(--danger)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {projectedBalance.label}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sheet: Model Picker */}
      <BottomSheet
        open={pickerOpen}
        title="Choose video engine"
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
        placeholder={videoPromptPlaceholder}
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

      <RecentPromptsDrawer
        open={historyOpen}
        kind="video"
        items={recentPrompts}
        onSelect={(entry) => {
          lastSubmittedPromptRef.current = null;
          setPrompt(entry.prompt);
        }}
        onClear={() => {
          clearRecentPrompts('video');
          setRecentPrompts([]);
        }}
        onClose={() => setHistoryOpen(false)}
      />
    </section>
  );
}
