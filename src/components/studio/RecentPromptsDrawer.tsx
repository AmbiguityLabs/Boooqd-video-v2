import React from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import type { RecentPromptEntry, StudioKind } from '../../lib/studioConvenience';
import { BottomSheet } from '../BottomSheet';
import { ModelLogo } from '../ModelLogo';

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function RecentPromptsDrawer({
  open,
  kind,
  items,
  onSelect,
  onClear,
  onClose,
}: {
  open: boolean;
  kind: StudioKind;
  items: RecentPromptEntry[];
  onSelect: (entry: RecentPromptEntry) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();

  return (
    <BottomSheet
      open={open}
      title={t('studio.recentPrompts')}
      subtitle={`${items.length} saved locally`}
      badge={<Clock className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
      onClose={onClose}
    >
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-dotted border-white/14 bg-white/[0.04] text-[var(--muted)]">
            <Clock className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-[var(--ink)]">
            {t('studio.recentEmptyTitle')}
          </p>
          <p className="max-w-xs text-[12.5px] leading-relaxed text-[var(--muted)]">
            {t('studio.recentEmptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
              <span>{t('studio.clearHistory')}</span>
            </button>
          </div>

          <div className="space-y-2">
            {items.map((entry, idx) => (
              <button
                key={`${entry.savedAt}-${idx}`}
                type="button"
                onClick={() => {
                  onSelect(entry);
                  onClose();
                }}
                className="studio-modal-row flex w-full flex-col gap-2 p-3 text-left cursor-pointer"
              >
                <p
                  dir="auto"
                  className="line-clamp-3 text-[13.5px] leading-snug text-[var(--ink)]"
                >
                  {entry.prompt}
                </p>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--muted)]">
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <ModelLogo
                      modelId={entry.modelId}
                      modelName={entry.modelName}
                      kind={kind}
                      size={14}
                    />
                    <span className="truncate">{entry.modelName || entry.modelId}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatRelativeTime(entry.savedAt)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
