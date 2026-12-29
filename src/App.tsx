import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Clapperboard, Image as ImageIcon, Search, X } from 'lucide-react';
import { AuthSheet } from './components/AuthSheet';
import { SettingsDialog } from './components/SettingsDialog';
import {
  LiquidGlassBottomBar,
  SiteHeader,
  StudioDialog,
  type AppRoute,
} from './components/ShellChrome';
import { SiteFooter } from './components/SiteFooter';
import { fetchCatalogAll, fetchShowcase, fetchWallet, formatCreditsToBdt } from './lib/api';
import { useAuth } from './lib/auth';
import {
  loadBottomNavItems,
  saveBottomNavItems,
  type NavItemId,
} from './lib/navConfig';
import { deriveImageFamily, formatModelName } from './lib/schema';
import type { CatalogImageModel, ShowcaseItem, VideoModelSummary, WalletData } from './types/studio';
import { HomeView } from './views/HomeView';
import { ImageStudioView } from './views/ImageStudioView';
import { LibraryView } from './views/LibraryView';
import { VideoStudioView } from './views/VideoStudioView';
import { WalletView } from './views/WalletView';

const VALID_ROUTES: AppRoute[] = ['home', 'image', 'video', 'library', 'wallet'];
export const AUTH_RETURN_ROUTE_KEY = 'boooqd.auth.return_route.v1';

function readInitialRoute(): AppRoute {
  const rawHash = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
  if (rawHash === 'explore' || rawHash === 'home') return 'home';
  if (VALID_ROUTES.includes(rawHash as AppRoute)) return rawHash as AppRoute;
  // Hosted checkout redirects to `${SITE_URL}/wallet` (pathname, not hash)
  const rawPath = window.location.pathname.replace(/^\/+/, '').split('/')[0].trim().toLowerCase();
  if (VALID_ROUTES.includes(rawPath as AppRoute)) return rawPath as AppRoute;
  return 'home';
}

function readRouteFromHash(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
  if (raw === '' || raw === 'explore' || raw === 'home') return 'home';
  if (VALID_ROUTES.includes(raw as AppRoute)) return raw as AppRoute;
  return 'home';
}

