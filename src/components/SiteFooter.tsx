import React from 'react';
import type { CatalogImageModel, VideoModelSummary } from '../types/studio';
import { BrandLogo } from './BrandLogo';
import type { AppRoute } from './ShellChrome';

/** Exact Higgsfield multi-column footer skeleton branded with BookvoidBd origami logo */
export function SiteFooter({
  videoModels,
  imageModels,
  onNavigate,
  onSelectVideoModel,
  onSelectImageModel,
}: {
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  onNavigate: (route: AppRoute) => void;
  onSelectVideoModel: (id: string) => void;
  onSelectImageModel: (id: string) => void;
}) {
  return (
    <footer className="border-t border-[var(--line)] bg-[var(--surface)]/70 pt-12 pb-32 text-[13px]">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-6">
          {/* Brand Column */}
          <div className="col-span-2 sm:col-span-3 lg:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <BrandLogo variant="mark" className="h-9 w-9" />
              <span className="text-[20px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
                boooqd
              </span>
            </div>
            <p className="max-w-xs text-[13px] leading-relaxed text-[var(--muted)]">
              Prepaid AI video and image creative suite built for instant BDT credits via bKash and Nagad.
            </p>
          </div>

          {/* Create */}
          <div className="space-y-3">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
              Create
            </h3>
            <ul className="space-y-2 text-[var(--muted)]">
              <li>
                <button type="button" onClick={() => onNavigate('video')} className="hover:text-[var(--ink)] cursor-pointer">
                  AI Video Studio
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('image')} className="hover:text-[var(--ink)] cursor-pointer">
                  AI Image Engine
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('library')} className="hover:text-[var(--ink)] cursor-pointer">
                  Library &amp; History
                </button>
              </li>
            </ul>
          </div>

          {/* Video Models */}
          <div className="space-y-3">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
              Video Models
            </h3>
            <ul className="space-y-2 text-[var(--muted)]">
              {videoModels.length > 0 ? (
                videoModels.slice(0, 5).map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onSelectVideoModel(m.id)}
                      className="truncate max-w-full hover:text-[var(--ink)] cursor-pointer text-left"
                    >
                      {m.name}
                    </button>
                  </li>
                ))
              ) : (
                <li>
                  <button type="button" onClick={() => onNavigate('video')} className="hover:text-[var(--ink)] cursor-pointer">
                    Explore video models
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Image Models */}
          <div className="space-y-3">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
              Image Models
            </h3>
            <ul className="space-y-2 text-[var(--muted)]">
              {imageModels.length > 0 ? (
                imageModels.slice(0, 5).map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onSelectImageModel(m.id)}
                      className="truncate max-w-full hover:text-[var(--ink)] cursor-pointer text-left"
                    >
                      {m.id}
                    </button>
                  </li>
                ))
              ) : (
                <li>
                  <button type="button" onClick={() => onNavigate('image')} className="hover:text-[var(--ink)] cursor-pointer">
                    Explore image models
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Platform & Payments */}
          <div className="space-y-3">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">
              Payments
            </h3>
            <ul className="space-y-2 text-[var(--muted)]">
              <li>
                <button type="button" onClick={() => onNavigate('wallet')} className="hover:text-[var(--ink)] cursor-pointer">
                  bKash Direct
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('wallet')} className="hover:text-[var(--ink)] cursor-pointer">
                  Nagad Direct
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('wallet')} className="hover:text-[var(--ink)] cursor-pointer">
                  Pricing &amp; Wallet
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[var(--line-subtle)] pt-6 text-[12px] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} boooqd. All rights reserved.</p>
          <p>Pay per generation · Transparent BDT credits</p>
        </div>
      </div>
    </footer>
  );
}
