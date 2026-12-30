import { formatCreditsToBdt } from './api';

export type StudioKind = 'image' | 'video';

export interface RecentPromptEntry {
  prompt: string;
  modelId: string;
  modelName?: string;
  savedAt: number;
}

const DRAFT_PREFIX = 'boooqd.prompt_draft.v1.';
const HISTORY_PREFIX = 'boooqd.recent_prompts.v1.';
const MAX_HISTORY_ITEMS = 15;

function draftStorageKey(kind: StudioKind, modelId: string): string {
  return `${DRAFT_PREFIX}${kind}.${modelId || 'default'}`;
}

function historyStorageKey(kind: StudioKind): string {
  return `${HISTORY_PREFIX}${kind}`;
}

export function loadPromptDraft(kind: StudioKind, modelId: string): string {
  if (!modelId) return '';
  try {
    return window.localStorage.getItem(draftStorageKey(kind, modelId)) || '';
  } catch {
    return '';
  }
}

export function savePromptDraft(kind: StudioKind, modelId: string, prompt: string): void {
  if (!modelId) return;
  try {
    const key = draftStorageKey(kind, modelId);
    if (!prompt.trim()) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, prompt);
    }
  } catch {
    // ignore quota/storage errors
  }
}

export function clearPromptDraft(kind: StudioKind, modelId: string): void {
  if (!modelId) return;
  try {
    window.localStorage.removeItem(draftStorageKey(kind, modelId));
  } catch {
    // ignore storage errors
  }
}

export function loadRecentPrompts(kind: StudioKind): RecentPromptEntry[] {
  try {
    const raw = window.localStorage.getItem(historyStorageKey(kind));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is RecentPromptEntry =>
        Boolean(x) &&
        typeof x.prompt === 'string' &&
        x.prompt.trim().length > 0 &&
        typeof x.modelId === 'string' &&
        typeof x.savedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function pushRecentPrompt(
  kind: StudioKind,
  entry: { prompt: string; modelId: string; modelName?: string },
): RecentPromptEntry[] {
  const clean = entry.prompt.trim();
  if (!clean) return loadRecentPrompts(kind);
  const existing = loadRecentPrompts(kind);
  const normalized = clean.toLowerCase();
  const next: RecentPromptEntry[] = [
    {
      prompt: clean,
      modelId: entry.modelId,
      modelName: entry.modelName,
      savedAt: Date.now(),
    },
    ...existing.filter((item) => item.prompt.trim().toLowerCase() !== normalized),
  ].slice(0, MAX_HISTORY_ITEMS);
  try {
    window.localStorage.setItem(historyStorageKey(kind), JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearRecentPrompts(kind: StudioKind): void {
  try {
    window.localStorage.removeItem(historyStorageKey(kind));
  } catch {
    // ignore storage errors
  }
}

export interface ProjectedBalanceInfo {
  label: string;
  isShort: boolean;
}

export function computeProjectedBalance(
  walletBalanceCredits: number | null,
  costCredits: number | null | undefined,
  creditsPerBdt: number | null,
): ProjectedBalanceInfo | null {
  if (
    walletBalanceCredits === null ||
    !Number.isFinite(walletBalanceCredits) ||
    costCredits === null ||
    costCredits === undefined ||
    !Number.isFinite(costCredits)
  ) {
    return null;
  }
  const remaining = walletBalanceCredits - costCredits;
  if (remaining < 0) {
    const shortFormatted = formatCreditsToBdt(Math.abs(remaining), creditsPerBdt, 'cost');
    if (!shortFormatted) return null;
    return { label: shortFormatted, isShort: true };
  }
  const remainingFormatted = formatCreditsToBdt(remaining, creditsPerBdt, 'balance');
  if (!remainingFormatted) return null;
  return { label: remainingFormatted, isShort: false };
}
