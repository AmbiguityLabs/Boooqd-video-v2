import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { ModelLogo } from '../ModelLogo';
import { GenerateButton } from './GenerateButton';
import type { PrimaryActionState } from './studioUtils';
import { useFocusTrap } from '../../lib/useFocusTrap';
import type { UploadedRef } from '../../types/studio';

interface FullScreenPromptEditorProps {
  open: boolean;
  kind: 'video' | 'image';
  modelId?: string | null;
  modelName: string;
  metaLabel?: string;
  prompt: string;
  placeholder: string;
  onChange: (value: string) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onClose: () => void;
  onGenerate: () => void;
  generateState: PrimaryActionState;
  generating: boolean;
  uploads?: UploadedRef[];
  maxUploads?: number;
  isUploading?: boolean;
  uploadingPct?: number | null;
  onTriggerUpload?: () => void;
  onRemoveUpload?: (key: string) => void;
  getUploadLabel?: (ref: UploadedRef, idx: number) => string;
}

export function FullScreenPromptEditor({
  open,
  kind,
  modelId,
  modelName,
  metaLabel,
  prompt,
  placeholder,
  onChange,
  onPaste,
  onClose,
  onGenerate,
  generateState,
  generating,
  uploads = [],
  maxUploads = 0,
  isUploading = false,
  uploadingPct = null,
  onTriggerUpload,
  onRemoveUpload,
  getUploadLabel,
}: FullScreenPromptEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useFocusTrap(containerRef, open, onClose);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      const end = el.value.length;
      try {
        el.setSelectionRange(end, end);
      } catch {
        // Ignore selection errors on unsupported browsers
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const canAttach = maxUploads > 0 && Boolean(onTriggerUpload);
  const title = kind === 'video' ? 'Video prompt' : 'Image prompt';
  const subtitle = [modelName, metaLabel].filter(Boolean).join(' · ');

  const handleGenerate = () => {
    if (generateState.disabled) return;
    onClose();
    onGenerate();
  };

  return createPortal(
    <div
      ref={containerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="slab-opaque-slate isolate fixed inset-0 z-[110] flex h-[100dvh] w-full flex-col bg-[#0B0B0D] text-[var(--ink)] outline-none"
    >
      {/* Header */}
      <header className="slab-opaque-metal flex shrink-0 items-center justify-between gap-3 border-b border-dotted border-white/14 bg-[#111114] px-4 pb-3 pt-[max(14px,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-dotted border-white/14 bg-white/[0.06]">
            <ModelLogo modelId={modelId} modelName={modelName} kind={kind} size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)]">
              {title}
            </h2>
            {subtitle && (
              <p className="truncate font-mono text-[11px] tabular-nums text-[var(--muted)]">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {prompt.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                textareaRef.current?.focus();
              }}
              aria-label="Clear prompt"
              title="Clear prompt"
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border-0 bg-white/[0.06] px-3 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:bg-white/[0.11] hover:text-[var(--ink)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-[10px] border-0 bg-white/[0.09] px-3.5 text-[13px] font-semibold text-[var(--ink)] transition-colors hover:bg-white/[0.15] cursor-pointer"
          >
            Done
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prompt editor"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border-0 bg-white/[0.05] text-[var(--muted)] transition-colors hover:bg-white/[0.11] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main writing canvas */}
      <div className="mx-auto flex min-h-0 w-full max-w-[920px] flex-1 flex-col gap-3 px-4 py-4 sm:px-6 sm:py-6">
        {uploads.length > 0 && (
          <div className="no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto pb-1">
            {uploads.map((ref, idx) => {
              const label = getUploadLabel ? getUploadLabel(ref, idx) : ref.name;
              return (
                <div
                  key={ref.key}
                  className="flex h-11 shrink-0 items-center gap-2 overflow-hidden rounded-[10px] border-0 bg-white/[0.07] pl-1.5 pr-1"
                >
                  {ref.previewUrl ? (
                    <img
                      src={ref.previewUrl}
                      alt={label}
                      className="h-8 w-8 rounded-[6px] object-cover"
                    />
                  ) : kind === 'video' ? (
                    <ImagePlus className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
                  )}
                  <span className="max-w-[120px] truncate text-[12px] font-medium text-[var(--ink-secondary)]">
                    {label}
                  </span>
                  {onRemoveUpload && (
                    <button
                      type="button"
                      onClick={() => onRemoveUpload(ref.key)}
                      aria-label={`Remove ${label}`}
                      className="flex h-8 w-8 items-center justify-center rounded-[7px] border-0 text-[var(--muted)] hover:bg-white/[0.1] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <label htmlFor="fullscreen-prompt-textarea" className="sr-only">
          {title}
        </label>
        <div className="relative min-h-0 flex-1">
          {prompt.length === 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1 right-1 top-1 flex items-center gap-2.5 text-[16px] leading-relaxed text-[var(--text-muted)] sm:text-[19px]"
            >
              <ModelLogo modelId={modelId} modelName={modelName} kind={kind} size={22} />
              <span className="truncate">{placeholder}</span>
            </div>
          )}
          <textarea
            id="fullscreen-prompt-textarea"
            ref={textareaRef}
            dir="auto"
            value={prompt}
            onChange={(e) => onChange(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !generateState.disabled) {
                e.preventDefault();
                handleGenerate();
              }
            }}
            placeholder=""
            className="h-full w-full resize-none border-0 bg-transparent px-1 py-1 text-[16px] leading-relaxed text-[var(--ink)] focus:outline-none sm:text-[19px]"
          />
        </div>
      </div>

      {/* Footer toolbar */}
      <footer className="slab-opaque-metal shrink-0 border-t border-dotted border-white/14 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-[920px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {canAttach && (
              <button
                type="button"
                onClick={onTriggerUpload}
                disabled={isUploading || uploads.length >= maxUploads}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] border-0 bg-white/[0.07] px-3.5 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-white/[0.12] hover:text-[var(--ink)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isUploading ? (
                  <span className="font-mono text-[11px] tabular-nums text-[var(--accent)]">
                    {uploadingPct ?? 0}%
                  </span>
                ) : (
                  <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                )}
                <span>{kind === 'video' ? 'Add frame' : 'Add reference'}</span>
              </button>
            )}
            <span className="font-mono text-[11.5px] tabular-nums text-[var(--text-muted)]">
              {prompt.length.toLocaleString('en-US')} chars
            </span>
          </div>

          <div className="w-full sm:w-auto sm:min-w-[190px]">
            <GenerateButton
              state={generateState}
              loading={generating}
              onClick={handleGenerate}
            />
          </div>
        </div>
      </footer>
    </div>,
    document.body,
  );
}
