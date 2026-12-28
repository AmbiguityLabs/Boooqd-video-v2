import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { IconSlidersMatrix } from './StudioIcons';
import { ChipButton } from './ui/Primitives';

export interface PickerModelOption {
  id: string;
  name: string;
  family: string;
  enabled: boolean;
  capabilities: string[];
  subtitle?: string;
}

interface ModelPickerProps {
  label: string;
  models: PickerModelOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  totalCatalogCount?: number;
  loading?: boolean;
  placement?: 'down' | 'up';
  triggerClassName?: string;
  customTrigger?: (args: {
    selected: PickerModelOption | null;
    loading: boolean;
    open: boolean;
    toggle: () => void;
  }) => React.ReactNode;
}

function modelMonogram(name: string): string {
  const parts = name.trim().split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function ModelPicker({
  label,
  models,
  selectedId,
  onSelect,
  totalCatalogCount,
  loading = false,
  placement = 'down',
  triggerClassName = '',
  customTrigger,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [capFilter, setCapFilter] = useState<string>('all');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const enabledModels = useMemo(() => models.filter((m) => m.enabled), [models]);
  const selected = enabledModels.find((m) => m.id === selectedId) || enabledModels[0] || null;

  const families = useMemo(() => {
    const set = new Set(enabledModels.map((m) => m.family).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [enabledModels]);

  const capabilities = useMemo(() => {
    const set = new Set<string>();
    for (const m of enabledModels) {
      for (const c of m.capabilities) set.add(c);
    }
    return ['all', ...Array.from(set).sort().slice(0, 6)];
  }, [enabledModels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enabledModels.filter((m) => {
      if (familyFilter !== 'all' && m.family !== familyFilter) return false;
      if (capFilter !== 'all' && !m.capabilities.includes(capFilter)) return false;
      if (q && !`${m.name} ${m.id} ${m.family} ${m.capabilities.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [capFilter, enabledModels, familyFilter, search]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onOutside);
    const t = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onOutside);
      window.clearTimeout(t);
    };
  }, [open]);

  const panelBody = (
    <>
      <div className="p-3 border-b border-[var(--border)] flex items-center gap-2.5 bg-[var(--rail)]">
        <Search className="w-4 h-4 text-[var(--muted)] shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <input
          ref={searchRef}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter models..."
          aria-label="Filter models"
          className="flex-1 min-w-0 bg-transparent text-[13px] text-white placeholder:text-[var(--subtle)] focus:shadow-none"
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="text-[var(--muted)] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {families.length > 2 || capabilities.length > 2 ? (
        <div className="px-3 py-2 border-b border-[var(--border)] space-y-2 bg-[var(--surface)]">
          {families.length > 2 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {families.map((fam) => (
                <ChipButton key={fam} active={familyFilter === fam} onClick={() => setFamilyFilter(fam)}>
                  {fam === 'all' ? 'All' : fam}
                </ChipButton>
              ))}
            </div>
          ) : null}
          {capabilities.length > 2 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {capabilities.map((cap) => (
                <ChipButton key={cap} active={capFilter === cap} onClick={() => setCapFilter(cap)}>
                  {cap === 'all' ? 'All modes' : cap.replace(/_/g, ' ')}
                </ChipButton>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="px-3 pt-2.5 pb-1 flex items-center justify-between text-[11px] font-medium text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <IconSlidersMatrix size={12} className="text-[var(--accent)]" />
          <span>Model index</span>
        </span>
        <span className="tabular-nums">{filtered.length}</span>
      </div>

      <div className="max-h-[320px] overflow-y-auto divide-y divide-[var(--border)]" role="listbox" aria-label={label}>
        {filtered.length === 0 ? (
          <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
            No enabled models match this filter.
          </p>
        ) : (
          filtered.map((model, idx) => {
            const active = model.id === selected?.id;
            return (
              <button
                key={model.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onSelect(model.id);
                  setOpen(false);
                }}
                className={`relative w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left studio-transition cursor-pointer ${
                  active ? 'bg-[var(--surface-2)] text-white' : 'hover:bg-white/[0.04] text-white'
                }`}
              >
                {active ? (
                  <span
                    className="absolute left-0 top-0 bottom-0 w-[2px] bg-[var(--accent)]"
                    aria-hidden="true"
                  />
                ) : null}
                <div className="min-w-0 flex-1 flex items-start gap-2.5">
                  <span className="text-[11px] tabular-nums text-[var(--subtle)] pt-0.5 w-5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold truncate">{model.name}</p>
                    <p className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                      {model.family}
                      {model.capabilities.length > 0
                        ? ` · ${model.capabilities.slice(0, 2).map((c) => c.replace(/_/g, ' ')).join(' / ')}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Right-anchored geometric monogram / check */}
                <div className="flex items-center gap-2 shrink-0">
                  {active ? (
                    <Check className="w-4 h-4 text-[var(--accent)]" strokeWidth={2.25} aria-hidden="true" />
                  ) : (
                    <span className="text-[10px] font-bold font-display text-[var(--muted)] px-1.5 py-0.5 rounded-[2px] bg-[var(--raised)] border border-[var(--border)]">
                      {modelMonogram(model.name)}
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      {typeof totalCatalogCount === 'number' && totalCatalogCount > enabledModels.length ? (
        <div className="px-3.5 py-2 border-t border-[var(--border)] text-[11px] text-[var(--muted)] tabular-nums bg-[var(--rail)]">
          {enabledModels.length} of {totalCatalogCount} live
        </div>
      ) : null}
    </>
  );

  return (
    <div ref={wrapperRef} className="relative">
      {customTrigger ? (
        customTrigger({ selected, loading, open, toggle: () => setOpen((v) => !v) })
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={loading || enabledModels.length === 0}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={label}
          className={`w-full flex items-center justify-between gap-2 h-10 px-3 rounded-[4px] bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[13px] text-white studio-transition cursor-pointer disabled:opacity-50 ${triggerClassName}`}
        >
          <span className="truncate font-semibold">
            {loading ? 'Loading...' : selected ? selected.name : 'No enabled models'}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[var(--muted)] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      )}

      {open ? (
        <div
          className={`hidden md:block absolute z-40 left-0 w-[340px] max-w-[90vw] bg-[var(--surface)] border border-[var(--border-strong)] rounded-[6px] studio-shadow animate-popover overflow-hidden ${
            placement === 'up' ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]'
          }`}
        >
          {panelBody}
        </div>
      ) : null}

      {open ? (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/78"
          role="dialog"
          aria-modal="true"
          aria-label={label}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full bg-[var(--surface)] border-t border-[var(--border-strong)] rounded-t-[8px] studio-shadow animate-sheet max-h-[82dvh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
              <span className="text-[14px] font-bold text-white font-display uppercase tracking-wide">{label}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close model picker"
                className="w-8 h-8 inline-flex items-center justify-center rounded-[4px] text-[var(--muted)] hover:text-white"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            {panelBody}
          </div>
        </div>
      ) : null}
    </div>
  );
}