function writeRouteToHash(route: AppRoute) {
  const target = route === 'home' ? '#/' : `#/${route}`;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

export function App() {
  const { user, token, loading: authLoading, signOut } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => readInitialRoute());
  const [bottomNavItems, setBottomNavItems] = useState<NavItemId[]>(() => loadBottomNavItems());

  // Live backend state
  const [videoModels, setVideoModels] = useState<VideoModelSummary[]>([]);
  const [imageModels, setImageModels] = useState<CatalogImageModel[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [showcase, setShowcase] = useState<ShowcaseItem[]>([]);
  const [creditsPerBdt, setCreditsPerBdt] = useState<number | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Launch presets
  const [videoPreset, setVideoPreset] = useState<{ prompt?: string; model?: string; aspectRatio?: string }>({});
  const [imagePreset, setImagePreset] = useState<{ prompt?: string; model?: string; aspectRatio?: string }>({});

  // Sheets & Dialogs
  const [authOpen, setAuthOpen] = useState(false);
  const [authNote, setAuthNote] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Keep route synced with browser Back/Forward & reload
  useEffect(() => {
    const onHash = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchCatalogAll(ctrl.signal)
      .then((res) => {
        setVideoModels(res.data?.video || []);
        setImageModels(res.data?.image || []);
        if (res.credits_per_bdt) setCreditsPerBdt(res.credits_per_bdt);
      })
      .catch(() => {})
      .finally(() => {
        if (!ctrl.signal.aborted) setCatalogLoaded(true);
      });

    fetchShowcase(12, 0, ctrl.signal)
      .then((res) => setShowcase(res.data || []))
      .catch(() => {});

    return () => ctrl.abort();
  }, []);

  const refreshWallet = useCallback(() => {
    if (!token) {
      setWallet(null);
      setWalletLoading(false);
      setWalletError(null);
      return;
    }
    setWalletLoading(true);
    setWalletError(null);
    fetchWallet(token)
      .then((w) => {
        setWallet(w);
        setWalletError(null);
        if (w.credits_per_bdt) setCreditsPerBdt(w.credits_per_bdt);
      })
      .catch(() => {
        setWalletError('Could not load your wallet balance. Please try again.');
      })
      .finally(() => {
        setWalletLoading(false);
      });
  }, [token]);

  useEffect(() => {
    refreshWallet();
  }, [refreshWallet]);

  // Restore route saved before Google OAuth redirect (after Supabase finishes reading hash)
  useEffect(() => {
    if (authLoading || !user) return;
    try {
      const saved = window.sessionStorage.getItem(AUTH_RETURN_ROUTE_KEY);
      if (saved && VALID_ROUTES.includes(saved as AppRoute)) {
        window.sessionStorage.removeItem(AUTH_RETURN_ROUTE_KEY);
        const next = saved as AppRoute;
        writeRouteToHash(next);
        setRoute(next);
      }
    } catch {
      // ignore storage errors
    }
  }, [authLoading, user]);

  const navigate = useCallback((next: AppRoute) => {
    writeRouteToHash(next);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectNavItem = useCallback(
    (id: NavItemId) => {
      if (id === 'search') {
        setSearchOpen(true);
      } else if (id === 'settings') {
        setSettingsOpen(true);
      } else {
        navigate(id);
      }
    },
    [navigate],
  );

  const handleChangeBottomNav = useCallback((next: NavItemId[]) => {
    setBottomNavItems(next);
    saveBottomNavItems(next);
  }, []);

  const handleRequireAuth = useCallback((note?: string) => {
    setAuthNote(note || null);
    setAuthOpen(true);
  }, []);

  const handleRecreateFromLibrary = useCallback(
    (payload: { kind: 'video' | 'image'; prompt?: string; model?: string; aspectRatio?: string }) => {
      if (payload.kind === 'video') {
        setVideoPreset({ prompt: payload.prompt, model: payload.model, aspectRatio: payload.aspectRatio });
        navigate('video');
      } else {
        setImagePreset({ prompt: payload.prompt, model: payload.model, aspectRatio: payload.aspectRatio });
        navigate('image');
      }
    },
    [navigate],
  );

  const balanceLabel = wallet
    ? formatCreditsToBdt(wallet.balance, wallet.credits_per_bdt ?? creditsPerBdt, 'balance')
    : null;

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const videos = videoModels
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.family.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q),
      )
      .map((m) => ({ id: m.id, title: m.name, sub: `${m.family} · Video`, kind: 'video' as const }));
    const images = imageModels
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
        kind: 'image' as const,
      }));
    return [...videos, ...images];
  }, [searchQuery, videoModels, imageModels]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--ink)]">
      <SiteHeader
        active={route}
        bottomNavItems={bottomNavItems}
        onSelectNavItem={handleSelectNavItem}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignIn={() => handleRequireAuth()}
        onSignOut={() => void signOut()}
        onNavigateHome={() => navigate('home')}
        balanceLabel={balanceLabel}
        userEmail={user?.email || null}
      />

      <main className="flex-1">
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
          <VideoStudioView
            videoModels={videoModels}
            creditsPerBdt={creditsPerBdt}
            walletBalance={wallet?.balance ?? null}
            initialPrompt={videoPreset.prompt}
            initialModel={videoPreset.model}
            initialAspectRatio={videoPreset.aspectRatio}
            onRequireAuth={handleRequireAuth}
            onWalletUpdated={refreshWallet}
            onOpenWallet={() => navigate('wallet')}
          />
        )}

        {route === 'image' && (
          <ImageStudioView
            imageModels={imageModels}
            creditsPerBdt={creditsPerBdt}
            walletBalance={wallet?.balance ?? null}
            initialPrompt={imagePreset.prompt}
            initialModel={imagePreset.model}
            initialAspectRatio={imagePreset.aspectRatio}
            onRequireAuth={handleRequireAuth}
            onWalletUpdated={refreshWallet}
            onOpenWallet={() => navigate('wallet')}
          />
        )}

        {route === 'library' && (
          <LibraryView
            creditsPerBdt={creditsPerBdt}
            onRequireAuth={handleRequireAuth}
            onOpenStudio={(kind) => navigate(kind)}
            onRecreate={handleRecreateFromLibrary}
          />
        )}

        {route === 'wallet' && (
          <WalletView
            wallet={wallet}
            walletLoading={walletLoading}
            walletError={walletError}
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

      <LiquidGlassBottomBar
        active={route}
        items={bottomNavItems}
        onSelect={handleSelectNavItem}
      />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        bottomNavItems={bottomNavItems}
        onChangeBottomNav={handleChangeBottomNav}
        userEmail={user?.email || null}
        balanceLabel={balanceLabel}
        onSignIn={() => handleRequireAuth()}
        onSignOut={() => void signOut()}
      />

      <AuthSheet open={authOpen} note={authNote} returnRoute={route} onClose={() => setAuthOpen(false)} />

      {/* Full-Screen Model Search */}
      <StudioDialog
        open={searchOpen}
        title="Search models"
        subtitle="Jump directly into any video or image engine"
        badge={<Search className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        onClose={() => setSearchOpen(false)}
      >
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search video or image models…"
                className="studio-input h-14 w-full pl-12 pr-12 text-[16px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.08] text-zinc-300 hover:bg-white/[0.15] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="shrink-0 text-[13px] text-zinc-400 tabular-nums sm:pl-2">
              {filteredSearch.length} model{filteredSearch.length === 1 ? '' : 's'}
            </p>
          </div>

          {!catalogLoaded ? (
            <p className="py-16 text-center text-[14px] text-zinc-400">
              Loading model catalog…
            </p>
          ) : filteredSearch.length === 0 ? (
            <p className="py-16 text-center text-[14px] text-zinc-400">
              No matching models found.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredSearch.map((item) => (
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
                  className="studio-card chroma-sweep group flex items-center justify-between gap-3 p-4 text-left cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.045] text-zinc-300 group-hover:text-white">
                      {item.kind === 'video' ? (
                        <Clapperboard className="h-4 w-4" strokeWidth={1.85} />
                      ) : (
                        <ImageIcon className="h-4 w-4" strokeWidth={1.85} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-white">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] text-zinc-400">{item.sub}</p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
                </button>
              ))}
            </div>
          )}
        </div>
      </StudioDialog>
    </div>
  );
}
