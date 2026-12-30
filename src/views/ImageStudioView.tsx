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
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { ModelLogo } from '../components/ModelLogo';
import { buildImageModelListItems, ModelList } from '../components/ModelList';
import { StudioDialog } from '../components/ShellChrome';
import { ErrorState, Skeleton } from '../components/States';
import { AspectGlyph } from '../components/studio/AspectGlyph';
import { FullScreenPromptEditor } from '../components/studio/FullScreenPromptEditor';
import { GenerateButton } from '../components/studio/GenerateButton';
import { RecentPromptsDrawer } from '../components/studio/RecentPromptsDrawer';
import { StudioFrame } from '../components/studio/StudioFrame';
import { TakesStrip } from '../components/studio/TakesStrip';
import { aspectRatioToCss } from '../lib/aspect';
import {
  computeGenerateButtonState,
  isActiveStatus,
  MAX_TAKES,
  sliceGraphemes,
} from '../components/studio/studioUtils';
import { useStudioPolling } from '../components/studio/useStudioPolling';
import {
  ApiError,
  cancelGeneration,
  createGeneration,
  estimateGeneration,
  fetchAuthedMediaBlob,
  fetchCatalogModelDetail,
  formatCreditNumber,
  formatCreditsToBdt,
  generateIdempotencyKey,
  getGeneration,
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
import {
  buildDefaultImageValues,
  formatModelName,
  getSchemaFieldType,
  humanizeFieldName,
  reconcileValuesForSchema,
} from '../lib/schema';
import {
  cacheJobPrompt,
  loadImageDraft,
  loadImageTakes,
  saveImageDraft,
  saveImageTakes,
  type ImageTake,
} from '../lib/storage';
import { resolveModelLogo } from '../lib/modelLogos';
import { SCREEN_ART } from '../lib/studioAssets';
import type {
  CatalogImageModel,
  EstimateResult,
  JsonSchema,
  JsonSchemaProperty,
  UploadedRef,
} from '../types/studio';

const COUNT_FIELD_KEYS = new Set(['n', 'num_images', 'count', 'output_count']);
const IMAGE_FIELD_KEYS = ['images', 'image_urls', 'reference_images', 'image'] as const;

interface ClassifiedSchema {
  aspectKey: string | null;
  aspectProp: JsonSchemaProperty | null;
  qualityKey: string | null;
  qualityProp: JsonSchemaProperty | null;
  resolutionKey: string | null;
  resolutionProp: JsonSchemaProperty | null;
  countKeys: string[];
  imageKey: (typeof IMAGE_FIELD_KEYS)[number] | null;
  imageMaxItems: number;
  settingsFields: { key: string; prop: JsonSchemaProperty; kind: 'enum' | 'boolean' | 'number' | 'integer' | 'string' }[];
  unrenderableRequired: string[];
  promptRequired: boolean;
}

function classifyImageSchema(schema: JsonSchema | null): ClassifiedSchema {
  const empty: ClassifiedSchema = {
    aspectKey: null,
    aspectProp: null,
    qualityKey: null,
    qualityProp: null,
    resolutionKey: null,
    resolutionProp: null,
    countKeys: [],
    imageKey: null,
    imageMaxItems: 0,
    settingsFields: [],
    unrenderableRequired: [],
    promptRequired: true,
  };
  if (!schema || !schema.properties) return empty;

  const props = schema.properties;
  const required = Array.isArray(schema.required) ? schema.required : [];

  const aspectKey = props.aspect_ratio && Array.isArray(props.aspect_ratio.enum)
    ? 'aspect_ratio'
    : props.ratio && Array.isArray(props.ratio.enum)
      ? 'ratio'
      : null;
  const aspectProp = aspectKey ? props[aspectKey] : null;

  const qualityKey = props.quality && Array.isArray(props.quality.enum) ? 'quality' : null;
  const qualityProp = qualityKey ? props[qualityKey] : null;

  const resolutionKey = props.resolution && Array.isArray(props.resolution.enum)
    ? 'resolution'
    : !props.resolution && props.size && Array.isArray(props.size.enum)
      ? 'size'
      : null;
  const resolutionProp = resolutionKey ? props[resolutionKey] : null;

  const countKeys = Object.keys(props).filter((k) => COUNT_FIELD_KEYS.has(k));

  let imageKey: (typeof IMAGE_FIELD_KEYS)[number] | null = null;
  let imageMaxItems = 0;
  for (const k of IMAGE_FIELD_KEYS) {
    if (props[k]) {
      imageKey = k;
      imageMaxItems = k === 'image' ? 1 : Math.max(1, props[k].maxItems ?? 1);
      break;
    }
  }

  const handled = new Set<string>([
    'model',
    'prompt',
    ...countKeys,
    ...(aspectKey ? [aspectKey] : []),
    ...(qualityKey ? [qualityKey] : []),
    ...(resolutionKey ? [resolutionKey] : []),
    ...(imageKey ? [imageKey] : []),
  ]);

  const settingsFields: ClassifiedSchema['settingsFields'] = [];
  const renderable = new Set<string>(['model', 'prompt', ...countKeys]);
  if (aspectKey) renderable.add(aspectKey);
  if (qualityKey) renderable.add(qualityKey);
  if (resolutionKey) renderable.add(resolutionKey);
  if (imageKey) renderable.add(imageKey);

  for (const [key, prop] of Object.entries(props)) {
    if (handled.has(key)) continue;
    if (Array.isArray(prop.enum) && prop.enum.length > 0) {
      settingsFields.push({ key, prop, kind: 'enum' });
      renderable.add(key);
      continue;
    }
    const type = getSchemaFieldType(prop);
    if (type === 'boolean') {
      settingsFields.push({ key, prop, kind: 'boolean' });
      renderable.add(key);
    } else if (type === 'integer') {
      settingsFields.push({ key, prop, kind: 'integer' });
      renderable.add(key);
    } else if (type === 'number') {
      settingsFields.push({ key, prop, kind: 'number' });
      renderable.add(key);
    } else if (type === 'string') {
      settingsFields.push({ key, prop, kind: 'string' });
      renderable.add(key);
    }
  }

  const unrenderableRequired = required.filter((k) => !renderable.has(k));

  return {
    aspectKey,
    aspectProp,
    qualityKey,
    qualityProp,
    resolutionKey,
    resolutionProp,
    countKeys,
    imageKey,
    imageMaxItems,
    settingsFields,
    unrenderableRequired,
    promptRequired: required.includes('prompt'),
  };
}

function buildStrictSchemaInput(
  schema: JsonSchema,
  classified: ClassifiedSchema,
  values: Record<string, unknown>,
  promptText: string,
  uploads: UploadedRef[],
): Record<string, unknown> {
  const props = schema.properties || {};
  const input: Record<string, unknown> = {};

  for (const [key, prop] of Object.entries(props)) {
    if (key === 'model') continue;
    if (key === 'prompt') {
      if (promptText || classified.promptRequired) input.prompt = promptText;
      continue;
    }
    if (COUNT_FIELD_KEYS.has(key)) {
      // Backend /api/v1/assets/:id serves only 1 authenticated image blob -> always send 1
      input[key] = 1;
      continue;
    }
    if (key === classified.imageKey) {
      const imageKeys = uploads
        .filter((u) => u.kind === 'image')
        .map((u) => u.key)
        .slice(0, classified.imageMaxItems);
      if (imageKeys.length > 0) {
        input[key] = key === 'image' ? imageKeys[0] : imageKeys;
      }
      continue;
    }
    const val = values[key];
    if (val === undefined || val === null || val === '') continue;
    const type = getSchemaFieldType(prop);
    if (type === 'integer' || type === 'number') {
      const n = Number(val);
      if (!Number.isFinite(n)) continue;
      if (type === 'integer' && !Number.isInteger(n)) continue;
      if (prop.minimum !== undefined && n < prop.minimum) continue;
      if (prop.maximum !== undefined && n > prop.maximum) continue;
      input[key] = n;
    } else if (type === 'boolean') {
      if (typeof val === 'boolean') input[key] = val;
    } else if (type === 'string' || Array.isArray(prop.enum)) {
      input[key] = val;
    }
  }

  return input;
}

interface ImageStudioViewProps {
  imageModels: CatalogImageModel[];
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
  onOpenVideo?: () => void;
}

export function ImageStudioView({
  imageModels,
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
  onOpenVideo,
}: ImageStudioViewProps) {
  const { user, token } = useAuth();
  const { t } = useI18n();
  const userKey = user?.id || user?.email || '';

  const initialDraft = useMemo(() => loadImageDraft(), []);
  const initialSelectedModel = initialModel || initialDraft.model;

  // Draft / composer state
  const [selectedModel, setSelectedModel] = useState<string>(initialSelectedModel);
  const [prompt, setPrompt] = useState<string>(() => {
    if (initialPrompt !== undefined && initialPrompt !== '') return initialPrompt;
    return loadPromptDraft('image', initialSelectedModel) || initialDraft.prompt;
  });
  const [values, setValues] = useState<Record<string, unknown>>(initialDraft.values);
  const [uploads, setUploads] = useState<UploadedRef[]>(initialDraft.uploads);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recentPrompts, setRecentPrompts] = useState<RecentPromptEntry[]>(() =>
    loadRecentPrompts('image'),
  );
  const [draftSaved, setDraftSaved] = useState(false);

  // Schema loading state
  const [schema, setSchema] = useState<JsonSchema | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [schemaRetryTick, setSchemaRetryTick] = useState(0);
  const [resetNote, setResetNote] = useState<string | null>(null);

  // Modals (all full-screen StudioDialog with focus trap)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [optionDialogKey, setOptionDialogKey] = useState<'aspect' | 'quality' | 'resolution' | 'extra' | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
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

  // Per-user takes (separate localStorage key from video)
  const [takes, setTakes] = useState<ImageTake[]>(() => (userKey ? loadImageTakes(userKey) : []));
  const [selectedTakeId, setSelectedTakeId] = useState<string | null>(() => {
    if (!userKey) return null;
    const saved = loadImageTakes(userKey);
    const active = [...saved].reverse().find((t) => isActiveStatus(t.status));
    return active ? active.id : null;
  });

  // Active image blob state
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/png');
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaRetryTick, setMediaRetryTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Magic moment
  const [flyingPrompt, setFlyingPrompt] = useState<{ id: number; text: string } | null>(null);
  const flyTimerRef = useRef<number | null>(null);

  // Mobile soft keyboard offset
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Refs
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageBlobRef = useRef<{ url: string; blob?: Blob } | null>(null);
  const idemRef = useRef<{ payload: string; key: string } | null>(null);
  const takesRef = useRef<ImageTake[]>(takes);
  takesRef.current = takes;
  const userKeyRef = useRef<string>(userKey);
  userKeyRef.current = userKey;
  const pendingAspectRef = useRef<string | null>(initialAspectRatio || null);
  const pendingSettingsRef = useRef<Record<string, unknown> | null>(
    initialSettings ? { ...initialSettings } : null,
  );
  const appliedPresetRef = useRef<string>('');
  const draftModelRef = useRef<string>(initialSelectedModel);
  const lastSubmittedPromptRef = useRef<string | null>(null);
  const presetSkipDraftModelRef = useRef<string | null>(
    initialPrompt !== undefined && initialPrompt !== '' ? initialSelectedModel : null,
  );

  // External presets
  useEffect(() => {
    if (initialPrompt !== undefined && initialPrompt !== '') {
      presetSkipDraftModelRef.current = initialModel || selectedModel;
      setPrompt(initialPrompt);
      lastSubmittedPromptRef.current = null;
    }
  }, [initialPrompt, presetKey]);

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
    const saved = loadPromptDraft('image', selectedModel);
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
      savePromptDraft('image', selectedModel, prompt);
      setDraftSaved(Boolean(prompt.trim()));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [selectedModel, prompt]);

  useEffect(() => {
    if (initialAspectRatio) pendingAspectRef.current = initialAspectRatio;
  }, [initialAspectRatio, presetKey]);

  useEffect(() => {
    if (!initialSettings) return;
    const marker = `${presetKey ?? 'init'}:${initialModel ?? ''}`;
    if (appliedPresetRef.current === marker) return;
    pendingSettingsRef.current = { ...initialSettings };
    if (schema && (!initialModel || selectedModel === initialModel)) {
      const reconciled = reconcileValuesForSchema(initialSettings, schema);
      const nextValues =
        Object.keys(reconciled.values).length > 0
          ? reconciled.values
          : buildDefaultImageValues(schema);
      const nextAspectKey = schema.properties?.aspect_ratio
        ? 'aspect_ratio'
        : schema.properties?.ratio
          ? 'ratio'
          : null;
      if (pendingAspectRef.current && nextAspectKey) {
        const allowed = schema.properties?.[nextAspectKey]?.enum;
        if (!Array.isArray(allowed) || allowed.includes(pendingAspectRef.current)) {
          nextValues[nextAspectKey] = pendingAspectRef.current;
        }
        pendingAspectRef.current = null;
      }
      pendingSettingsRef.current = null;
      appliedPresetRef.current = marker;
      setValues(nextValues);
    }
  }, [initialSettings, presetKey, initialModel, selectedModel, schema]);

  // Auto-select first enabled model when missing
  useEffect(() => {
    if (initialModel) return;
    if (!imageModels.length) return;
    if (!selectedModel) {
      const firstEnabled = imageModels.find((m) => m.enabled);
      if (firstEnabled) setSelectedModel(firstEnabled.id);
    }
  }, [imageModels, selectedModel, initialModel]);

  // Reload per-user takes on auth user change
  useEffect(() => {
    if (!userKey) {
      setTakes([]);
      setSelectedTakeId(null);
      return;
    }
    const loaded = loadImageTakes(userKey);
    setTakes(loaded);
    const active = [...loaded].reverse().find((t) => isActiveStatus(t.status));
    setSelectedTakeId(active ? active.id : null);
  }, [userKey]);

  const currentModel = useMemo(
    () => imageModels.find((m) => m.id === selectedModel) || null,
    [imageModels, selectedModel],
  );
  const hasEnabledModel = Boolean(currentModel && currentModel.enabled);

  // Fetch exact model input_schema
  useEffect(() => {
    if (!selectedModel) {
      setSchema(null);
      setSchemaLoading(false);
      setSchemaError(null);
      return;
    }

    const applyLoadedSchema = (nextSchema: JsonSchema | null) => {
      if (!nextSchema) {
        setSchema(null);
        setSchemaError('Model schema is unavailable.');
        return;
      }
      setSchema(nextSchema);
      setSchemaError(null);
      setValues((prev) => {
        const source = pendingSettingsRef.current ?? prev;
        pendingSettingsRef.current = null;
        const reconciled = reconcileValuesForSchema(source, nextSchema);
        const nextValues =
          Object.keys(reconciled.values).length > 0
            ? reconciled.values
            : buildDefaultImageValues(nextSchema);

        const nextAspectKey = nextSchema.properties?.aspect_ratio
          ? 'aspect_ratio'
          : nextSchema.properties?.ratio
            ? 'ratio'
            : null;
        if (pendingAspectRef.current && nextAspectKey) {
          const allowed = nextSchema.properties?.[nextAspectKey]?.enum;
          if (!Array.isArray(allowed) || allowed.includes(pendingAspectRef.current)) {
            nextValues[nextAspectKey] = pendingAspectRef.current;
          }
          pendingAspectRef.current = null;
        }

        const filteredResets = reconciled.resetFields.filter(
          (name) => name !== 'Count' && name !== 'Reference image' && name !== 'Reference images',
        );
        if (filteredResets.length > 0) {
          setResetNote(`Reset for this model: ${filteredResets.join(', ')}`);
        } else {
          setResetNote(null);
        }
        return nextValues;
      });
    };

    const cachedSchema = imageModels.find((m) => m.id === selectedModel)?.input_schema || null;
    if (cachedSchema && schemaRetryTick === 0) {
      setSchemaLoading(false);
      applyLoadedSchema(cachedSchema);
      return;
    }

    const ctrl = new AbortController();
    setSchema(null);
    setSchemaError(null);
    setSchemaLoading(true);
    fetchCatalogModelDetail('image', selectedModel, ctrl.signal)
      .then((detail) => {
        if (ctrl.signal.aborted) return;
        applyLoadedSchema(detail?.input_schema || null);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setSchema(null);
        setSchemaError(err instanceof ApiError ? err.message : 'Could not load model controls.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSchemaLoading(false);
      });

    return () => ctrl.abort();
  }, [selectedModel, imageModels, schemaRetryTick]);

  const classified = useMemo(() => classifyImageSchema(schema), [schema]);

  // Persist draft edits
  useEffect(() => {
    saveImageDraft({
      model: selectedModel,
      prompt,
      values,
      uploads,
    });
  }, [selectedModel, prompt, values, uploads]);

  // Auto-grow prompt textarea up to 4 lines
  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 112; // ~4 lines with padding
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [prompt]);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (imageBlobRef.current?.url) {
        URL.revokeObjectURL(imageBlobRef.current.url);
        imageBlobRef.current = null;
      }
      if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  // Track mobile virtual keyboard via visualViewport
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

  const activeAspect = useMemo(() => {
    if (classified.aspectKey) {
      const v = values[classified.aspectKey];
      if (typeof v === 'string' && v) return v;
      if (typeof classified.aspectProp?.default === 'string') return classified.aspectProp.default;
      if (Array.isArray(classified.aspectProp?.enum) && classified.aspectProp.enum.length > 0) {
        return String(classified.aspectProp.enum[0]);
      }
    }
    return '1:1';
  }, [classified.aspectKey, classified.aspectProp, values]);

  const unrenderableBlocked = classified.unrenderableRequired.length > 0;
  const schemaBlocked = schemaLoading || Boolean(schemaError) || !schema || unrenderableBlocked;

  // Live cost estimate strictly from schema fields
  const trimmedPrompt = prompt.trim();
  const estimateInputJson = useMemo(() => {
    if (!schema || !hasEnabledModel) return null;
    const input = buildStrictSchemaInput(
      schema,
      classified,
      values,
      trimmedPrompt || 'preview',
      uploads,
    );
    return JSON.stringify(input);
  }, [schema, hasEnabledModel, classified, values, trimmedPrompt, uploads]);

  useEffect(() => {
    if (!hasEnabledModel || !selectedModel || !estimateInputJson || schemaLoading || schemaError || unrenderableBlocked) {
      setEstimate(null);
      setEstimating(false);
      setEstimateError(false);
      return;
    }

    setEstimate(null);
    setEstimateError(false);
    setEstimating(true);
    const ctrl = new AbortController();
    const parsedInput = JSON.parse(estimateInputJson) as Record<string, unknown>;
    const timer = window.setTimeout(() => {
      estimateGeneration(
        { category: 'image', model: selectedModel, input: parsedInput },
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
  }, [hasEnabledModel, selectedModel, estimateInputJson, schemaLoading, schemaError, unrenderableBlocked, token, estimateTick]);

  const mutateTakes = useCallback((updater: (prev: ImageTake[]) => ImageTake[]) => {
    setTakes((prev) => {
      const next = updater(prev).slice(-MAX_TAKES);
      if (userKeyRef.current) saveImageTakes(userKeyRef.current, next);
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

  // Fetch authenticated image blob when selected take is done
  useEffect(() => {
    if (imageBlobRef.current?.url) {
      URL.revokeObjectURL(imageBlobRef.current.url);
      imageBlobRef.current = null;
    }
    setImageUrl(null);
    setMediaError(null);

    if (!selectedTake || selectedTake.status !== 'done' || !token) {
      setMediaLoading(false);
      return;
    }

    const ctrl = new AbortController();
    setMediaLoading(true);
    fetchAuthedMediaBlob('asset', selectedTake.id, token, ctrl.signal)
      .then(({ url, contentType }) => {
        if (ctrl.signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        imageBlobRef.current = { url };
        setImageMime(contentType || 'image/png');
        setImageUrl(url);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setMediaError(err instanceof ApiError ? err.message : 'Could not load image.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setMediaLoading(false);
      });

    return () => ctrl.abort();
  }, [selectedTake?.id, selectedTake?.status, token, mediaRetryTick]);

  // Shared polling hook using getGeneration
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
    fetchJob: (id, tok) => getGeneration(id, tok),
    onJobData: (id, gen) => {
      const prevTake = takesRef.current.find((t) => t.id === id);
      const finishedNow =
        prevTake && isActiveStatus(prevTake.status) && (gen.status === 'done' || gen.status === 'failed');

      mutateTakes((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: gen.status,
                cost: gen.cost ?? t.cost,
                refunded_credits: gen.refunded_credits ?? t.refunded_credits ?? null,
                has_asset: Boolean(gen.has_asset),
                errorMessage: gen.status === 'failed' ? 'This image could not be created.' : null,
              }
            : t,
        ),
      );

      if (finishedNow) onWalletUpdated();
    },
  });

  // Upload handlers (tap, drag-drop, paste)
  const canUploadRef = Boolean(classified.imageKey && classified.imageMaxItems > 0);

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!files.length || !canUploadRef) return;
      if (!token) {
        onRequireAuth('Sign in to upload reference images.');
        return;
      }
      const remaining = classified.imageMaxItems - uploads.length;
      if (remaining <= 0) {
        setActionError(
          `This model accepts up to ${classified.imageMaxItems} reference image${classified.imageMaxItems === 1 ? '' : 's'}.`,
        );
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
            ].slice(0, classified.imageMaxItems),
          );
        } catch (err) {
          setActionError(err instanceof ApiError ? err.message : 'Upload failed.');
          break;
        } finally {
          setUploadingPct(null);
        }
      }
    },
    [canUploadRef, token, classified.imageMaxItems, uploads.length, onRequireAuth],
  );

  const handleUseAsReference = useCallback(async () => {
    if (!imageUrl || !token || !canUploadRef || !selectedTake) return;
    setActionError(null);
    setUploadingPct(1);
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const ext = imageMime.includes('jpeg') || imageMime.includes('jpg')
        ? 'jpg'
        : imageMime.includes('webp')
          ? 'webp'
          : 'png';
      const file = new File([blob], `boooqd-${selectedTake.id.slice(0, 8)}.${ext}`, {
        type: blob.type || imageMime || 'image/png',
      });
      await uploadFiles([file]);
    } catch {
      setActionError('Could not reuse this image as a reference.');
      setUploadingPct(null);
    }
  }, [imageUrl, token, canUploadRef, selectedTake, imageMime, uploadFiles]);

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
    if (!canUploadRef) return;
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
    if (!canUploadRef) return;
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
    if (!canUploadRef) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      e.preventDefault();
      void uploadFiles(files);
    }
  };

  // Price & credit balance check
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
        blocked: schemaBlocked,
      }),
    [hasEnabledModel, isUploading, submitting, trimmedPrompt, token, estimating, estimateError, estimate, balanceLow, priceLabel, schemaBlocked],
  );

  const submitImage = useCallback(async () => {
    if (!token || !hasEnabledModel || !schema || !trimmedPrompt || schemaBlocked) return;
    setActionError(null);
    setSubmitting(true);

    const inputPayload = buildStrictSchemaInput(
      schema,
      classified,
      values,
      trimmedPrompt,
      uploads,
    );
    const body = { category: 'image' as const, model: selectedModel, input: inputPayload };
    const payloadKey = JSON.stringify(body);
    let idemKey: string;
    if (idemRef.current && idemRef.current.payload === payloadKey) {
      idemKey = idemRef.current.key;
    } else {
      idemKey = generateIdempotencyKey('img');
      idemRef.current = { payload: payloadKey, key: idemKey };
    }

    try {
      const gen = await createGeneration(body, token, idemKey);
      idemRef.current = null;

      cacheJobPrompt(userKeyRef.current, gen.id, {
        prompt: trimmedPrompt,
        model: selectedModel,
        aspectRatio: activeAspect,
        settings: values,
      });

      const submittedModelName = formatModelName(selectedModel);
      clearPromptDraft('image', selectedModel);
      lastSubmittedPromptRef.current = trimmedPrompt;
      setDraftSaved(false);
      setRecentPrompts(
        pushRecentPrompt('image', {
          prompt: trimmedPrompt,
          modelId: selectedModel,
          modelName: submittedModelName,
        }),
      );

      const createdAt = Date.now();
      const newTake: ImageTake = {
        id: gen.id,
        createdAt,
        status: gen.status || 'queued',
        model: selectedModel,
        prompt: trimmedPrompt,
        aspect_ratio: activeAspect,
        values: { ...values },
        uploads: uploads.map((u) => ({ ...u, previewUrl: '' })),
        cost: gen.cost ?? estimate?.cost_credits ?? null,
        refunded_credits: gen.refunded_credits ?? null,
        has_asset: Boolean(gen.has_asset),
        errorMessage: null,
      };

      registerJob(gen.id);
      mutateTakes((prev) => [...prev, newTake]);
      setSelectedTakeId(gen.id);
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
      setActionError(err instanceof ApiError ? err.message : 'Could not start image. Try again.');
    } finally {
      setSubmitting(false);
    }
  }, [
    token,
    hasEnabledModel,
    schema,
    trimmedPrompt,
    schemaBlocked,
    classified,
    values,
    uploads,
    selectedModel,
    activeAspect,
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
      onRequireAuth('Sign in to generate images.');
    } else if (submitState.action === 'retry-price') {
      setEstimateTick((n) => n + 1);
    } else if (submitState.action === 'wallet') {
      onOpenWallet();
    } else if (submitState.action === 'submit') {
      void submitImage();
    }
  }, [submitState, onRequireAuth, onOpenWallet, submitImage]);

  const handleCancelTake = async () => {
    if (!selectedTake || !token || !isActiveStatus(selectedTake.status)) return;
    setCanceling(true);
    setActionError(null);
    try {
      await cancelGeneration(selectedTake.id, token);
      stopJob(selectedTake.id);
      try {
        const latest = await getGeneration(selectedTake.id, token);
        mutateTakes((prev) =>
          prev.map((t) =>
            t.id === selectedTake.id
              ? {
                  ...t,
                  status: latest.status,
                  refunded_credits: latest.refunded_credits ?? t.refunded_credits ?? null,
                  errorMessage: latest.status === 'failed' ? 'Image canceled.' : null,
                }
              : t,
          ),
        );
      } catch {
        mutateTakes((prev) =>
          prev.map((t) =>
            t.id === selectedTake.id ? { ...t, status: 'failed', errorMessage: 'Image canceled.' } : t,
          ),
        );
      }
      onWalletUpdated();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not cancel image.');
    } finally {
      setCanceling(false);
    }
  };

  const handleSelectTake = (take: ImageTake) => {
    setSelectedTakeId(take.id);
    setActionError(null);
    if (take.model) setSelectedModel(take.model);
    setPrompt(take.prompt);
    setValues(take.values || {});
    setUploads(take.uploads.map((u) => ({ ...u, previewUrl: '' })));
  };

  // Global keyboard shortcuts: `/` focuses prompt, `Ctrl/Cmd+Enter` runs primary Generate action
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pickerOpen || settingsOpen || optionDialogKey || zoomOpen) return;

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
  }, [executePrimaryAction, pickerOpen, settingsOpen, optionDialogKey, zoomOpen]);

  const modelListItems = useMemo(() => {
    const all = buildImageModelListItems(imageModels);
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
    );
  }, [imageModels, pickerQuery]);

  const activeFrameRatio = selectedTake?.aspect_ratio || activeAspect;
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

  const singleExtraField =
    classified.settingsFields.length === 1 ? classified.settingsFields[0] : null;

  const currentOptionDialog = useMemo(() => {
    if (optionDialogKey === 'aspect' && classified.aspectKey && classified.aspectProp?.enum) {
      return {
        key: classified.aspectKey,
        title: 'Aspect ratio',
        options: classified.aspectProp.enum,
      };
    }
    if (optionDialogKey === 'quality' && classified.qualityKey && classified.qualityProp?.enum) {
      return {
        key: classified.qualityKey,
        title: 'Quality',
        options: classified.qualityProp.enum,
      };
    }
    if (optionDialogKey === 'resolution' && classified.resolutionKey && classified.resolutionProp?.enum) {
      return {
        key: classified.resolutionKey,
        title: humanizeFieldName(classified.resolutionKey),
        options: classified.resolutionProp.enum,
      };
    }
    if (
      optionDialogKey === 'extra' &&
      singleExtraField &&
      singleExtraField.kind === 'enum' &&
      Array.isArray(singleExtraField.prop.enum)
    ) {
      return {
        key: singleExtraField.key,
        title: singleExtraField.prop.title || humanizeFieldName(singleExtraField.key),
        options: singleExtraField.prop.enum,
      };
    }
    return null;
  }, [optionDialogKey, classified, singleExtraField]);

  const ignoredRefsNotice = !schemaLoading && schema && !canUploadRef && uploads.length > 0;
  const downloadExt = imageMime.includes('jpeg') || imageMime.includes('jpg')
    ? 'jpg'
    : imageMime.includes('webp')
      ? 'webp'
      : 'png';

  const [desktopPopoverOpen, setDesktopPopoverOpen] = useState(false);
  const popoverWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!desktopPopoverOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popoverWrapRef.current && !popoverWrapRef.current.contains(e.target as Node)) {
        setDesktopPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDesktopPopoverOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [desktopPopoverOpen]);

  const imageModelDisplayName = currentModel ? formatModelName(currentModel.id) : '';
  const imagePromptPlaceholder = imageModelDisplayName
    ? `Generate an image with ${imageModelDisplayName}`
    : 'Generate an image';
  const ratioCss = aspectRatioToCss(activeFrameRatio, '1 / 1');
  const activeLogoInfo = resolveModelLogo(selectedModel, imageModelDisplayName || undefined);
  const currentQualityLabel = classified.qualityKey
    ? String(values[classified.qualityKey] ?? classified.qualityProp?.default ?? classified.qualityProp?.enum?.[0] ?? '')
    : '';
  const currentResolutionLabel = classified.resolutionKey
    ? String(values[classified.resolutionKey] ?? classified.resolutionProp?.default ?? classified.resolutionProp?.enum?.[0] ?? '')
    : '';
  const formatSummary = [activeFrameRatio, currentQualityLabel, currentResolutionLabel].filter(Boolean).join(' · ');

  return (
    <section
      className={`relative flex w-full flex-col overflow-hidden bg-transparent lg:h-[calc(100dvh-var(--header-h))] lg:flex-row ${
        keyboardOpen
          ? 'h-[calc(100dvh-var(--header-h))]'
          : 'h-[calc(100dvh-var(--header-h)-70px-env(safe-area-inset-bottom))]'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <h1 className="sr-only">Image studio</h1>

      {canUploadRef && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple={classified.imageMaxItems > 1}
          onChange={handleFileInputChange}
          className="hidden"
        />
      )}

      {/* DESKTOP LEFT RAIL: Precision Brushed-Metal Darkroom Console */}
      <aside className="slab-brushed-console relative z-30 hidden w-[348px] shrink-0 flex-col border-r border-dotted border-white/14 lg:flex xl:w-[376px]">
        {/* Quiet top mode switch */}
        <div className="flex h-[50px] shrink-0 items-center justify-between border-b border-dotted border-white/12 px-5">
          <div className="flex items-center gap-5">
            <span className="relative inline-flex h-[50px] items-center gap-1.5 text-[13px] font-semibold text-[var(--ink)]">
              <ImageIcon className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
              <span>Image</span>
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
            </span>
            {onOpenVideo && (
              <button
                type="button"
                onClick={onOpenVideo}
                className="inline-flex h-[50px] items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
              >
                <Clapperboard className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
                <span>Video</span>
              </button>
            )}
          </div>
          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              aria-label="History"
              title="History"
              className="bq-icon-btn h-9 w-9 rounded-[9px] text-[var(--muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer"
            >
              <History className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Scrollable parameter deck */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* 1. Engine Selector */}
          <div ref={popoverWrapRef} className="relative space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
                Engine
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {imageModels.filter((m) => m.enabled).length} live
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDesktopPopoverOpen((v) => !v)}
              aria-expanded={desktopPopoverOpen}
              className="flex w-full items-center justify-between gap-3 rounded-[10px] border border-dotted border-white/16 bg-black/45 px-3.5 py-2.5 text-left transition-colors hover:border-white/30 hover:bg-black/60 cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-white/[0.06]">
                  <ModelLogo
                    modelId={selectedModel}
                    modelName={currentModel ? formatModelName(currentModel.id) : undefined}
                    kind="image"
                    size={20}
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold leading-tight text-[var(--ink)]">
                    {currentModel ? formatModelName(currentModel.id) : 'Select engine'}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[var(--muted)]">
                    {activeLogoInfo?.company || 'Image Studio'}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
                  desktopPopoverOpen ? 'rotate-180 text-[var(--ink)]' : ''
                }`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </button>

            {desktopPopoverOpen && (
              <div
                role="dialog"
                aria-label="Choose image model"
                className="popover-in slab-opaque-metal absolute left-0 right-0 top-[calc(100%+6px)] z-50 flex flex-col overflow-hidden rounded-[12px] border border-dotted border-white/18"
              >
                <div className="border-b border-dotted border-white/12 p-2.5">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      autoFocus
                      value={pickerQuery}
                      onChange={(e) => setPickerQuery(e.target.value)}
                      placeholder="Filter engines…"
                      aria-label="Search image models"
                      className="h-9 w-full rounded-[8px] border border-dotted border-white/12 bg-black/50 pl-9 pr-3 text-[13px] text-[var(--ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-border)] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-[300px] overflow-y-auto p-1.5">
                  {modelListItems.length === 0 ? (
                    <p className="px-3 py-8 text-center text-[12.5px] text-[var(--muted)]">
                      No models match &ldquo;{pickerQuery}&rdquo;.
                    </p>
                  ) : (
                    modelListItems.map((item) => {
                      const isSel = item.id === selectedModel;
                      const info = resolveModelLogo(item.id, item.name);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!item.enabled}
                          onClick={() => {
                            if (!item.enabled) return;
                            setSelectedModel(item.id);
                            setDesktopPopoverOpen(false);
                            setPickerQuery('');
                          }}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors ${
                            !item.enabled
                              ? 'cursor-not-allowed opacity-45'
                              : isSel
                                ? 'bg-[var(--accent-soft)] cursor-pointer'
                                : 'hover:bg-white/[0.06] cursor-pointer'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <ModelLogo modelId={item.id} modelName={item.name} kind="image" size={19} />
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                                {item.name}
                              </p>
                              <p className="truncate font-mono text-[10.5px] text-[var(--muted)]">
                                {[info?.company || 'Studio', item.priceRange].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                          </div>
                          {isSel && (
                            <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2.2} aria-hidden="true" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Prompt Well (opens FullScreenPromptEditor) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
                  Prompt
                </span>
                {draftSaved && prompt.trim().length > 0 && (
                  <span className="font-mono text-[11px] text-[var(--accent)]/85">
                    {t('studio.draftSaved')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  aria-label={t('studio.recentPrompts')}
                  title={t('studio.recentPrompts')}
                  className="inline-flex h-6 items-center gap-1 rounded-[6px] px-1.5 font-mono text-[11px] text-[var(--muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink)] cursor-pointer"
                >
                  <Clock className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  <span>{recentPrompts.length > 0 ? recentPrompts.length : ''}</span>
                </button>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {prompt.length > 0 ? `${prompt.length}` : 'Expand'}
                </span>
              </div>
            </div>
            <div className="group relative rounded-[10px] border border-dotted border-white/16 bg-black/48 p-3 transition-colors hover:border-white/30">
              <label htmlFor="image-prompt-desktop" className="sr-only">
                Image prompt
              </label>
              {prompt.length === 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 right-11 top-3 flex items-center gap-2.5 text-[13.5px] text-[var(--text-muted)]"
                >
                  <ModelLogo
                    modelId={selectedModel}
                    modelName={imageModelDisplayName || undefined}
                    kind="image"
                    size={19}
                  />
                  <span className="truncate">{imagePromptPlaceholder}</span>
                </div>
              )}
              <textarea
                id="image-prompt-desktop"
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
                rows={4}
                placeholder=""
                className="min-h-[96px] w-full resize-none bg-transparent pr-7 text-[13.5px] leading-relaxed text-[var(--ink)] focus:outline-none cursor-pointer"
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
            </div>
          </div>

          {/* 3. Reference Images */}
          {canUploadRef && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
                  Reference
                </span>
                <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                  {uploads.length}/{classified.imageMaxItems}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {uploads.map((ref) => (
                  <div
                    key={ref.key}
                    className="group relative h-14 w-14 overflow-hidden rounded-[6px] border border-dotted border-white/18 bg-black/50"
                  >
                    {ref.previewUrl ? (
                      <img src={ref.previewUrl} alt={ref.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <ImageIcon className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveUpload(ref.key)}
                      aria-label={`Remove ${ref.name}`}
                      className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-[4px] bg-black/80 text-[var(--ink)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ))}
                {uploads.length < classified.imageMaxItems && (
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-14 min-w-[76px] flex-1 items-center justify-center gap-1.5 rounded-[6px] border border-dotted border-white/18 bg-black/35 px-3 text-[12px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
                  >
                    {isUploading ? (
                      <span className="font-mono text-[11px] tabular-nums text-[var(--accent)]">
                        {uploadingPct}%
                      </span>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>Add image</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 4. Format (Aspect Ratio Visual Grid) */}
          {schemaLoading ? (
            <div className="space-y-3 pt-1">
              <Skeleton className="h-4 w-20 rounded" />
              <div className="grid grid-cols-4 gap-1.5">
                <Skeleton className="h-12 rounded-[6px]" />
                <Skeleton className="h-12 rounded-[6px]" />
                <Skeleton className="h-12 rounded-[6px]" />
                <Skeleton className="h-12 rounded-[6px]" />
              </div>
            </div>
          ) : (
            schema && (
              <>
                {classified.aspectKey && classified.aspectProp?.enum && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
                        Format
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-[var(--accent)]">
                        {activeAspect}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {classified.aspectProp.enum.map((opt) => {
                        const strVal = String(opt);
                        const isSel = String(values[classified.aspectKey!] ?? classified.aspectProp?.default ?? activeAspect) === strVal;
                        return (
                          <button
                            key={strVal}
                            type="button"
                            onClick={() => setValues((prev) => ({ ...prev, [classified.aspectKey!]: opt }))}
                            className={`flex flex-col items-center justify-center gap-1 rounded-[6px] py-2 font-mono text-[10.5px] tabular-nums transition-all cursor-pointer ${
                              isSel
                                ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border border-dotted border-white/10 bg-black/38 text-[var(--muted)] hover:border-white/25 hover:text-[var(--ink)]'
                            }`}
                          >
                            <AspectGlyph ratio={strVal} active={isSel} />
                            <span>{strVal}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {classified.qualityKey && classified.qualityProp?.enum && (
                  <div className="space-y-2">
                    <span className="block font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
                      Quality
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {classified.qualityProp.enum.map((opt) => {
                        const strVal = String(opt);
                        const isSel = String(values[classified.qualityKey!] ?? classified.qualityProp?.default ?? '') === strVal;
                        return (
                          <button
                            key={strVal}
                            type="button"
                            onClick={() => setValues((prev) => ({ ...prev, [classified.qualityKey!]: opt }))}
                            className={`min-h-[34px] truncate rounded-[6px] px-2 text-[12px] font-medium capitalize transition-colors cursor-pointer ${
                              isSel
                                ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border border-dotted border-white/10 bg-black/38 text-[var(--ink-secondary)] hover:border-white/25 hover:text-[var(--ink)]'
                            }`}
                          >
                            {strVal}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {classified.resolutionKey && classified.resolutionProp?.enum && (
                  <div className="space-y-2">
                    <span className="block font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
                      {humanizeFieldName(classified.resolutionKey)}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {classified.resolutionProp.enum.map((opt) => {
                        const strVal = String(opt);
                        const isSel = String(values[classified.resolutionKey!] ?? classified.resolutionProp?.default ?? '') === strVal;
                        return (
                          <button
                            key={strVal}
                            type="button"
                            onClick={() => setValues((prev) => ({ ...prev, [classified.resolutionKey!]: opt }))}
                            className={`min-h-[34px] rounded-[6px] px-3 font-mono text-[11.5px] tabular-nums transition-colors cursor-pointer ${
                              isSel
                                ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border border-dotted border-white/10 bg-black/38 text-[var(--ink-secondary)] hover:border-white/25 hover:text-[var(--ink)]'
                            }`}
                          >
                            {strVal}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {singleExtraField &&
                  (singleExtraField.kind === 'boolean' ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(values[singleExtraField.key] ?? singleExtraField.prop.default)}
                      onClick={() =>
                        setValues((prev) => ({
                          ...prev,
                          [singleExtraField.key]: !Boolean(prev[singleExtraField.key] ?? singleExtraField.prop.default),
                        }))
                      }
                      className="flex w-full items-center justify-between rounded-[8px] border border-dotted border-white/14 bg-black/38 px-3 py-2.5 text-left cursor-pointer hover:border-white/28"
                    >
                      <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                        {singleExtraField.prop.title || humanizeFieldName(singleExtraField.key)}
                      </span>
                      <span
                        className={`font-mono text-[10.5px] font-semibold uppercase ${
                          Boolean(values[singleExtraField.key] ?? singleExtraField.prop.default)
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {Boolean(values[singleExtraField.key] ?? singleExtraField.prop.default) ? 'On' : 'Off'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="flex w-full items-center justify-between rounded-[8px] border border-dotted border-white/14 bg-black/38 px-3 py-2.5 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:border-white/28 hover:text-[var(--ink)] cursor-pointer"
                    >
                      <span>{singleExtraField.prop.title || humanizeFieldName(singleExtraField.key)}</span>
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  ))}

                {classified.settingsFields.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="flex w-full items-center justify-between rounded-[8px] border border-dotted border-white/14 bg-black/38 px-3 py-2.5 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:border-white/28 hover:text-[var(--ink)] cursor-pointer"
                  >
                    <span>Advanced controls ({classified.settingsFields.length})</span>
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </>
            )
          )}
        </div>

        {/* Pinned bottom ignition dock */}
        <div className="shrink-0 space-y-2.5 border-t border-dotted border-white/12 px-5 py-4">
          <div className="space-y-1 font-mono text-[11px] tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[var(--muted)]">{t('studio.estimated')}</span>
              <span className="text-[var(--ink)]">
                {estimating ? 'Calculating…' : priceLabel || '—'}
              </span>
            </div>
            {projectedBalance && (
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">
                  {projectedBalance.isShort ? t('studio.shortBy') : t('studio.afterBalance')}
                </span>
                <span
                  className={
                    projectedBalance.isShort ? 'text-[var(--danger)]' : 'text-[var(--ink-secondary)]'
                  }
                >
                  {projectedBalance.label}
                </span>
              </div>
            )}
          </div>
          <GenerateButton
            state={submitState}
            loading={submitting || estimating || isUploading}
            stacked
            onClick={executePrimaryAction}
          />
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      <div className="slab-brushed-console relative z-20 flex h-[46px] shrink-0 items-center justify-between border-b border-dotted border-white/12 px-3 lg:hidden">
        <div className="flex items-center gap-4">
          <span className="relative inline-flex h-[46px] items-center gap-1.5 text-[13px] font-semibold text-[var(--ink)]">
            <ImageIcon className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
            <span>Image</span>
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
          </span>
          {onOpenVideo && (
            <button
              type="button"
              onClick={onOpenVideo}
              className="inline-flex h-[46px] items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Clapperboard className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
              <span>Video</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          {selectedTake && (
            <button
              type="button"
              onClick={() => setSelectedTakeId(null)}
              aria-label="New frame"
              className="bq-icon-btn h-10 w-10 rounded-[9px] text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer md:h-9 md:w-9"
            >
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </button>
          )}
          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              aria-label="History"
              className="bq-icon-btn h-10 w-10 rounded-[9px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer md:h-9 md:w-9"
            >
              <History className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* MAIN DARKROOM GALLERY STAGE (Desktop right pane + Mobile canvas) */}
      <div className="slab-slate-stage relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Desktop quiet stage header */}
        <div className="hidden h-[50px] shrink-0 items-center justify-between border-b border-dotted border-white/10 px-6 lg:flex">
          <div className="flex min-w-0 items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--muted)]">
            <span className="text-[var(--ink-secondary)]">
              {currentModel ? formatModelName(currentModel.id) : 'Image Studio'}
            </span>
            {formatSummary && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatSummary}</span>
              </>
            )}
          </div>
          {selectedTake && (
            <button
              type="button"
              onClick={() => setSelectedTakeId(null)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-dotted border-white/16 bg-black/40 px-3 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>New frame</span>
            </button>
          )}
        </div>

        {/* Stage viewport */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
          {schemaError && (
            <ErrorState
              message={schemaError}
              onRetry={() => setSchemaRetryTick((n) => n + 1)}
              retryLabel="Retry"
            />
          )}

          {unrenderableBlocked && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[10px] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>
                Cannot generate: required field ({classified.unrenderableRequired.map(humanizeFieldName).join(', ')}) is not supported yet.
              </span>
            </div>
          )}

          {(resetNote || ignoredRefsNotice) && (
            <div className="space-y-1 rounded-[10px] border border-dotted border-white/14 bg-black/45 px-3.5 py-2 text-[12px] text-[var(--muted)]">
              {resetNote && <p>{resetNote}</p>}
              {ignoredRefsNotice && (
                <p className="text-[var(--warn)]">
                  This model does not accept reference images. Uploaded references will not be sent.
                </p>
              )}
            </div>
          )}

          {!selectedTake ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5">
              {/* Dominant Medium-Format Gallery Plate */}
              <div className="studio-frame-stage w-full max-w-[920px]">
                <div
                  className="studio-frame-box relative flex max-h-full max-w-full flex-col justify-between overflow-hidden rounded-[6px] border border-dotted border-white/16 bg-[#08080A] p-5 sm:p-7"
                  style={{
                    aspectRatio: ratioCss,
                    width: `min(100cqw, calc(100cqh * ${activeFrameRatio.split(':').map(Number)[0] || 1} / ${activeFrameRatio.split(':').map(Number)[1] || 1}))`,
                  }}
                >
                  <img
                    src={SCREEN_ART.imageStudio.src}
                    alt={SCREEN_ART.imageStudio.alt}
                    style={{ objectPosition: SCREEN_ART.imageStudio.position }}
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-52"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,8,10,0.48)_0%,rgba(8,8,10,0.22)_44%,rgba(8,8,10,0.88)_100%)]"
                  />

                  {/* Machined L-ticks */}
                  <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 z-10 h-3 w-3 border-l border-t border-white/45" />
                  <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 z-10 h-3 w-3 border-r border-t border-white/45" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 h-3 w-3 border-b border-l border-white/45" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 h-3 w-3 border-b border-r border-white/45" />

                  <div className="relative z-10 flex items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
                    <span className="truncate">{activeLogoInfo?.company || 'Darkroom'}</span>
                    <span className="shrink-0 tabular-nums text-[var(--accent)]">{activeFrameRatio}</span>
                  </div>

                  <div className="relative z-10 flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-black/62 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                      <ModelLogo
                        modelId={selectedModel}
                        modelName={imageModelDisplayName || undefined}
                        kind="image"
                        size={26}
                      />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-[17px] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)] sm:text-[22px]">
                        {imagePromptPlaceholder}
                      </h2>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[260px] flex-1 flex-col">
              <StudioFrame
                kind="image"
                aspectRatio={activeFrameRatio}
                selectedTake={selectedTake}
                pollError={selectedTakePollError}
                nowMs={nowMs}
                canceling={canceling}
                refundText={refundText}
                retryDisabled={submitState.disabled}
                flyingPrompt={flyingPrompt}
                failedFallbackMessage="This image could not be created."
                onCancel={() => void handleCancelTake()}
                onRetryPoll={retryJob}
                onTryAgain={executePrimaryAction}
                doneContent={
                  <>
                    {mediaLoading && (
                      <div className="flex h-full w-full items-center justify-center">
                        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" strokeWidth={1.6} aria-hidden="true" />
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
                    {!mediaLoading && imageUrl && selectedTake && (
                      <div className="relative h-full w-full">
                        <button
                          type="button"
                          onClick={() => setZoomOpen(true)}
                          aria-label="Open full-size image"
                          className="block h-full w-full cursor-pointer"
                        >
                          <img
                            key={selectedTake.id}
                            src={imageUrl}
                            alt={selectedTake.prompt || 'Generated image'}
                            className="video-frame-reveal h-full w-full object-contain"
                          />
                        </button>
                        <div className="absolute right-3 top-3 z-20 flex flex-wrap justify-end gap-1.5">
                          {canUploadRef && (
                            <button
                              type="button"
                              disabled={isUploading || uploads.length >= classified.imageMaxItems}
                              onClick={() => void handleUseAsReference()}
                              aria-label="Use as reference"
                              title="Use as reference"
                              className="slab-opaque-metal inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-dotted border-white/18 text-[var(--ink)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer disabled:text-[var(--text-muted)]"
                            >
                              <ImagePlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                            </button>
                          )}
                          <a
                            href={imageUrl}
                            download={`boooqd-${selectedTake.id}.${downloadExt}`}
                            aria-label="Download image"
                            title="Download image"
                            className="slab-opaque-metal inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-dotted border-white/18 text-[var(--ink)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
                          >
                            <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setZoomOpen(true)}
                            aria-label="Expand image"
                            title="Expand image"
                            className="slab-opaque-metal inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-dotted border-white/18 text-[var(--ink)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            <Maximize2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                }
              />
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="mx-auto flex w-full max-w-[920px] items-center gap-2 rounded-[10px] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {takes.length > 0 && (
            <div className="mx-auto w-full max-w-[920px] shrink-0 pt-1">
              <TakesStrip
                variant="contact"
                takes={takes}
                selectedId={selectedTakeId}
                onSelect={handleSelectTake}
              />
            </div>
          )}
        </div>
      </div>

      {/* MOBILE BOTTOM BRUSHED-METAL COMMAND CONSOLE */}
      <div
        className={`slab-brushed-console relative z-30 shrink-0 border-t border-dotted border-white/14 px-3 pb-3 pt-2.5 lg:hidden ${
          dragActive ? 'ring-1 ring-inset ring-[var(--accent)]' : ''
        }`}
      >
        <div className="space-y-2.5">
          {/* Prompt bar (tap to open full-screen editor) */}
          <div className="relative flex items-start gap-2 rounded-[10px] border border-dotted border-white/16 bg-black/50 p-2.5">
            <label htmlFor="image-prompt-mobile" className="sr-only">
              Image prompt
            </label>
            {prompt.length === 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-2.5 left-3 right-12 flex items-center gap-2 text-[13.5px] text-[var(--text-muted)]"
              >
                <ModelLogo
                  modelId={selectedModel}
                  modelName={imageModelDisplayName || undefined}
                  kind="image"
                  size={18}
                />
                <span className="truncate">{imagePromptPlaceholder}</span>
              </div>
            )}
            <textarea
              id="image-prompt-mobile"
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
              className="min-h-[40px] max-h-[68px] w-full flex-1 resize-none bg-transparent text-[14px] leading-snug text-[var(--ink)] focus:outline-none cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setPromptEditorOpen(true)}
              aria-label="Open full-screen prompt editor"
              className="bq-icon-btn h-10 w-10 shrink-0 rounded-[9px] bg-white/[0.06] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>

          {/* Mobile quick control strip */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] border border-dotted border-white/16 bg-black/45 px-2.5 text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
            >
              <ModelLogo
                modelId={selectedModel}
                modelName={currentModel ? formatModelName(currentModel.id) : undefined}
                kind="image"
                size={15}
              />
              <span className="max-w-[110px] truncate">
                {currentModel ? formatModelName(currentModel.id) : 'Engine'}
              </span>
              <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.7} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label={t('studio.recentPrompts')}
              title={t('studio.recentPrompts')}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 text-[11.5px] text-[var(--ink-secondary)] cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {recentPrompts.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums">{recentPrompts.length}</span>
              )}
            </button>

            {canUploadRef && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading || uploads.length >= classified.imageMaxItems}
                aria-label="Upload reference image"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 text-[12px] text-[var(--ink-secondary)] cursor-pointer disabled:opacity-45"
              >
                {isUploading ? (
                  <span className="font-mono text-[10.5px] tabular-nums text-[var(--accent)]">
                    {uploadingPct}%
                  </span>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>Ref{uploads.length > 0 ? ` (${uploads.length})` : ''}</span>
                  </>
                )}
              </button>
            )}

            {!schemaLoading && schema && (
              <>
                {classified.aspectKey && classified.aspectProp?.enum && (
                  <button
                    type="button"
                    onClick={() => setOptionDialogKey('aspect')}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] cursor-pointer"
                  >
                    <AspectGlyph ratio={activeAspect} active />
                    <span>{activeAspect}</span>
                  </button>
                )}
                {classified.qualityKey && classified.qualityProp?.enum && (
                  <button
                    type="button"
                    onClick={() => setOptionDialogKey('quality')}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 text-[11.5px] capitalize text-[var(--ink-secondary)] cursor-pointer"
                  >
                    <span>{currentQualityLabel}</span>
                    <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  </button>
                )}
                {classified.resolutionKey && classified.resolutionProp?.enum && (
                  <button
                    type="button"
                    onClick={() => setOptionDialogKey('resolution')}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border border-dotted border-white/14 bg-black/40 px-2.5 font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)] cursor-pointer"
                  >
                    <span>{currentResolutionLabel}</span>
                    <ChevronDown className="h-3 w-3 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  </button>
                )}
                {classified.settingsFields.length >= 1 && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Model settings"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-dotted border-white/14 bg-black/40 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </>
            )}
          </div>

          {projectedBalance && (
            <div className="flex items-center justify-between px-0.5 font-mono text-[11px] tabular-nums">
              <span className="text-[var(--text-muted)]">
                {projectedBalance.isShort ? t('studio.shortBy') : t('studio.afterBalance')}
              </span>
              <span
                className={
                  projectedBalance.isShort ? 'text-[var(--danger)]' : 'text-[var(--ink-secondary)]'
                }
              >
                {projectedBalance.label}
              </span>
            </div>
          )}

          <GenerateButton
            state={submitState}
            loading={submitting || estimating || isUploading}
            stacked
            onClick={executePrimaryAction}
          />
        </div>
      </div>

      {/* Mobile Bottom Sheet: Model Picker */}
      <BottomSheet
        open={pickerOpen}
        title="Choose image engine"
        subtitle={`${imageModels.filter((m) => m.enabled).length} live image engines`}
        badge={<Sparkles className="h-4 w-4" strokeWidth={1.7} />}
        flushBody
        onClose={() => setPickerOpen(false)}
      >
        <ModelList
          items={modelListItems}
          selectedId={selectedModel}
          query={pickerQuery}
          onQueryChange={setPickerQuery}
          searchPlaceholder="Search image models…"
          onSelect={(item) => {
            setSelectedModel(item.id);
            setPickerOpen(false);
            setPickerQuery('');
          }}
        />
      </BottomSheet>

      {/* HeyGen-style Mobile Bottom Sheet: Chip Option List */}
      <BottomSheet
        open={Boolean(currentOptionDialog)}
        title={currentOptionDialog?.title || ''}
        subtitle={currentModel ? formatModelName(currentModel.id) : undefined}
        onClose={() => setOptionDialogKey(null)}
      >
        {currentOptionDialog && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {currentOptionDialog.options.map((opt) => {
              const strVal = String(opt);
              const isSelected = String(values[currentOptionDialog.key] ?? '') === strVal;
              return (
                <button
                  key={strVal}
                  type="button"
                  data-selected={isSelected}
                  onClick={() => {
                    setValues((prev) => ({ ...prev, [currentOptionDialog.key]: opt }));
                    setOptionDialogKey(null);
                  }}
                  className={`flex h-12 items-center justify-between gap-2 rounded-[12px] px-4 text-[14px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-0 bg-white/[0.06] text-[var(--ink-secondary)] hover:bg-white/[0.11] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="truncate font-mono tabular-nums capitalize">{strVal}</span>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Settings Dialog (remaining schema fields — chips instead of native select) */}
      <StudioDialog
        open={settingsOpen}
        title="Model settings"
        subtitle={currentModel ? formatModelName(currentModel.id) : undefined}
        badge={<SlidersHorizontal className="h-4 w-4" strokeWidth={1.6} />}
        onClose={() => setSettingsOpen(false)}
      >
        <div className="mx-auto max-w-[640px] space-y-6">
          {classified.settingsFields.map(({ key, prop, kind }) => {
            const label = prop.title || humanizeFieldName(key);
            const currentVal = values[key] ?? prop.default;

            if (kind === 'enum' && Array.isArray(prop.enum)) {
              return (
                <div key={key} className="space-y-2">
                  <p className="text-[14px] font-medium text-[var(--ink)]">{label}</p>
                  <div className="flex flex-wrap gap-2">
                    {prop.enum.map((opt) => {
                      const strVal = String(opt);
                      const isSelected = String(currentVal ?? '') === strVal;
                      return (
                        <button
                          key={strVal}
                          type="button"
                          data-selected={isSelected}
                          onClick={() => setValues((prev) => ({ ...prev, [key]: opt }))}
                          className="studio-chip font-mono cursor-pointer"
                        >
                          {strVal}
                        </button>
                      );
                    })}
                  </div>
                  {prop.description && (
                    <p className="text-[12px] text-[var(--muted)]">{prop.description}</p>
                  )}
                </div>
              );
            }

            if (kind === 'boolean') {
              const checked = Boolean(currentVal);
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-dotted border-white/14 bg-white/[0.045] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[var(--ink)]">{label}</p>
                    {prop.description && (
                      <p className="mt-0.5 text-[12px] text-[var(--muted)]">{prop.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={label}
                    onClick={() => setValues((prev) => ({ ...prev, [key]: !checked }))}
                    className={`relative h-7 w-12 shrink-0 rounded-full border-0 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[var(--accent)]'
                        : 'bg-white/[0.14]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                        checked ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              );
            }

            if (kind === 'integer' || kind === 'number') {
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`img-setting-${key}`} className="text-[13px] font-medium text-[var(--ink)]">
                      {label}
                    </label>
                    {(prop.minimum !== undefined || prop.maximum !== undefined) && (
                      <span className="font-mono text-[12px] tabular-nums text-[var(--muted)]">
                        {prop.minimum ?? '—'}–{prop.maximum ?? '—'}
                      </span>
                    )}
                  </div>
                  <input
                    id={`img-setting-${key}`}
                    type="number"
                    min={prop.minimum}
                    max={prop.maximum}
                    step={kind === 'integer' ? 1 : 'any'}
                    value={currentVal === undefined || currentVal === null ? '' : String(currentVal)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setValues((prev) => {
                          const next = { ...prev };
                          delete next[key];
                          return next;
                        });
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed)) {
                        setValues((prev) => ({ ...prev, [key]: parsed }));
                      }
                    }}
                    className="studio-input h-11 w-full px-3.5 font-mono text-[14px] tabular-nums"
                  />
                  {prop.description && (
                    <p className="text-[12px] text-[var(--muted)]">{prop.description}</p>
                  )}
                </div>
              );
            }

            return (
              <div key={key} className="space-y-1.5">
                <label htmlFor={`img-setting-${key}`} className="block text-[13px] font-medium text-[var(--ink)]">
                  {label}
                </label>
                <input
                  id={`img-setting-${key}`}
                  type="text"
                  maxLength={prop.maxLength}
                  value={currentVal === undefined || currentVal === null ? '' : String(currentVal)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setValues((prev) => {
                      const next = { ...prev };
                      if (!raw) delete next[key];
                      else next[key] = raw;
                      return next;
                    });
                  }}
                  className="studio-input h-11 w-full px-3.5 text-[14px]"
                />
                {prop.description && (
                  <p className="text-[12px] text-[var(--muted)]">{prop.description}</p>
                )}
              </div>
            );
          })}
        </div>
      </StudioDialog>

      {/* Full-screen Image Zoom Dialog */}
      <StudioDialog
        open={zoomOpen && Boolean(imageUrl)}
        fullBleed
        title={selectedTake ? formatModelName(selectedTake.model) : 'Image preview'}
        onClose={() => setZoomOpen(false)}
      >
        {imageUrl && (
          <div className="flex min-h-[calc(100dvh-var(--header-h))] items-center justify-center bg-black p-4">
            <img
              src={imageUrl}
              alt={selectedTake?.prompt || 'Generated image'}
              className="max-h-[calc(100dvh-var(--header-h)-32px)] w-auto max-w-full object-contain"
            />
          </div>
        )}
      </StudioDialog>

      <FullScreenPromptEditor
        open={promptEditorOpen}
        kind="image"
        modelId={selectedModel}
        modelName={currentModel ? formatModelName(currentModel.id) : 'Image Studio'}
        metaLabel={activeFrameRatio}
        prompt={prompt}
        placeholder={imagePromptPlaceholder}
        onChange={setPrompt}
        onPaste={handlePromptPaste}
        onClose={() => setPromptEditorOpen(false)}
        onGenerate={executePrimaryAction}
        generateState={submitState}
        generating={submitting || estimating || isUploading}
        uploads={canUploadRef ? uploads : []}
        maxUploads={canUploadRef ? classified.imageMaxItems : 0}
        isUploading={isUploading}
        uploadingPct={uploadingPct}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onRemoveUpload={handleRemoveUpload}
      />

      <RecentPromptsDrawer
        open={historyOpen}
        kind="image"
        items={recentPrompts}
        onSelect={(entry) => {
          lastSubmittedPromptRef.current = null;
          setPrompt(entry.prompt);
        }}
        onClear={() => {
          clearRecentPrompts('image');
          setRecentPrompts([]);
        }}
        onClose={() => setHistoryOpen(false)}
      />
    </section>
  );
}
