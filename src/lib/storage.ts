import type { ActiveTrackedJob, ImageDraft, PromptCacheEntry, VideoDraft } from '../types/studio';

const VIDEO_DRAFT_KEY = 'boooqd.draft.video.v1';
const IMAGE_DRAFT_KEY = 'boooqd.draft.image.v1';
const ACTIVE_JOBS_KEY = 'boooqd.jobs.active.v1';
const PROMPT_CACHE_KEY = 'boooqd.prompts.cache.v1';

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
  model: 'kling-v4.5-preview',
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

export function cacheJobPrompt(id: string, entry: PromptCacheEntry): void {
  const map = readJson<Record<string, PromptCacheEntry>>(PROMPT_CACHE_KEY, {});
  map[id] = entry;
  // Cap map size at 120
  const keys = Object.keys(map);
  if (keys.length > 120) {
    for (const k of keys.slice(0, keys.length - 120)) delete map[k];
  }
  writeJson(PROMPT_CACHE_KEY, map);
}

export function getCachedJobPrompt(id: string): PromptCacheEntry | null {
  const map = readJson<Record<string, PromptCacheEntry>>(PROMPT_CACHE_KEY, {});
  return map[id] ?? null;
}
