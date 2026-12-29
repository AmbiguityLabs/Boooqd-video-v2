import React, { useMemo } from 'react';
import { AlertCircle, Loader2, RotateCcw, XCircle } from 'lucide-react';
import { ErrorState } from '../States';
import { aspectRatioToCss } from '../../lib/aspect';
import { formatElapsed, isActiveStatus, type StudioTakeBase } from './studioUtils';

function parseAspectDimensions(ratio: string): { w: number; h: number; css: string } {
  const css = aspectRatioToCss(ratio, '16 / 9');
  const match = css.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (!match) return { w: 16, h: 9, css: '16 / 9' };
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { w: 16, h: 9, css: '16 / 9' };
  }
  return { w, h, css: `${w} / ${h}` };
}

interface StudioFrameProps {
  aspectRatio: string;
  maxHeightCss?: string;
  selectedTake: StudioTakeBase | null;
  pollError: boolean;
  nowMs: number;
  canceling: boolean;
  refundText: string | null;
  retryDisabled: boolean;
  flyingPrompt: { id: number; text: string } | null;
  idleHint?: string;
  failedFallbackMessage?: string;
  onCancel: () => void;
  onRetryPoll: (jobId: string) => void;
  onTryAgain: () => void;
  doneContent: React.ReactNode;
}

export function StudioFrame({
  aspectRatio,
  maxHeightCss = '60dvh',
  selectedTake,
  pollError,
  nowMs,
  canceling,
  refundText,
  retryDisabled,
  flyingPrompt,
  idleHint = 'Write a prompt to fill this frame',
  failedFallbackMessage = 'This generation could not be created.',
  onCancel,
  onRetryPoll,
  onTryAgain,
  doneContent,
}: StudioFrameProps) {
  const frameDims = useMemo(() => parseAspectDimensions(aspectRatio), [aspectRatio]);
  const isActive = selectedTake ? isActiveStatus(selectedTake.status) : false;

  return (
    <div className="flex w-full justify-center">
      <div
        className="relative flex items-center justify-center overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]"
        style={{
          aspectRatio: frameDims.css,
          width: `min(100%, calc(${maxHeightCss} * ${frameDims.w} / ${frameDims.h}))`,
          maxHeight: maxHeightCss,
        }}
      >
        {selectedTake?.status === 'running' && !pollError && (
          <div
            aria-hidden="true"
            className="video-shimmer-opacity pointer-events-none absolute inset-0 bg-[var(--surface-hover)]"
          />
        )}

        {!selectedTake && (
          <div className="flex flex-col items-center justify-center gap-1.5 px-6 text-center">
            <span className="font-mono text-[14px] tabular-nums text-[var(--ink-secondary)]">
              {aspectRatio}
            </span>
            <p className="text-[13px] text-[var(--muted)]">{idleHint}</p>
          </div>
        )}

        {selectedTake && isActive && pollError && (
          <div className="relative z-10 w-full p-4">
            <ErrorState
              message="Could not check status right now. Your job is still running on the server."
              onRetry={() => onRetryPoll(selectedTake.id)}
              retryLabel="Retry"
            />
          </div>
        )}

        {selectedTake &&
          (selectedTake.status === 'queued' || selectedTake.status === 'sending') &&
          !pollError && (
            <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-[16px] font-medium text-[var(--ink)]">In queue</p>
                <p className="font-mono text-[13px] tabular-nums text-[var(--muted)]">
                  {formatElapsed(selectedTake.createdAt, nowMs)}
                </p>
              </div>
              <button
                type="button"
                onClick={onCancel}
                disabled={canceling}
                className="studio-btn-secondary mt-1 inline-flex h-10 items-center justify-center gap-2 px-4 text-[13px] cursor-pointer disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>{canceling ? 'Canceling…' : 'Cancel'}</span>
              </button>
            </div>
          )}

        {selectedTake && selectedTake.status === 'running' && !pollError && (
          <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-[16px] font-medium text-[var(--ink)]">Creating</p>
              <p className="font-mono text-[13px] tabular-nums text-[var(--muted)]">
                {formatElapsed(selectedTake.createdAt, nowMs)}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={canceling}
              className="studio-btn-secondary mt-1 inline-flex h-10 items-center justify-center gap-2 px-4 text-[13px] cursor-pointer disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>{canceling ? 'Canceling…' : 'Cancel'}</span>
            </button>
          </div>
        )}

        {selectedTake && selectedTake.status === 'done' && (
          <div className="relative h-full w-full bg-black">{doneContent}</div>
        )}

        {selectedTake && selectedTake.status === 'failed' && (
          <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="h-6 w-6 text-[var(--danger)]" strokeWidth={1.5} aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-[15px] font-medium text-[var(--ink)]">
                {selectedTake.errorMessage || failedFallbackMessage}
              </p>
              {refundText && (
                <p className="font-mono text-[13px] tabular-nums text-[var(--ok)]">
                  {refundText}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onTryAgain}
              disabled={retryDisabled}
              className="studio-btn-secondary inline-flex h-10 items-center justify-center gap-2 px-4 text-[13px] cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        )}

        {flyingPrompt && (
          <div
            key={flyingPrompt.id}
            aria-hidden="true"
            className="video-prompt-fly pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-6 text-center"
          >
            <p className="max-w-[85%] text-[16px] font-medium leading-snug text-[var(--ink)]">
              {flyingPrompt.text}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
