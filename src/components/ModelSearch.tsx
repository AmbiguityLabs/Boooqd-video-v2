import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { CatalogImageModel, VideoModelSummary } from '../types/studio';
import { StudioDialog } from './ShellChrome';
import {
  buildImageModelListItems,
  buildVideoModelListItems,
  ModelList,
} from './ModelList';

type SearchFilter = 'all' | 'video' | 'image';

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
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const videos = filter === 'image' ? [] : buildVideoModelListItems(videoModels);
    const images = filter === 'video' ? [] : buildImageModelListItems(imageModels);
    const merged = [...videos, ...images];
    if (!q) return merged;
    return merged.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.kind.includes(q),
    );
  }, [query, filter, videoModels, imageModels]);

  const orderedItems = useMemo(() => {
    const enabled = items.filter((i) => i.enabled);
    const disabled = items.filter((i) => !i.enabled);
    return [...enabled, ...disabled];
  }, [items]);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const firstEnabled = orderedItems.findIndex((i) => i.enabled);
    setActiveIndex(firstEnabled >= 0 ? firstEnabled : -1);
  }, [open, query, filter, orderedItems.length]);

  const moveSelection = (delta: 1 | -1) => {
    if (!orderedItems.length) return;
    const len = orderedItems.length;
    let cursor = activeIndex;
    for (let step = 0; step < len; step += 1) {
      cursor = (cursor + delta + len) % len;
      if (orderedItems[cursor]?.enabled) {
        setActiveIndex(cursor);
        return;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.key === 'Enter' && activeIndex >= 0 && orderedItems[activeIndex]?.enabled) {
      e.preventDefault();
      const target = orderedItems[activeIndex];
      onClose();
      onSelectModel(target.kind, target.id);
    }
  };

  return (
    <StudioDialog
      open={open}
      title="Search models"
      badge={<Search className="h-4 w-4" strokeWidth={1.6} />}
      fullBleed
      onClose={onClose}
    >
      <ModelList
        items={orderedItems}
        highlightedIndex={activeIndex}
        onHighlight={(idx) => {
          if (orderedItems[idx]?.enabled) setActiveIndex(idx);
        }}
        onSelect={(item) => {
          onClose();
          onSelectModel(item.kind, item.id);
        }}
        query={query}
        onQueryChange={setQuery}
        showTypeFilter
        typeFilter={filter}
        onTypeFilterChange={setFilter}
        loading={!catalogLoaded}
        error={catalogError}
        onRetry={onRetryCatalog}
        searchInputRef={inputRef}
        onKeyDown={handleKeyDown}
        onClearFilters={
          query || filter !== 'all'
            ? () => {
                setQuery('');
                setFilter('all');
              }
            : undefined
        }
      />
    </StudioDialog>
  );
}
