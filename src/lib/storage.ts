import type { ActiveTrackedJob, ImageDraft, PromptCacheEntry, UploadedRef, VideoDraft, VideoJobItem } from '../types/studio';

const VIDEO_DRAFT_KEY = 'boooqd.draft.video.v1';
const IMAGE_DRAFT_KEY = 'boooqd.draft.image.v1';
const ACTIVE_JOBS_KEY = 'boooqd.jobs.active.v1';
const PROMPT_CACHE_PREFIX = 'boooqd.prompts.cache.v2.';
const VIDEO_TAKES_PREFIX = 'boooqd.takes.video.v1.';
const IMAGE_TAKES_PREFIX = 'boooqd.takes.image.v1.';
const MAX_VIDEO_TAKES = 8;
const MAX_IMAGE_TAKES = 8;

export interface ImageTake {
  id: string;
  createdAt: number;
  status: VideoJobItem['status'];
  model: string;
  prompt: string;
  aspect_ratio: string;
  values: Record<string, unknown>;
  uploads: UploadedRef[];
  cost?: number | null;
  refunded_credits?: number | null;
  has_asset?: boolean;
  errorMessage?: string | null;
}

export interface VideoTake {
  id: string;
  createdAt: number;
  status: VideoJobItem['status'];
  model: string;
  prompt: string;
  seconds: number;
  resolution: string;
  aspect_ratio: string;
  generate_audio: boolean;
  uploads: UploadedRef[];
  cost?: number | null;
  refunded_credits?: number | null;
  video_key?: string | null;
  errorMessage?: string | null;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export const DEFAULT_VIDEO_DRAFT: VideoDraft = {
  model: '',
  prompt: '',
  seconds: 5,
  resolution: '1080p',
  aspect_ratio: '16:9',
  generate_audio: true,
  draft: false,
  draft_task_id: '',
  uploads: [],
};

export const DEFAULT_IMAGE_DRAFT: ImageDraft = {
  model: '',
  prompt: '',
  values: {},
  uploads: [],
};

export function loadVideoDraft(): VideoDraft {
  const saved = readJson<Partial<VideoDraft>>(VIDEO_DRAFT_KEY, {});
  return {
    ...DEFAULT_VIDEO_DRAFT,
    ...saved,
    // Drop ephemeral blob preview URLs on reload (keep uploaded R2 keys safely)
    uploads: Array.isArray(saved.uploads)
      ? saved.uploads.filter((u) => u && typeof u.key === 'string').map((u) => ({ ...u, previewUrl: '' }))
      : [],
  };
}

export function saveVideoDraft(draft: VideoDraft): void {
  writeJson(VIDEO_DRAFT_KEY, {
    ...draft,
    uploads: draft.uploads.map((u) => ({ ...u, previewUrl: '' })),
  });
}

export function loadImageDraft(): ImageDraft {
  const saved = readJson<Partial<ImageDraft>>(IMAGE_DRAFT_KEY, {});
  return {
    ...DEFAULT_IMAGE_DRAFT,
    ...saved,
    values: saved.values && typeof saved.values === 'object' ? saved.values : {},
    uploads: Array.isArray(saved.uploads)
      ? saved.uploads.filter((u) => u && typeof u.key === 'string').map((u) => ({ ...u, previewUrl: '' }))
      : [],
  };
}

export function saveImageDraft(draft: ImageDraft): void {
  writeJson(IMAGE_DRAFT_KEY, {
    ...draft,
    uploads: draft.uploads.map((u) => ({ ...u, previewUrl: '' })),
  });
}

export function loadActiveJobs(): ActiveTrackedJob[] {
  const list = readJson<ActiveTrackedJob[]>(ACTIVE_JOBS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveActiveJobs(jobs: ActiveTrackedJob[]): void {
  // Keep up to 16 most recent entries
  writeJson(ACTIVE_JOBS_KEY, jobs.slice(0, 16));
}

function promptCacheStorageKey(userKey: string): string {
  const safe = userKey.trim().toLowerCase();
  return `${PROMPT_CACHE_PREFIX}${safe}`;
}

export function cacheJobPrompt(userKey: string, id: string, entry: PromptCacheEntry): void {
  if (!userKey.trim()) return;
  const key = promptCacheStorageKey(userKey);
  const map = readJson<Record<string, PromptCacheEntry>>(key, {});
  map[id] = entry;
  // Cap map size at 120
  const keys = Object.keys(map);
  if (keys.length > 120) {
    for (const k of keys.slice(0, keys.length - 120)) delete map[k];
  }
  writeJson(key, map);
}

export function getCachedJobPrompt(userKey: string, id: string): PromptCacheEntry | null {
  if (!userKey.trim()) return null;
  const map = readJson<Record<string, PromptCacheEntry>>(promptCacheStorageKey(userKey), {});
  return map[id] ?? null;
}

function videoTakesStorageKey(userKey: string): string {
  const safe = userKey.trim().toLowerCase() || 'anon';
  return `${VIDEO_TAKES_PREFIX}${safe}`;
}

export function loadVideoTakes(userKey: string): VideoTake[] {
  if (!userKey.trim()) return [];
  const list = readJson<unknown[]>(videoTakesStorageKey(userKey), []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is VideoTake => Boolean(item && typeof item === 'object' && typeof (item as VideoTake).id === 'string'))
    .slice(-MAX_VIDEO_TAKES)
    .map((take) => ({
      ...take,
      uploads: Array.isArray(take.uploads)
        ? take.uploads
            .filter((u) => u && typeof u.key === 'string')
            .map((u) => ({ ...u, previewUrl: '' }))
        : [],
    }));
}

export function saveVideoTakes(userKey: string, takes: VideoTake[]): void {
  if (!userKey.trim()) return;
  const trimmed = takes.slice(-MAX_VIDEO_TAKES).map((take) => ({
    ...take,
    uploads: Array.isArray(take.uploads)
      ? take.uploads.map((u) => ({ ...u, previewUrl: '' }))
      : [],
  }));
  writeJson(videoTakesStorageKey(userKey), trimmed);
}

function imageTakesStorageKey(userKey: string): string {
  const safe = userKey.trim().toLowerCase() || 'anon';
  return `${IMAGE_TAKES_PREFIX}${safe}`;
}

export function loadImageTakes(userKey: string): ImageTake[] {
  if (!userKey.trim()) return [];
  const list = readJson<unknown[]>(imageTakesStorageKey(userKey), []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is ImageTake => Boolean(item && typeof item === 'object' && typeof (item as ImageTake).id === 'string'))
    .slice(-MAX_IMAGE_TAKES)
    .map((take) => ({
      ...take,
      values: take.values && typeof take.values === 'object' ? take.values : {},
      uploads: Array.isArray(take.uploads)
        ? take.uploads
            .filter((u) => u && typeof u.key === 'string')
            .map((u) => ({ ...u, previewUrl: '' }))
        : [],
    }));
}

export function saveImageTakes(userKey: string, takes: ImageTake[]): void {
  if (!userKey.trim()) return;
  const trimmed = takes.slice(-MAX_IMAGE_TAKES).map((take) => ({
    ...take,
    uploads: Array.isArray(take.uploads)
      ? take.uploads.map((u) => ({ ...u, previewUrl: '' }))
      : [],
  }));
  writeJson(imageTakesStorageKey(userKey), trimmed);
}
