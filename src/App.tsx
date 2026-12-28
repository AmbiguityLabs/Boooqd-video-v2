import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Moon, Search, Sun } from 'lucide-react';
import { AuthSheet } from './components/AuthSheet';
import {
  FloatingLiquidDock,
  GlassSheet,
  SiteHeader,
  type AppRoute,
} from './components/ShellChrome';
import { SiteFooter } from './components/SiteFooter';
import { PALETTE_OPTIONS, useTheme } from './context/ThemeContext';
import { fetchCatalogAll, fetchShowcase, fetchWallet, formatCreditsToBdt } from './lib/api';
import { useAuth } from './lib/auth';
import type { CatalogImageModel, ShowcaseItem, VideoModelSummary, WalletData } from './types/studio';
import { HomeView } from './views/HomeView';
import { LibraryView } from './views/LibraryView';
import { StudioView } from './views/StudioView';
import { WalletView } from './views/WalletView';

export function App() {
  const { user, token } = useAuth();
  const { isDark, palette, toggleTheme, setPalette } = useTheme();
  const [route, setRoute] = useState<AppRoute>('home');

  // Live backend state
  const [videoModels, setVideoModels] = useState<VideoModelSummary[]>([]);
  const [imageModels, setImageModels] = useState<CatalogImageModel[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseItem[]>([]);
  const [creditsPerBdt, setCreditsPerBdt] = useState<number | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);

  // Launch presets
  const [videoPreset, setVideoPreset] = useState<{ prompt?: string; model?: string }>({});
  const [imagePreset, setImagePreset] = useState<{ prompt?: string; model?: string }>({});

  // Sheets
  const [authOpen, setAuthOpen] = useState(false);
  const [authNote, setAuthNote] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchCatalogAll(ctrl.signal)
      .then((res) => {
        setVideoModels(res.data?.video || []);
        setImageModels(res.data?.image || []);
        if (res.credits_per_bdt) setCreditsPerBdt(res.credits_per_bdt);
      })
      .catch(() => {});

    fetchShowcase(12, 0, ctrl.signal)
      .then((res) => setShowcase(res.data || []))
      .catch(() => {});

    return () => ctrl.abort();
  }, []);

  const refreshWallet = useCallback(() => {
    if (!token) {
      setWallet(null);
      return;
    }
    fetchWallet(token)
      .then((w) => {
        setWallet(w);
        if (w.credits_per_bdt) setCreditsPerBdt(w.credits_per_bdt);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    refreshWallet();
  }, [refreshWallet]);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequireAuth = (note?: string) => {
    setAuthNote(note || null);
    setAuthOpen(true);
  };

  const balanceLabel = wallet
    ? formatCreditsToBdt(wallet.balance, wallet.credits_per_bdt ?? creditsPerBdt, 'balance')
    : null;

  const userInitial = user?.email ? user.email.slice(0, 1).toUpperCase() : null;

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const videos = videoModels
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.family.toLowerCase().includes(q))
      .slice(0, 8)
      .map((m) => ({ id: m.id, title: m.name, sub: m.family, kind: 'video' as const }));
    const images = imageModels
      .filter((m) => !q || m.id.toLowerCase().includes(q))
      .slice(0, 8)
      .map((m) => ({ id: m.id, title: m.id, sub: 'Image engine', kind: 'image' as const }));
    return [...videos, ...images];
  }, [searchQuery, videoModels, imageModels]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <SiteHeader
        active={route}
        onNavigate={navigate}
        onSearch={() => setSearchOpen(true)}
        balanceLabel={balanceLabel}
        userInitial={userInitial}
      />

      <main>
        {route === 'home' && (
          <HomeView
            videoModels={videoModels}
            imageModels={imageModels}
            showcase={showcase}
            onOpenVideo={(preset) => {
              if (preset) setVideoPreset(preset);
              navigate('video');
            }}
            onOpenImage={(preset) => {
              if (preset) setImagePreset(preset);
              navigate('image');
            }}
            onOpenLibrary={() => navigate('library')}
            onOpenWallet={() => navigate('wallet')}
          />
        )}

        {route === 'video' && (
          <StudioView
            key="video"
            mode="video"
            videoModels={videoModels}
            imageModels={imageModels}
            creditsPerBdt={creditsPerBdt}
            initialPrompt={videoPreset.prompt}
            initialModel={videoPreset.model}
            onRequireAuth={handleRequireAuth}
            onCreated={() => {
              refreshWallet();
              navigate('library');
            }}
          />
        )}

        {route === 'image' && (
          <StudioView
            key="image"
            mode="image"
            videoModels={videoModels}
            imageModels={imageModels}
            creditsPerBdt={creditsPerBdt}
            initialPrompt={imagePreset.prompt}
            initialModel={imagePreset.model}
            onRequireAuth={handleRequireAuth}
            onCreated={() => {
              refreshWallet();
              navigate('library');
            }}
          />
        )}

        {route === 'library' && (
          <LibraryView creditsPerBdt={creditsPerBdt} onRequireAuth={handleRequireAuth} />
        )}

        {route === 'wallet' && (
          <WalletView
            wallet={wallet}
            creditsPerBdt={creditsPerBdt}
            onRefreshWallet={refreshWallet}
            onRequireAuth={handleRequireAuth}
          />
        )}
      </main>

      <SiteFooter
        videoModels={videoModels}
        imageModels={imageModels}
        onNavigate={navigate}
        onSelectVideoModel={(id) => {
          setVideoPreset({ model: id });
          navigate('video');
        }}
        onSelectImageModel={(id) => {
          setImagePreset({ model: id });
          navigate('image');
        }}
      />

      <FloatingLiquidDock
        active={route}
        onNavigate={navigate}
        onOpenAppearance={() => setAppearanceOpen(true)}
      />

      <AuthSheet open={authOpen} note={authNote} onClose={() => setAuthOpen(false)} />

      {/* Search Sheet */}
      <GlassSheet open={searchOpen} title="Search models" onClose={() => setSearchOpen(false)}>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              autoFocus
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search video or image models…"
              className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] pl-11 pr-4 text-[14px] text-[var(--ink)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            {filteredSearch.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[var(--muted)]">
                No matching models found.
              </p>
            ) : (
              filteredSearch.map((item) => (
                <button
                  key={`${item.kind}:${item.id}`}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    if (item.kind === 'video') {
                      setVideoPreset({ model: item.id });
                      navigate('video');
                    } else {
                      setImagePreset({ model: item.id });
                      navigate('image');
                    }
                  }}
                  className="touch-press flex w-full items-center justify-between rounded-2xl border border-[var(--line-subtle)] bg-[var(--surface-subtle)]/60 px-4 py-3 text-left hover:border-[var(--brand)]/50 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-[var(--ink)]">{item.title}</p>
                    <p className="text-[12px] text-[var(--muted)]">{item.sub}</p>
                  </div>
                  <span className="rounded-full bg-[var(--brand-50)] px-2.5 py-0.5 text-[10.5px] font-bold uppercase text-[var(--brand)]">
                    {item.kind}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </GlassSheet>

      {/* Appearance & Palette Sheet (BookvoidBd signature controls) */}
      <GlassSheet
        open={appearanceOpen}
        title="Theme & Colors"
        onClose={() => setAppearanceOpen(false)}
      >
        <div className="space-y-5">
          <button
            type="button"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              toggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
            }}
            className="touch-press flex h-12 w-full items-center justify-between rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-5 text-[14px] font-semibold text-[var(--ink)] cursor-pointer"
          >
            <span>Appearance</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--brand)]">
              {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              {isDark ? 'Pure Black' : 'Pure White'}
            </span>
          </button>

          <div className="grid grid-cols-4 gap-2.5">
            {PALETTE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPalette(opt.id)}
                className={`touch-press flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 cursor-pointer ${
                  palette === opt.id
                    ? 'border-[var(--brand)] bg-[var(--brand-50)]'
                    : 'border-[var(--line)] bg-[var(--surface-subtle)]/40'
                }`}
              >
                <span
                  className="h-6 w-6 rounded-full border border-white/25"
                  style={{ backgroundColor: opt.swatch }}
                />
                <span className="text-[11px] font-semibold text-[var(--ink)]">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </GlassSheet>
    </div>
  );
}
