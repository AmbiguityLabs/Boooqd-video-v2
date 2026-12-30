import React, { useCallback, useEffect, useState } from 'react';
import { AuthSheet } from './components/AuthSheet';
import { LiquidGlassBackground } from './components/LiquidGlassBackground';
import { ModelSearch } from './components/ModelSearch';
import { SettingsDialog } from './components/SettingsDialog';
import {
  LiquidGlassBottomBar,
  SiteHeader,
  type AppRoute,
} from './components/ShellChrome';
import { SiteFooter } from './components/SiteFooter';
import { ApiError, fetchCatalogAll, fetchShowcase, fetchWallet, formatCreditsToBdt } from './lib/api';
import { useAuth } from './lib/auth';
import {
  loadBottomDockPrefs,
  loadBottomNavItems,
  saveBottomDockPrefs,
  saveBottomNavItems,
  type BottomDockPrefs,
  type NavItemId,
} from './lib/navConfig';
import type { CatalogImageModel, ShowcaseItem, VideoModelSummary, WalletData } from './types/studio';
import { HomeView } from './views/HomeView';
import { ImageStudioView } from './views/ImageStudioView';
import { LibraryView } from './views/LibraryView';
import { PricingView } from './views/PricingView';
import { VideoStudioView } from './views/VideoStudioView';
import { WalletView } from './views/WalletView';

