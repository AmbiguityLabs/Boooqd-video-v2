import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { TopUpSheet } from './components/TopUpSheet';
import {
  ApiError,
  fetchCatalogAll,
  fetchShowcase,
  fetchVideoModels,
  fetchWallet,
  getGeneration,
  getVideoJob,
} from './lib/api';
import { useAuth } from './lib/auth';
import {
  loadActiveJobs,
  loadImageDraft,
  loadVideoDraft,
  saveActiveJobs,
  saveImageDraft,
  saveVideoDraft,
} from './lib/storage';
import type {
  ActiveTrackedJob,
  CatalogAllResponse,
  ImageDraft,
  ShowcaseItem,
  StudioRoute,
  VideoDraft,
  VideoModelSummary,
  WalletData,
} from './types/studio';
import { CheckoutView } from './views/CheckoutView';
import { ExploreView } from './views/ExploreView';
import { HistoryView } from './views/HistoryView';
import { ImageStudioView } from './views/ImageStudioView';
import { LandingView } from './views/LandingView';
import { VideoStudioView } from './views/VideoStudioView';
import { WalletView } from './views/WalletView';

function routeFromPath(pathname: string, signedIn: boolean): StudioRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/explore') return 'explore';
  if (clean === '/video') return 'video';
  if (clean === '/image') return 'image';
  if (clean === '/history') return 'history';
  if (clean === '/wallet') return 'wallet';
  if (clean === '/checkout') return 'checkout';
  return signedIn ? 'explore' : 'landing';
}

function pathForRoute(route: StudioRoute): string {
  return route === 'landing' ? '/' : `/${route}`;
}

