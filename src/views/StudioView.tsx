import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, Sparkles } from 'lucide-react';
import { GlassSheet } from '../components/ShellChrome';
import {
  ApiError,
  createGeneration,
  createVideoJob,
  estimateGeneration,
  estimateVideoJob,
  formatCreditsToBdt,
  generateIdempotencyKey,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { REIKAI_ASSETS } from '../lib/reikaiAssets';
import type { CatalogImageModel, EstimateResult, VideoModelSummary } from '../types/studio';

interface StudioViewProps {
  mode: 'video' | 'image';
  videoModels: VideoModelSummary[];
  imageModels: CatalogImageModel[];
  creditsPerBdt: number | null;
  initialPrompt?: string;
  initialModel?: string;
  onRequireAuth: (note?: string) => void;
  onCreated: (kind: 'video' | 'image') => void;
}

const ASPECTS = ['16:9', '9:16', '1:1', '4:3', '3:4'];
const DURATIONS = [5, 8, 10];
const RESOLUTIONS = ['480p', '720p', '1080p'];

/** Higgsfield split-studio layout (Controls panel left + Preview stage right) in BookvoidBd + Reikai liquid glass */
export function StudioView({
  mode,
  videoModels,
  imageModels,
  creditsPerBdt,
  initialPrompt,
  initialModel,
  onRequireAuth,
  onCreated,
}: StudioViewProps) {
  const { token } = useAuth();
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [selectedModel, setSelectedModel] = useState<string>(initialModel || '');
  const [aspect, setAspect] = useState(mode === 'video' ? '16:9' : '3:4');
  const [seconds, setSeconds] = useState(5);
  const [resolution, setResolution] = useState('720p');
  const [pickerOpen, setPickerOpen] = useState(false);

  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const activeList = useMemo(
    () =>
      mode === 'video'
        ? videoModels.map((m) => ({ id: m.id, title: m.name, subtitle: m.family }))
        : imageModels.map((m) => ({
            id: m.id,
            title: m.id,
            subtitle: m.pricing?.min_bdt != null ? `From ৳${m.pricing.min_bdt}` : 'Image model',
          })),
    [mode, videoModels, imageModels],
  );

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (initialModel) setSelectedModel(initialModel);
    else if (!selectedModel || !activeList.some((m) => m.id === selectedModel)) {
      setSelectedModel(activeList[0]?.id || '');
    }
  }, [initialModel, activeList, selectedModel]);

  useEffect(() => {
    if (!selectedModel) {
      setEstimate(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      setEstimating(true);
      const req =
        mode === 'video'
          ? estimateVideoJob(
              { model: selectedModel, seconds, resolution, aspect_ratio: aspect },
              token,
              ctrl.signal,
            )
          : estimateGeneration(
              { category: 'image', model: selectedModel, input: { prompt: prompt || 'preview', aspect_ratio: aspect } },
              token,
              ctrl.signal,
            );
      req
        .then((res) => setEstimate(res))
        .catch(() => {
          if (!ctrl.signal.aborted) setEstimate(null);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setEstimating(false);
        });
    }, 350);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [mode, selectedModel, seconds, resolution, aspect, prompt, token]);

  const currentModelInfo = activeList.find((m) => m.id === selectedModel);
  const priceLabel =
    estimate?.estimated_bdt != null
      ? `৳${estimate.estimated_bdt}`
      : estimate?.cost_credits != null
        ? formatCreditsToBdt(estimate.cost_credits, estimate.credits_per_bdt ?? creditsPerBdt, 'cost')
        : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!token) {
      onRequireAuth('Sign in to start generating.');
      return;
    }
    if (!prompt.trim()) {
      setError('Enter a prompt first.');
      return;
    }
    if (!selectedModel) {
      setError('Choose a model first.');
      return;
    }

    setBusy(true);
    try {
      const idem = generateIdempotencyKey(mode === 'video' ? 'vid' : 'img');
      if (mode === 'video') {
        await createVideoJob(
          { model: selectedModel, prompt: prompt.trim(), seconds, resolution, aspect_ratio: aspect },
          token,
          idem,
        );
      } else {
        await createGeneration(
          { category: 'image', model: selectedModel, input: { prompt: prompt.trim(), aspect_ratio: aspect } },
          token,
          idem,
        );
      }
      setSuccess(
        mode === 'video'
          ? 'Video job queued! Track progress inside Library.'
          : 'Image generation started! Check Library in a moment.',
      );
      onCreated(mode);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start generation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-28 pt-5 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-5">
          <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            {mode === 'video' ? 'Video Studio' : 'Image Studio'}
          </h1>
          <p className="text-[13.5px] text-[var(--muted)]">
            {mode === 'video'
              ? 'Configure model, duration, resolution, and framing with live BDT pricing.'
              : 'Generate high-resolution portraits, posters, and product visuals.'}
          </p>
        </div>

        {/* Higgsfield split workspace */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Parameter Panel */}
          <form onSubmit={handleSubmit} className="space-y-4 lg:col-span-5">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="vector-card touch-press flex w-full items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                  {mode === 'video' ? 'Video Engine' : 'Image Engine'}
                </p>
                <p className="mt-0.5 truncate text-[16px] font-bold text-[var(--ink)]">
                  {currentModelInfo?.title || 'Select model'}
                </p>
                {currentModelInfo?.subtitle && (
                  <p className="text-[12.5px] text-[var(--muted)]">{currentModelInfo.subtitle}</p>
                )}
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--ink)]">
                <ChevronDown className="h-4 w-4" />
              </span>
            </button>

            <div className="vector-panel p-4 sm:p-5">
              <label
                htmlFor="studio-prompt"
                className="mb-2 block text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]"
              >
                Prompt
              </label>
              <textarea
                id="studio-prompt"
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === 'video'
                    ? 'Describe camera motion, lighting, subject, and atmosphere…'
                    : 'Describe subject, lens, lighting, palette, and composition…'
                }
                className="w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="vector-panel space-y-4 p-4 sm:p-5">
              <div>
                <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                  Aspect ratio
                </p>
                <div className="flex flex-wrap gap-2">
                  {ASPECTS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAspect(a)}
                      className={`touch-press h-9 rounded-full border px-4 text-[13px] font-semibold tabular-nums cursor-pointer ${
                        aspect === a
                          ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                          : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--brand)]/50'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'video' && (
                <>
                  <div>
                    <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                      Duration
                    </p>
                    <div className="flex gap-2">
                      {DURATIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setSeconds(sec)}
                          className={`touch-press h-9 rounded-full border px-4 text-[13px] font-semibold tabular-nums cursor-pointer ${
                            seconds === sec
                              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                              : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                      Resolution
                    </p>
                    <div className="flex gap-2">
                      {RESOLUTIONS.map((res) => (
                        <button
                          key={res}
                          type="button"
                          onClick={() => setResolution(res)}
                          className={`touch-press h-9 rounded-full border px-4 text-[13px] font-semibold tabular-nums cursor-pointer ${
                            resolution === res
                              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                              : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]'
                          }`}
                        >
                          {res}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-2xl bg-[var(--danger-bg)] px-4 py-3 text-[13px] text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {success && (
              <div className="flex items-start gap-2 rounded-2xl bg-[var(--ok-bg)] px-4 py-3 text-[13px] text-[var(--ok)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="liquid-glass-cta flex h-[54px] w-full items-center justify-center gap-2 px-6 text-[15px] disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{busy ? 'Starting…' : mode === 'video' ? 'Generate video' : 'Generate image'}</span>
              {!busy && (priceLabel || estimating) && (
                <span className="ml-1 rounded-full bg-black/15 px-2.5 py-0.5 text-[12px] font-bold tabular-nums">
                  {estimating ? '…' : priceLabel}
                </span>
              )}
            </button>
          </form>

          {/* Right Preview Stage Canvas */}
          <div className="lg:col-span-7">
            <div className="relative flex min-h-[380px] lg:min-h-[540px] flex-col justify-end overflow-hidden rounded-[26px] border border-[var(--line)] bg-black">
              <img
                src={mode === 'video' ? REIKAI_ASSETS.heroDune : REIKAI_ASSETS.posterBlade}
                alt="Studio preview canvas"
                className="absolute inset-0 h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              <div className="relative z-10 p-6 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="reikai-glass-capsule rounded-full px-3 py-1 text-[11.5px] font-bold text-white">
                    {aspect}
                  </span>
                  {mode === 'video' && (
                    <>
                      <span className="reikai-glass-capsule rounded-full px-3 py-1 text-[11.5px] font-bold text-white tabular-nums">
                        {seconds}s
                      </span>
                      <span className="reikai-glass-capsule rounded-full px-3 py-1 text-[11.5px] font-bold text-white tabular-nums">
                        {resolution}
                      </span>
                    </>
                  )}
                </div>
                <p className="max-w-xl text-[14px] text-white/85 line-clamp-2">
                  {prompt.trim() || 'Your prompt and live output settings preview here.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <GlassSheet
        open={pickerOpen}
        title={mode === 'video' ? 'Choose video engine' : 'Choose image engine'}
        onClose={() => setPickerOpen(false)}
      >
        <div className="space-y-2">
          {activeList.length === 0 ? (
            <p className="py-6 text-center text-[13.5px] text-[var(--muted)]">
              No models returned yet from the live API.
            </p>
          ) : (
            activeList.map((m) => {
              const active = m.id === selectedModel;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedModel(m.id);
                    setPickerOpen(false);
                  }}
                  className={`touch-press flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--brand)] bg-[var(--brand-50)] text-[var(--ink)]'
                      : 'border-[var(--line)] bg-[var(--surface-subtle)]/60 text-[var(--ink)] hover:border-[var(--brand)]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold">{m.title}</p>
                    <p className="text-[12px] text-[var(--muted)]">{m.subtitle}</p>
                  </div>
                  {active && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--brand)]" />}
                </button>
              );
            })
          )}
        </div>
      </GlassSheet>
    </div>
  );
}
