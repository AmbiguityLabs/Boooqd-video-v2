import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Clapperboard, Image as ImageIcon, Search, X } from 'lucide-react';
import { deriveImageFamily, formatModelName } from '../lib/schema';
import type { CatalogImageModel, VideoModelSummary } from '../types/studio';
import { StudioDialog } from './ShellChrome';
import { ErrorState, Skeleton } from './States';

type SearchFilter = 'all' | 'video' | 'image';

interface ModelEntry {
  id: string;
  title: string;
  sub: string;
  kind: 'video' | 'image';
  enabled: boolean;
}

interface ModelSearchProps {
  open: boolean;
  onClose: () => void;
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  catalogLoaded: boolean;
  catalogError: string | null;
  onRetryCatalog: () => void;
  onSelectModel: (kind: 'video' | 'image', id: string) => void;
}

export function ModelSearch({
  open,
  onClose,
  videoModels,
  imageModels,
  catalogLoaded,
  catalogError,
  onRetryCatalog,
  onSelectModel,
}: ModelSearchProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<ModelEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const videos: ModelEntry[] =
      filter === 'image'
        ? []
        : videoModels
            .filter(
              (m) =>
                !q ||
                m.name.toLowerCase().includes(q) ||
                m.family.toLowerCase().includes(q) ||
                m.id.toLowerCase().includes(q),
            )
            .map((m) => ({
              id: m.id,
              title: m.name,
              sub: `${m.family} · Video`,
              kind: 'video',
              enabled: Boolean(m.enabled),
            }));

    const images: ModelEntry[] =
      filter === 'video'
        ? []
        : imageModels
            .filter(
              (m) =>
                !q ||
                m.id.toLowerCase().includes(q) ||
                formatModelName(m.id).toLowerCase().includes(q) ||
                deriveImageFamily(m.id).toLowerCase().includes(q),
            )
            .map((m) => ({
              id: m.id,
              title: formatModelName(m.id),
              sub: `${deriveImageFamily(m.id)} · Image`,
              kind: 'image',
              enabled: Boolean(m.enabled),
            }));

    return [...videos, ...images];
  }, [query, filter, videoModels, imageModels]);

  // Reset active selection to first enabled item whenever query, filter, or open changes
  useEffect(() => {
    if (!open) return;
    const firstEnabled = items.findIndex((i) => i.enabled);
    setActiveIndex(firstEnabled >= 0 ? firstEnabled : -1);
  }, [open, query, filter, items]);

  // Keep keyboard-selected item scrolled into view
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const moveSelection = (delta: 1 | -1) => {
    if (!items.length) return;
    const len = items.length;
    let cursor = activeIndex;
    for (let step = 0; step < len; step += 1) {
      cursor = (cursor + delta + len) % len;
      if (items[cursor].enabled) {
        setActiveIndex(cursor);
        return;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.key === 'Enter' && activeIndex >= 0 && items[activeIndex]?.enabled) {
      e.preventDefault();
      const target = items[activeIndex];
      onClose();
      onSelectModel(target.kind, target.id);
    }
  };

  return (
    <StudioDialog
      open={open}
      title="Search models"
      subtitle="Jump directly to any video or image model"
      badge={<Search className="h-[18px] w-[18px]" strokeWidth={1.75} />}
      onClose={onClose}
    >
      <div className="space-y-5" onKeyDown={handleKeyDown}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--muted)]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models…"
              aria-label="Search models"
              className="studio-input h-12 w-full pl-12 pr-12 text-[15px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="studio-segmented w-fit shrink-0" role="tablist" aria-label="Filter models">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'video', label: 'Video' },
                { id: 'image', label: 'Image' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`studio-seg-btn ${
                  filter === tab.id
                    ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Distinct states: loading, catalog error (with Retry), empty search, results */}
        {!catalogLoaded ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-[72px] w-full rounded-[var(--radius-panel)]" />
            ))}
          </div>
        ) : catalogError ? (
          <ErrorState
            message={catalogError}
            onRetry={onRetryCatalog}
            retryLabel="Retry"
          />
        ) : items.length === 0 ? (
          <div className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center">
            <p className="text-[14.5px] text-[var(--muted)]">No matching models found.</p>
          </div>
        ) : (
          <div
            role="listbox"
            aria-label="Model results"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {items.map((item, idx) => {
              const isSelected = idx === activeIndex && item.enabled;
              return (
                <button
                  key={`${item.kind}:${item.id}`}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={!item.enabled}
                  onMouseEnter={() => {
                    if (item.enabled) setActiveIndex(idx);
                  }}
                  onClick={() => {
                    if (!item.enabled) return;
                    onClose();
                    onSelectModel(item.kind, item.id);
                  }}
                  data-selected={isSelected}
                  className={`studio-card flex min-h-[68px] items-center justify-between gap-3 p-4 text-left ${
                    item.enabled
                      ? isSelected
                        ? 'cursor-pointer border-[var(--accent)] bg-[var(--surface-elevated)]'
                        : 'cursor-pointer'
                      : 'cursor-not-allowed opacity-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]">
                      {item.kind === 'video' ? (
                        <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {item.enabled ? item.sub : `${item.sub} · Unavailable`}
                      </p>
                    </div>
                  </div>
                  {item.enabled ? (
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <span className="shrink-0 text-[12px] font-medium text-[var(--warn)]">
                      Unavailable
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </StudioDialog>
  );
}
