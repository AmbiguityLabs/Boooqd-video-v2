import React, { useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { formatElapsed, type StudioTakeBase } from './studioUtils';
import { SCREEN_ART } from '../../lib/studioAssets';

function parseAspectRatio(value: string): { w: number; h: number } {
  const parts = value.split(':').map((n) => Number(n));
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    return { w: parts[0], h: parts[1] };
  }
  return { w: 16, h: 9 };
}

export function StudioFrame({
  kind = 'video',
  aspectRatio,
  maxHeightCss,
  selectedTake,
  pollError,
  nowMs,
  canceling,
  refundText,
  retryDisabled,
  flyingPrompt,
  failedFallbackMessage,
  onCancel,
  onRetryPoll,
  onTryAgain,
  idleOverlay,
  doneContent,
}: {
  kind?: 'video' | 'image';
  aspectRatio: string;
  maxHeightCss?: string;
  selectedTake: StudioTakeBase | null;
  pollError: boolean;
  nowMs: number;
  canceling: boolean;
  refundText: string | null;
  retryDisabled: boolean;
  flyingPrompt: { id: number; text: string } | null;
  failedFallbackMessage: string;
  onCancel: () => void;
  onRetryPoll: (jobId: string) => void;
  onTryAgain: () => void;
  idleOverlay?: React.ReactNode;
  doneContent: React.ReactNode;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  const ratio = parseAspectRatio(aspectRatio);
  const idleCopy = kind === 'image' ? 'Your image appears here' : 'Your video appears here';
  const stageArt = kind === 'image' ? SCREEN_ART.imageStudio : SCREEN_ART.videoStudio;

  return (
    <div className="studio-frame-stage" style={maxHeightCss ? { maxHeight: maxHeightCss } : undefined}>
      <div
        className="studio-frame-box short-h-compact-frame cinema-frame-sheen relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-none border border-white/15 bg-black/55 backdrop-blur-md"
        style={{
          aspectRatio: `${ratio.w} / ${ratio.h}`,
          width: `min(100cqw, calc(100cqh * ${ratio.w} / ${ratio.h}))`,
        }}
      >
        {!selectedTake && (
          <>
            <img
              src={stageArt.src}
              alt={stageArt.alt}
              referrerPolicy="no-referrer"
              style={{ objectPosition: stageArt.position }}
              className="video-frame-reveal pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div aria-hidden="true" className="cinema-vignette pointer-events-none absolute inset-0" />
            {idleOverlay ? (
              idleOverlay
            ) : (
              <div className="cinema-glass-caption absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 px-5 py-3.5 text-left">
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-[13px] font-medium text-[var(--ink)]">
                    {stageArt.title}
                  </p>
                  <p className="truncate text-[12px] text-[var(--ink-secondary)]">
                    {stageArt.significance}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-[12px] font-medium tabular-nums text-[var(--ink)]">
                    {aspectRatio}
                  </p>
                  <p className="hidden text-[12px] text-[var(--ink-secondary)] sm:block">
                    {idleCopy}
                  </p>
                </div>
              </div>
            )}
          </>
        )}

        {selectedTake && selectedTake.status !== 'done' && (
          <>
            <img
              src={stageArt.src}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              style={{ objectPosition: stageArt.position }}
              className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-20 blur-md"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-black/55"
            />
          </>
        )}

        {selectedTake && (selectedTake.status === 'queued' || selectedTake.status === 'sending') && (
          <div className="relative z-10 flex w-full max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-[16px] font-medium text-[var(--ink)]">In queue</p>
              <p className="font-mono text-[14px] tabular-nums text-[var(--muted)]">
                {formatElapsed(selectedTake.createdAt, nowMs)}
              </p>
            </div>
            {pollError && (
              <div className="flex flex-col items-center gap-2 pt-1">
                <p className="text-[12px] text-[var(--warn)]">Status check interrupted.</p>
                <button
                  type="button"
                  onClick={() => onRetryPoll(selectedTake.id)}
                  className="studio-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 px-4 text-[14px] cursor-pointer sm:min-h-[40px]"
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}
            {confirmCancel ? (
              <div className="mt-1 flex flex-col items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line-strong)] bg-[var(--surface-elevated)] px-4 py-3">
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Cancel this job? Credits will be refunded if canceled in time.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={canceling}
                    onClick={() => {
                      setConfirmCancel(false);
                      onCancel();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-control)] bg-[var(--danger)] px-4 text-[14px] font-semibold text-[var(--accent-ink)] cursor-pointer disabled:bg-[var(--surface-elevated)] disabled:text-[var(--muted)] sm:min-h-[40px]"
                  >
                    {canceling ? 'Canceling…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="studio-btn-secondary inline-flex min-h-[44px] items-center px-4 text-[14px] cursor-pointer sm:min-h-[40px]"
                  >
                    Keep
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="studio-btn-secondary mt-1 inline-flex min-h-[44px] items-center gap-1.5 px-4 text-[14px] cursor-pointer sm:min-h-[40px]"
              >
                <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        )}

        {selectedTake && selectedTake.status === 'running' && (
          <div className="relative z-10 flex w-full max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" strokeWidth={1.6} aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-[16px] font-medium text-[var(--ink)]">Creating…</p>
              <p className="font-mono text-[14px] tabular-nums text-[var(--muted)]">
                {formatElapsed(selectedTake.createdAt, nowMs)}
              </p>
            </div>
            {pollError && (
              <div className="flex flex-col items-center gap-2 pt-1">
                <p className="text-[12px] text-[var(--warn)]">Status check interrupted.</p>
                <button
                  type="button"
                  onClick={() => onRetryPoll(selectedTake.id)}
                  className="studio-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 px-4 text-[14px] cursor-pointer sm:min-h-[40px]"
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}
            <div className="h-1 w-40 overflow-hidden rounded-full bg-[var(--surface-elevated)]" aria-hidden="true">
              <div className="video-shimmer-opacity h-full w-full bg-[var(--accent)]/60" />
            </div>
          </div>
        )}

        {selectedTake && selectedTake.status === 'failed' && (
          <div className="relative z-10 flex w-full max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="h-6 w-6 text-[var(--danger)]" strokeWidth={1.6} aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-[16px] font-medium text-[var(--ink)]">
                {selectedTake.errorMessage || failedFallbackMessage}
              </p>
              {refundText && (
                <p className="font-mono text-[14px] tabular-nums text-[var(--ok)]">
                  {refundText}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onTryAgain}
              disabled={retryDisabled}
              className="studio-btn-secondary mt-1 inline-flex min-h-[44px] items-center px-5 text-[14px] cursor-pointer sm:min-h-[40px]"
            >
              Try again
            </button>
          </div>
        )}

        {selectedTake && selectedTake.status === 'done' && doneContent}

        {flyingPrompt && (
          <div
            key={flyingPrompt.id}
            aria-hidden="true"
            dir="auto"
            className="video-prompt-fly pointer-events-none absolute inset-x-6 bottom-6 z-20 mx-auto max-w-[80%] truncate rounded-[var(--radius-control)] border border-[var(--line-strong)] bg-[var(--overlay-scrim)] px-3.5 py-2 text-center text-[14px] text-[var(--ink)]"
          >
            {flyingPrompt.text}
          </div>
        )}
      </div>
    </div>
  );
}