const VALID_ROUTES: AppRoute[] = ['home', 'image', 'video', 'library', 'pricing', 'wallet'];
const SHOWCASE_PAGE_SIZE = 12;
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
  const {
    user,
    token,
    loading: authLoading,
    passwordRecoveryPending,
    clearPasswordRecovery,
    signOut,
  } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => readInitialRoute());
  const [bottomNavItems, setBottomNavItems] = useState<NavItemId[]>(() => loadBottomNavItems());
  const [dockPrefs, setDockPrefs] = useState<BottomDockPrefs>(() => loadBottomDockPrefs());

  // Live backend state
  const [videoModels, setVideoModels] = useState<VideoModelSummary[]>([]);
  const [imageModels, setImageModels] = useState<CatalogImageModel[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [showcase, setShowcase] = useState<ShowcaseItem[]>([]);
  const [showcaseHasMore, setShowcaseHasMore] = useState(false);
  const [showcaseLoading, setShowcaseLoading] = useState(true);
  const [showcaseLoadingMore, setShowcaseLoadingMore] = useState(false);
  const [showcaseError, setShowcaseError] = useState<string | null>(null);
  const [creditsPerBdt, setCreditsPerBdt] = useState<number | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Launch presets
  const [videoPreset, setVideoPreset] = useState<{
    prompt?: string;
    model?: string;
    aspectRatio?: string;
    settings?: Record<string, unknown>;
    presetKey?: number;
  }>({});
  const [imagePreset, setImagePreset] = useState<{
    prompt?: string;
    model?: string;
    aspectRatio?: string;
    settings?: Record<string, unknown>;
    presetKey?: number;
  }>({});
  const [walletPreset, setWalletPreset] = useState<{
    amount?: number;
    key?: number;
  }>({});

  // Sheets & Dialogs
  const [authOpen, setAuthOpen] = useState(false);
  const [authNote, setAuthNote] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Keep route synced with browser Back/Forward & reload
  useEffect(() => {
    const onHash = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const loadCatalog = useCallback((signal?: AbortSignal) => {
    setCatalogError(null);
    setCatalogLoaded(false);
    fetchCatalogAll(signal)
      .then((res) => {
        if (signal?.aborted) return;
        setVideoModels(res.data?.video || []);
        setImageModels(res.data?.image || []);
        if (res.credits_per_bdt) setCreditsPerBdt(res.credits_per_bdt);
      })
      .catch((err) => {
        if (signal?.aborted) return;
        setCatalogError(
          err instanceof ApiError ? err.message : 'Could not load model catalog. Please try again.',
        );
      })
      .finally(() => {
        if (!signal?.aborted) setCatalogLoaded(true);
      });
  }, []);

  const loadShowcaseFirst = useCallback((signal?: AbortSignal) => {
    setShowcaseLoading(true);
    setShowcaseError(null);
    fetchShowcase(SHOWCASE_PAGE_SIZE, 0, signal)
      .then((res) => {
        if (signal?.aborted) return;
        setShowcase(res.data || []);
        setShowcaseHasMore(Boolean(res.hasMore));
      })
      .catch((err) => {
        if (signal?.aborted) return;
        setShowcaseError(
          err instanceof ApiError ? err.message : 'Could not load showcase. Please try again.',
        );
      })
      .finally(() => {
        if (!signal?.aborted) setShowcaseLoading(false);
      });
  }, []);

  const loadMoreShowcase = useCallback(() => {
    if (showcaseLoadingMore || !showcaseHasMore) return;
    setShowcaseLoadingMore(true);
    setShowcaseError(null);
    fetchShowcase(SHOWCASE_PAGE_SIZE, showcase.length)
      .then((res) => {
        setShowcase((prev) => {
          const map = new Map<string, ShowcaseItem>();
          for (const item of prev) map.set(item.id, item);
          for (const item of res.data || []) map.set(item.id, item);
          return Array.from(map.values());
        });
        setShowcaseHasMore(Boolean(res.hasMore));
      })
      .catch((err) => {
        setShowcaseError(
          err instanceof ApiError ? err.message : 'Could not load more items. Please try again.',
        );
      })
      .finally(() => {
        setShowcaseLoadingMore(false);
      });
  }, [showcaseLoadingMore, showcaseHasMore, showcase.length]);

  useEffect(() => {
    const ctrl = new AbortController();
    loadCatalog(ctrl.signal);
    loadShowcaseFirst(ctrl.signal);
    return () => ctrl.abort();
  }, [loadCatalog, loadShowcaseFirst]);

  // Global Ctrl/Cmd+K shortcut to open ModelSearch
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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

  const handleChangeDockPrefs = useCallback((next: BottomDockPrefs) => {
    setDockPrefs(next);
    saveBottomDockPrefs(next);
  }, []);

  const handleRequireAuth = useCallback((note?: string) => {
    setAuthNote(note || null);
    setAuthOpen(true);
  }, []);

  useEffect(() => {
    if (passwordRecoveryPending) {
      setAuthOpen(true);
    }
  }, [passwordRecoveryPending]);

  const handleRecreateFromLibrary = useCallback(
    (payload: {
      kind: 'video' | 'image';
      prompt?: string;
      model?: string;
      aspectRatio?: string;
      settings?: Record<string, unknown>;
    }) => {
      const presetKey = Date.now();
      if (payload.kind === 'video') {
        setVideoPreset({
          prompt: payload.prompt,
          model: payload.model,
          aspectRatio: payload.aspectRatio,
          settings: payload.settings,
          presetKey,
        });
        navigate('video');
      } else {
        setImagePreset({
          prompt: payload.prompt,
          model: payload.model,
          aspectRatio: payload.aspectRatio,
          settings: payload.settings,
          presetKey,
        });
        navigate('image');
      }
    },
    [navigate],
  );

  const balanceLabel = wallet
    ? formatCreditsToBdt(wallet.balance, wallet.credits_per_bdt ?? creditsPerBdt, 'balance')
    : null;

  return (
    <div className="relative flex min-h-screen flex-col text-[var(--ink)]">
      <LiquidGlassBackground route={route} />

      <div className="relative z-10 flex min-h-screen flex-col">
      <SiteHeader
        active={route}
        bottomNavItems={bottomNavItems}
        dockPrefs={dockPrefs}
        onSelectNavItem={handleSelectNavItem}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignIn={() => handleRequireAuth()}
        onSignOut={() => void signOut()}
        onNavigateHome={() => navigate('home')}
        balanceLabel={balanceLabel}
        userEmail={user?.email || null}
      />

      <main className="relative flex-1">
        {route === 'home' && (
          <HomeView
            videoModels={videoModels}
            imageModels={imageModels}
            showcase={showcase}
            showcaseLoading={showcaseLoading}
            showcaseLoadingMore={showcaseLoadingMore}
            showcaseError={showcaseError}
            showcaseHasMore={showcaseHasMore}
            onRetryShowcase={() => loadShowcaseFirst()}
            onLoadMoreShowcase={loadMoreShowcase}
            onOpenVideo={(preset) => {
              if (preset) setVideoPreset({ ...preset, presetKey: Date.now() });
              navigate('video');
            }}
            onOpenImage={(preset) => {
              if (preset) setImagePreset({ ...preset, presetKey: Date.now() });
              navigate('image');
            }}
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
            initialSettings={videoPreset.settings}
            presetKey={videoPreset.presetKey}
            onRequireAuth={handleRequireAuth}
            onWalletUpdated={refreshWallet}
            onOpenWallet={() => navigate('wallet')}
            onOpenLibrary={() => navigate('library')}
            onOpenImage={() => navigate('image')}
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
            initialSettings={imagePreset.settings}
            presetKey={imagePreset.presetKey}
            onRequireAuth={handleRequireAuth}
            onWalletUpdated={refreshWallet}
            onOpenWallet={() => navigate('wallet')}
            onOpenLibrary={() => navigate('library')}
            onOpenVideo={() => navigate('video')}
          />
        )}

        {route === 'library' && (
          <LibraryView
            creditsPerBdt={creditsPerBdt}
            videoModels={videoModels}
            imageModels={imageModels}
            onRequireAuth={handleRequireAuth}
            onOpenStudio={(kind) => navigate(kind)}
            onRecreate={handleRecreateFromLibrary}
          />
        )}

        {route === 'pricing' && (
          <PricingView
            videoModels={videoModels}
            imageModels={imageModels}
            catalogLoaded={catalogLoaded}
            catalogError={catalogError}
            creditsPerBdt={creditsPerBdt}
            onRetryCatalog={() => loadCatalog()}
            onTopUp={(amountBdt) => {
              setWalletPreset({ amount: amountBdt, key: Date.now() });
              navigate('wallet');
            }}
            onOpenVideo={(preset) => {
              setVideoPreset({ ...preset, presetKey: Date.now() });
              navigate('video');
            }}
            onOpenImage={(preset) => {
              setImagePreset({ ...preset, presetKey: Date.now() });
              navigate('image');
            }}
          />
        )}

        {route === 'wallet' && (
          <WalletView
            wallet={wallet}
            walletLoading={walletLoading}
            walletError={walletError}
            creditsPerBdt={creditsPerBdt}
            initialAmount={walletPreset.amount}
            amountKey={walletPreset.key}
            onRefreshWallet={refreshWallet}
            onRequireAuth={handleRequireAuth}
          />
        )}
      </main>

      {(route === 'home' || route === 'pricing') && (
        <SiteFooter dockPrefs={dockPrefs} onNavigate={navigate} />
      )}

      <LiquidGlassBottomBar
        active={route}
        items={bottomNavItems}
        dockPrefs={dockPrefs}
        onSelect={handleSelectNavItem}
        onCustomize={() => setSettingsOpen(true)}
      />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        bottomNavItems={bottomNavItems}
        onChangeBottomNav={handleChangeBottomNav}
        dockPrefs={dockPrefs}
        onChangeDockPrefs={handleChangeDockPrefs}
        userEmail={user?.email || null}
        balanceLabel={balanceLabel}
        onSignIn={() => handleRequireAuth()}
        onSignOut={() => void signOut()}
      />

      <AuthSheet
        open={authOpen || passwordRecoveryPending}
        note={authNote}
        returnRoute={route}
        recoveryMode={passwordRecoveryPending}
        onClose={() => {
          setAuthOpen(false);
          if (passwordRecoveryPending) clearPasswordRecovery();
        }}
      />

      <ModelSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        videoModels={videoModels}
        imageModels={imageModels}
        catalogLoaded={catalogLoaded}
        catalogError={catalogError}
        onRetryCatalog={() => loadCatalog()}
        onSelectModel={(kind, id) => {
          const presetKey = Date.now();
          if (kind === 'video') {
            setVideoPreset({ model: id, presetKey });
            navigate('video');
          } else {
            setImagePreset({ model: id, presetKey });
            navigate('image');
          }
        }}
      />
      </div>
    </div>
  );
}
