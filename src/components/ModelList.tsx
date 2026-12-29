import React, { useMemo } from 'react';
import { Check, Search, X } from 'lucide-react';
import type { CatalogImageModel, VideoModelSummary } from '../types/studio';
import { resolveModelLogo } from '../lib/modelLogos';
import { formatModelName } from '../lib/schema';
import { ModelLogo } from './ModelLogo';
import { EmptyState, ErrorState, Skeleton } from './States';

function formatBdt(amount: number): string {
  return `৳${amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface ModelListItem {
  id: string;
  kind: 'video' | 'image';
  name: string;
  enabled: boolean;
  capabilities: string[];
  priceRange: string | null;
}

export function buildVideoModelListItems(models: VideoModelSummary[]): ModelListItem[] {
  return models.map((m) => {
    const caps: string[] = [];
    const modes = m.input_modes || [];
    if (modes.includes('text')) caps.push('Text');
    if (modes.includes('image') || modes.includes('frames') || modes.includes('reference')) caps.push('Image');
    if (modes.includes('audio') || m.capabilities?.audio) caps.push('Audio');
    return {
      id: m.id,
      kind: 'video',
      name: (m.name && m.name.trim()) || formatModelName(m.id),
      enabled: m.enabled,
      capabilities: caps,
      priceRange: null,
    };
  });
}

export function buildImageModelListItems(models: CatalogImageModel[]): ModelListItem[] {
  return models.map((m) => {
    const min = m.pricing?.min_bdt;
    const max = m.pricing?.max_bdt;
    let priceRange: string | null = null;
    if (typeof min === 'number' && typeof max === 'number') {
      priceRange = min === max ? formatBdt(min) : `${formatBdt(min)}–${formatBdt(max)}`;
    } else if (typeof min === 'number') {
      priceRange = formatBdt(min);
    }
    return {
      id: m.id,
      kind: 'image',
      name: formatModelName(m.id),
      enabled: m.enabled,
      capabilities: ['Image'],
      priceRange,
    };
  });
}

export function ModelList({
  items,
  selectedId,
  highlightedIndex,
  onHighlight,
  onSelect,
  query,
  onQueryChange,
  searchPlaceholder = 'Search models…',
  showTypeFilter = false,
  typeFilter = 'all',
  onTypeFilterChange,
  loading = false,
  error = null,
  onRetry,
  searchInputRef,
  emptyTitle = 'No models found',
  emptyDescription = 'Try a different keyword or filter.',
  onClearFilters,
  onKeyDown,
}: {
  items: ModelListItem[];
  selectedId?: string | null;
  highlightedIndex?: number;
  onHighlight?: (index: number) => void;
  onSelect: (item: ModelListItem) => void;
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder?: string;
  showTypeFilter?: boolean;
  typeFilter?: 'all' | 'video' | 'image';
  onTypeFilterChange?: (filter: 'all' | 'video' | 'image') => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  emptyTitle?: string;
  emptyDescription?: string;
  onClearFilters?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const sortedItems = useMemo(() => {
    const enabled = items.filter((item) => item.enabled);
    const disabled = items.filter((item) => !item.enabled);
    return [...enabled, ...disabled];
  }, [items]);

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 px-4 pb-8 pt-4 sm:px-6">
      <div className="flex flex-col gap-3">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--muted)]"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="studio-input h-[44px] w-full pl-10 pr-11 text-[14px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Clear search"
              className="absolute right-0 flex h-[44px] w-[44px] items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            </button>
          )}
        </div>

        {showTypeFilter && onTypeFilterChange && (
          <div className="flex items-center gap-2" role="tablist" aria-label="Filter models by type">
            {(['all', 'video', 'image'] as const).map((tab) => {
              const label = tab === 'all' ? 'All' : tab === 'video' ? 'Video' : 'Image';
              const active = typeFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-selected={active}
                  onClick={() => onTypeFilterChange(tab)}
                  className="studio-chip cursor-pointer"
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[64px] w-full rounded-[10px]" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry || (() => undefined)} />
      ) : sortedItems.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={
            onClearFilters
              ? { label: 'Reset filters', onClick: onClearFilters }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2" role="listbox">
          {sortedItems.map((item, idx) => {
            const isSelected = selectedId != null && item.id === selectedId;
            const isHighlighted = highlightedIndex === idx;
            const logoInfo = resolveModelLogo(item.id, item.name);
            const metaParts = [
              ...(logoInfo ? [logoInfo.company] : []),
              item.kind === 'video' ? 'Video' : 'Image',
              ...item.capabilities.filter((c) => c.toLowerCase() !== item.kind),
            ];
            return (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                role="option"
                aria-selected={isSelected || isHighlighted}
                disabled={!item.enabled}
                data-selected={isSelected || isHighlighted}
                onMouseEnter={() => onHighlight?.(idx)}
                onClick={() => {
                  if (item.enabled) onSelect(item);
                }}
                className={`studio-modal-row flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-left ${
                  item.enabled
                    ? 'cursor-pointer'
                    : 'cursor-not-allowed bg-[var(--surface-elevated)] text-[var(--muted)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border bg-[var(--bg)] ${
                      isSelected
                        ? 'border-[var(--accent-border)]'
                        : 'border-[var(--line)]'
                    }`}
                  >
                    <ModelLogo
                      modelId={item.id}
                      modelName={item.name}
                      kind={item.kind}
                      size={20}
                      muted={!item.enabled}
                    />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[13.5px] font-semibold tracking-[-0.01em] ${
                        item.enabled ? 'text-[var(--ink)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      {item.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--muted)]">
                      <span>{metaParts.join(' · ')}</span>
                      {item.priceRange && (
                        <span className="font-mono tabular-nums text-[var(--ink-secondary)]">
                          {item.priceRange}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!item.enabled ? (
                  <span className="shrink-0 text-[11px] font-medium text-[var(--muted)]">
                    Unavailable
                  </span>
                ) : isSelected ? (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]">
                    <Check
                      className="h-3.5 w-3.5"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
