import React from 'react';
import { useScrollReveal } from '../lib/motion';
import { formatModelName } from '../lib/schema';
import type { CatalogImageModel, VideoModelSummary } from '../types/studio';
import { BrandLogo } from './BrandLogo';
import { CalligraphicDivider } from './MotionChrome';
import type { AppRoute } from './ShellChrome';

/** Minimal multi-column studio footer with calligraphic divider, link glide, and GPU-safe scroll reveal */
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
  const { ref, visible } = useScrollReveal<HTMLElement>({ threshold: 0.08 });

  return (
    <footer
      ref={ref}
      className="perf-section bg-[var(--surface)]/40 pt-10 pb-28 text-[13px]"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <CalligraphicDivider visible={visible} className="mb-10" />

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-6">
          <div
            className={`col-span-2 sm:col-span-3 lg:col-span-2 space-y-2.5 ${
              visible ? 'anim-reveal-left' : 'opacity-0'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-6 w-6" />
              <span className="text-[16px] font-bold tracking-[-0.025em] text-[var(--ink)]">
                boooqd
              </span>
              <span className="font-calligraphy text-[15px] italic text-zinc-400">studio</span>
            </div>
            <p className="max-w-xs text-[13px] leading-relaxed text-[var(--muted)]">
              Prepaid AI video and image studio. Pay per generation with transparent credits in BDT via bKash, Nagad, and Rocket.
            </p>
          </div>

          <div
            style={{ animationDelay: '70ms' }}
            className={`space-y-2.5 ${visible ? 'anim-reveal-up' : 'opacity-0'}`}
          >
            <h3 className="text-[12.5px] font-semibold text-[var(--ink)]">Workspace</h3>
            <ul className="space-y-2 text-[var(--muted)]">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  Explore
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('image')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  Image Studio
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('video')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  Video Studio
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('library')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  Library
                </button>
              </li>
            </ul>
          </div>

          <div
            style={{ animationDelay: '130ms' }}
            className={`space-y-2.5 ${visible ? 'anim-reveal-wipe' : 'opacity-0'}`}
          >
            <h3 className="text-[12.5px] font-semibold text-[var(--ink)]">Video models</h3>
            <ul className="space-y-2 text-[var(--muted)]">
              {videoModels.length > 0 ? (
                videoModels.slice(0, 5).map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onSelectVideoModel(m.id)}
                      className="link-glide truncate max-w-full hover:text-[var(--ink)] transition-colors cursor-pointer text-left"
                    >
                      {m.name}
                    </button>
                  </li>
                ))
              ) : (
                <li>
                  <button type="button" onClick={() => onNavigate('video')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                    Browse video models
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div
            style={{ animationDelay: '190ms' }}
            className={`space-y-2.5 ${visible ? 'anim-reveal-up' : 'opacity-0'}`}
          >
            <h3 className="text-[12.5px] font-semibold text-[var(--ink)]">Image models</h3>
            <ul className="space-y-2 text-[var(--muted)]">
              {imageModels.length > 0 ? (
                imageModels.slice(0, 5).map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onSelectImageModel(m.id)}
                      className="link-glide truncate max-w-full hover:text-[var(--ink)] transition-colors cursor-pointer text-left"
                    >
                      {formatModelName(m.id)}
                    </button>
                  </li>
                ))
              ) : (
                <li>
                  <button type="button" onClick={() => onNavigate('image')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                    Browse image models
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div
            style={{ animationDelay: '240ms' }}
            className={`space-y-2.5 ${visible ? 'anim-reveal-right' : 'opacity-0'}`}
          >
            <h3 className="text-[12.5px] font-semibold text-[var(--ink)]">Billing</h3>
            <ul className="space-y-2 text-[var(--muted)]">
              <li>
                <button type="button" onClick={() => onNavigate('wallet')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  Wallet &amp; top-up
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('wallet')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  bKash &amp; Nagad direct
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('wallet')} className="link-glide hover:text-[var(--ink)] transition-colors cursor-pointer">
                  Order history
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-[var(--line-subtle)] pt-5 text-[12px] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} boooqd</p>
          <p className="font-calligraphy text-[14px] italic text-zinc-500">
            Crafted for cinema · Pay per generation in BDT
          </p>
        </div>
      </div>
    </footer>
  );
}