export function App() {
  const { user, token, loading: authLoading } = useAuth();
  const [route, setRoute] = useState<StudioRoute>(() => routeFromPath(window.location.pathname, false));

  // Public catalog data
  const [videoModels, setVideoModels] = useState<VideoModelSummary[]>([]);
  const [videoModelsLoading, setVideoModelsLoading] = useState(true);
  const [videoModelsError, setVideoModelsError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<CatalogAllResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [showcase, setShowcase] = useState<ShowcaseItem[]>([]);
  const [showcaseLoading, setShowcaseLoading] = useState(true);
  const [showcaseError, setShowcaseError] = useState<string | null>(null);

  // User wallet
  const [wallet, setWallet] = useState<WalletData | null>(null);

  // Persistent drafts & active jobs
  const [videoDraft, setVideoDraft] = useState<VideoDraft>(() => loadVideoDraft());
  const [imageDraft, setImageDraft] = useState<ImageDraft>(() => loadImageDraft());
  const [activeJobs, setActiveJobs] = useState<ActiveTrackedJob[]>(() => loadActiveJobs());

  // Modals
  const [authOpen, setAuthOpen] = useState(false);
  const [authNote, setAuthNote] = useState<string | undefined>(undefined);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [checkoutAmount, setCheckoutAmount] = useState<number | null>(null);

  // Sync URL popstate
  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(window.location.pathname, Boolean(user)));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [user]);

  // Redirect signed-in user on bare `/` to `explore`
  useEffect(() => {
    if (!authLoading && user && route === 'landing' && window.location.pathname === '/') {
      setRoute('explore');
    }
  }, [authLoading, route, user]);

  const navigate = useCallback((next: StudioRoute) => {
    setRoute(next);
    const targetPath = pathForRoute(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Persist drafts & tracked jobs
  useEffect(() => {
    saveVideoDraft(videoDraft);
  }, [videoDraft]);

  useEffect(() => {
    saveImageDraft(imageDraft);
  }, [imageDraft]);

  useEffect(() => {
    saveActiveJobs(activeJobs);
  }, [activeJobs]);

  // Load video models
  const loadVideoModels = useCallback(() => {
    const ctrl = new AbortController();
    setVideoModelsLoading(true);
    setVideoModelsError(null);
    fetchVideoModels(ctrl.signal)
      .then((list) => setVideoModels(list))
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setVideoModelsError(err instanceof ApiError ? err.message : 'Unable to load video models.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setVideoModelsLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  // Load unified catalog
  const loadCatalog = useCallback(() => {
    const ctrl = new AbortController();
    setCatalogLoading(true);
    setCatalogError(null);
    fetchCatalogAll(ctrl.signal)
      .then((res) => setCatalog(res))
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setCatalogError(err instanceof ApiError ? err.message : 'Unable to load model catalog.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setCatalogLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  // Load showcase
  const loadShowcase = useCallback(() => {
    const ctrl = new AbortController();
    setShowcaseLoading(true);
    setShowcaseError(null);
    fetchShowcase(12, 0, ctrl.signal)
      .then((res) => setShowcase(res.data))
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setShowcaseError(err instanceof ApiError ? err.message : 'Unable to load showcase.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setShowcaseLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  useEffect(() => loadVideoModels(), [loadVideoModels]);
  useEffect(() => loadCatalog(), [loadCatalog]);
  useEffect(() => loadShowcase(), [loadShowcase]);

  // Wallet fetch
  const refreshWallet = useCallback(() => {
    if (!token) {
      setWallet(null);
      return;
    }
    fetchWallet(token)
      .then((w) => setWallet(w))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    refreshWallet();
  }, [refreshWallet]);

  // Job tracking helpers
  const trackJob = useCallback((job: ActiveTrackedJob) => {
    setActiveJobs((prev) => [job, ...prev.filter((p) => p.id !== job.id)].slice(0, 16));
  }, []);

  const updateJob = useCallback((id: string, patch: Partial<ActiveTrackedJob>) => {
    setActiveJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }, []);

  // Poll active jobs with backoff (3s -> 15s), pause in hidden tabs, resume after reload
  const pollDelayRef = useRef(3000);
  useEffect(() => {
    if (!token) return;
    const pending = activeJobs.filter(
      (j) => j.status === 'queued' || j.status === 'sending' || j.status === 'running',
    );
    if (pending.length === 0) {
      pollDelayRef.current = 3000;
      return;
    }

    let cancelled = false;
    let timer: number | undefined;

    const runPoll = async () => {
      if (cancelled) return;
      if (document.hidden) {
        timer = window.setTimeout(() => void runPoll(), 5000);
        return;
      }

      let anySettled = false;
      for (const job of pending) {
        if (cancelled) return;
        try {
          if (job.kind === 'video') {
            const res = await getVideoJob(job.id, token);
            if (res.status !== job.status) {
              updateJob(job.id, {
                status: res.status,
                refundedCredits: res.refunded_credits ?? null,
                errorMessage: res.status === 'failed' ? 'Generation failed.' : null,
              });
              if (res.status === 'done' || res.status === 'failed') anySettled = true;
            }
          } else {
            const res = await getGeneration(job.id, token);
            if (res.status !== job.status) {
              updateJob(job.id, {
                status: res.status,
                refundedCredits: res.refunded_credits ?? null,
                errorMessage: res.status === 'failed' ? 'Generation failed.' : null,
              });
              if (res.status === 'done' || res.status === 'failed') anySettled = true;
            }
          }
        } catch {
          // Keep polling on transient errors
        }
      }

      if (anySettled) {
        pollDelayRef.current = 3000;
        refreshWallet();
      } else {
        pollDelayRef.current = Math.min(15000, Math.round(pollDelayRef.current * 1.45));
      }

      if (!cancelled) {
        timer = window.setTimeout(() => void runPoll(), pollDelayRef.current);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && !cancelled) {
        if (timer) window.clearTimeout(timer);
        pollDelayRef.current = 3000;
        timer = window.setTimeout(() => void runPoll(), 250);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    timer = window.setTimeout(() => void runPoll(), pollDelayRef.current);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeJobs, refreshWallet, token, updateJob]);

  const openAuth = useCallback((note?: string) => {
    setAuthNote(note);
    setAuthOpen(true);
  }, []);

  const openCheckout = useCallback(
    (amountBdt: number) => {
      setCheckoutAmount(amountBdt);
      navigate('checkout');
    },
    [navigate],
  );

  const creditsPerBdt = wallet?.credits_per_bdt ?? catalog?.credits_per_bdt ?? null;

  return (
    <AppShell
      route={route}
      onNavigate={navigate}
      userEmail={user?.email ?? null}
      wallet={wallet}
      creditsPerBdt={creditsPerBdt}
      onOpenAuth={() => openAuth()}
      onOpenTopUp={() => {
        setCheckoutAmount(null);
        navigate('checkout');
      }}
    >
      {route === 'landing' ? (
        <LandingView
          catalog={catalog}
          showcase={showcase}
          showcaseLoading={showcaseLoading}
          onStartCreating={() => navigate('video')}
          onNavigate={navigate}
          onSelectPack={() => (token ? setTopUpOpen(true) : openAuth('Sign in to purchase prepaid credits.'))}
          onLaunchPrompt={(target, prompt) => {
            if (target === 'image') {
              setImageDraft((prev) => ({ ...prev, prompt }));
            } else {
              setVideoDraft((prev) => ({ ...prev, prompt }));
            }
            navigate(target);
          }}
        />
      ) : route === 'explore' ? (
        <ExploreView
          catalog={catalog}
          showcase={showcase}
          showcaseLoading={showcaseLoading}
          showcaseError={showcaseError}
          onRetryShowcase={loadShowcase}
          onNavigate={navigate}
          onUsePrompt={(prompt) => {
            setVideoDraft((prev) => ({ ...prev, prompt }));
            navigate('video');
          }}
          onLaunchPreset={(target, opts) => {
            if (target === 'image') {
              setImageDraft((prev) => ({
                ...prev,
                ...(opts?.prompt ? { prompt: opts.prompt } : {}),
              }));
            } else {
              setVideoDraft((prev) => ({
                ...prev,
                ...(opts?.prompt ? { prompt: opts.prompt } : {}),
                ...(typeof opts?.draft === 'boolean' ? { draft: opts.draft } : {}),
                ...(opts?.resolution ? { resolution: opts.resolution } : {}),
              }));
            }
            navigate(target);
          }}
        />
      ) : route === 'video' ? (
        <VideoStudioView
          models={videoModels}
          modelsLoading={videoModelsLoading}
          modelsError={videoModelsError}
          onRetryModels={loadVideoModels}
          draft={videoDraft}
          onDraftChange={setVideoDraft}
          token={token}
          wallet={wallet}
          creditsPerBdt={creditsPerBdt}
          activeJobs={activeJobs}
          onTrackJob={trackJob}
          onUpdateJob={updateJob}
          onRequireAuth={openAuth}
          onRequireTopUp={() => {
            setCheckoutAmount(null);
            navigate('checkout');
          }}
          onRefreshWallet={refreshWallet}
          onOpenHistory={() => navigate('history')}
        />
      ) : route === 'image' ? (
        <ImageStudioView
          models={catalog?.data.image || []}
          modelsLoading={catalogLoading}
          modelsError={catalogError}
          onRetryModels={loadCatalog}
          draft={imageDraft}
          onDraftChange={setImageDraft}
          token={token}
          wallet={wallet}
          creditsPerBdt={creditsPerBdt}
          activeJobs={activeJobs}
          onTrackJob={trackJob}
          onUpdateJob={updateJob}
          onRequireAuth={openAuth}
          onRequireTopUp={() => {
            setCheckoutAmount(null);
            navigate('checkout');
          }}
          onRefreshWallet={refreshWallet}
        />
      ) : route === 'history' ? (
        <HistoryView
          token={token}
          creditsPerBdt={creditsPerBdt}
          onRequireAuth={openAuth}
          onNavigate={navigate}
          onReuseVideo={({ model, prompt, seconds, resolution, aspect_ratio }) => {
            setVideoDraft((prev) => ({
              ...prev,
              model,
              prompt: prompt || prev.prompt,
              seconds: seconds ?? prev.seconds,
              resolution: resolution ?? prev.resolution,
              aspect_ratio: aspect_ratio ?? prev.aspect_ratio,
            }));
          }}
          onReuseImage={({ model, prompt, values }) => {
            setImageDraft((prev) => ({
              ...prev,
              model,
              prompt: prompt || prev.prompt,
              values: values ? { ...values } : prev.values,
            }));
          }}
        />
      ) : route === 'checkout' ? (
        <CheckoutView
          initialAmount={checkoutAmount}
          wallet={wallet}
          creditsPerBdt={creditsPerBdt}
          onRefreshWallet={refreshWallet}
          onBack={() => navigate('wallet')}
          onGoStudio={() => navigate('video')}
          onRequireAuth={openAuth}
        />
      ) : (
        <WalletView
          wallet={wallet}
          creditsPerBdt={creditsPerBdt}
          onRefreshWallet={refreshWallet}
          onRequireAuth={openAuth}
          onOpenCheckout={openCheckout}
        />
      )}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        contextNote={authNote}
      />

      <TopUpSheet
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        creditsPerBdt={creditsPerBdt}
        onRequireAuth={() => openAuth('Sign in to add credits.')}
        onOpenCheckout={openCheckout}
      />
    </AppShell>
  );
}

export default App;
