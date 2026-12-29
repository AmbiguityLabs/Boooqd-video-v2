import type { VideoJobItem } from '../../types/studio';

export const MAX_TAKES = 8;
export const POLL_INITIAL_MS = 3000;
export const POLL_BACKOFF = 1.5;
export const POLL_MAX_MS = 15000;
export const POLL_MAX_FAILURES = 5;

export type JobStatus = VideoJobItem['status'];

export interface StudioTakeBase {
  id: string;
  createdAt: number;
  status: JobStatus;
  model: string;
  prompt: string;
  aspect_ratio: string;
  cost?: number | null;
  refunded_credits?: number | null;
  errorMessage?: string | null;
}

export type PrimaryActionKind =
  | 'picker'
  | 'none'
  | 'auth'
  | 'retry-price'
  | 'wallet'
  | 'submit';

export interface PrimaryActionState {
  label: string;
  disabled: boolean;
  action: PrimaryActionKind;
}

export function isActiveStatus(status: string): boolean {
  return status === 'queued' || status === 'sending' || status === 'running';
}

export function sliceGraphemes(text: string, max: number): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const SegmenterCtor = (
    Intl as unknown as {
      Segmenter?: new (
        locales?: string | string[],
        options?: { granularity?: 'grapheme' | 'word' | 'sentence' },
      ) => { segment: (input: string) => Iterable<{ segment: string }> };
    }
  ).Segmenter;
  if (typeof SegmenterCtor === 'function') {
    const seg = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    const out: string[] = [];
    for (const part of seg.segment(trimmed)) {
      out.push(part.segment);
      if (out.length >= max) break;
    }
    return out.join('');
  }
  return Array.from(trimmed).slice(0, max).join('');
}

export function formatElapsed(createdAt: number, now: number): string {
  const totalSec = Math.max(0, Math.floor((now - createdAt) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTakeStatusLabel(status: JobStatus): string {
  if (status === 'queued' || status === 'sending') return 'In queue';
  if (status === 'running') return 'Creating';
  if (status === 'done') return 'Ready';
  return 'Failed';
}

export function computeGenerateButtonState(params: {
  hasEnabledModel: boolean;
  isUploading: boolean;
  submitting: boolean;
  hasPrompt: boolean;
  isSignedIn: boolean;
  estimating: boolean;
  estimateReady: boolean;
  balanceLow: boolean;
  priceLabel: string | null;
  blocked?: boolean;
}): PrimaryActionState {
  if (!params.hasEnabledModel) {
    return { label: 'Choose a model', disabled: false, action: 'picker' };
  }
  if (params.isUploading) {
    return { label: 'Uploading…', disabled: true, action: 'none' };
  }
  if (params.submitting) {
    return { label: 'Starting…', disabled: true, action: 'none' };
  }
  if (params.blocked) {
    return { label: 'Unavailable', disabled: true, action: 'none' };
  }
  if (!params.hasPrompt) {
    return { label: 'Write a prompt', disabled: true, action: 'none' };
  }
  if (!params.isSignedIn) {
    return { label: 'Sign in to generate', disabled: false, action: 'auth' };
  }
  if (params.estimating) {
    return { label: 'Calculating…', disabled: true, action: 'none' };
  }
  if (!params.estimateReady || !params.priceLabel) {
    return { label: 'Retry price', disabled: false, action: 'retry-price' };
  }
  if (params.balanceLow) {
    return { label: 'Add credits', disabled: false, action: 'wallet' };
  }
  return { label: `Generate · ${params.priceLabel}`, disabled: false, action: 'submit' };
}
