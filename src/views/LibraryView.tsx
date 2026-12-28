import React, { useEffect, useState } from 'react';
import { Clapperboard, Image as ImageIcon, Loader2, RefreshCw } from 'lucide-react';
import { fetchAuthedMediaBlob, formatCreditNumber, listGenerations, listVideoJobs } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { GenerationItem, VideoJobItem } from '../types/studio';

function MediaThumb({
  kind,
  id,
  token,
}: {
  kind: 'video' | 'asset';
  id: string;
  token: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    let created: string | null = null;
    fetchAuthedMediaBlob(kind, id, token, ctrl.signal)
      .then((res) => {
        created = res.url;
        setUrl(res.url);
      })
      .catch(() => {});
    return () => {
      ctrl.abort();
      if (created) URL.revokeObjectURL(created);
    };
  }, [kind, id, token]);

  if (!url) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--surface-subtle)] text-[var(--muted)]">
        {kind === 'video' ? <Clapperboard className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
      </div>
    );
  }
  return kind === 'video' ? (
    <video src={url} controls playsInline className="h-full w-full object-cover" />
  ) : (
    <img src={url} alt="Generated output" className="h-full w-full object-cover" />
  );
}

export function LibraryView({
  creditsPerBdt,
  onRequireAuth,
}: {
  creditsPerBdt: number | null;
  onRequireAuth: (note?: string) => void;
}) {
  const { token } = useAuth();
  const [tab, setTab] = useState<'video' | 'image'>('video');
  const [videos, setVideos] = useState<VideoJobItem[]>([]);
  const [images, setImages] = useState<GenerationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = (signal?: AbortSignal) => {
    if (!token) return;
    setLoading(true);
    Promise.all([
      listVideoJobs(token, 24, 0, signal).catch(() => ({ data: [] })),
      listGenerations(token, 'image', 24, 0, signal).catch(() => ({ data: [] })),
    ])
      .then(([v, i]) => {
        setVideos(v.data);
        setImages(i.data);
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  };

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (!token) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[var(--bg)] px-4 pb-28 pt-10 text-center">
        <div className="vector-panel max-w-sm space-y-4 p-7">
          <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
            Asset Library
          </h2>
          <p className="text-[13.5px] text-[var(--muted)]">
            Sign in to view your generated videos, images, and active rendering queue.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to access your library.')}
            className="liquid-glass-cta h-12 w-full text-[14px] cursor-pointer"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-28 pt-5 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] space-y-5 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
              Library
            </h1>
            <p className="text-[13.5px] text-[var(--muted)]">
              Private history of your generated clips and images.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="reikai-glass-capsule flex rounded-full p-1">
              {(['video', 'image'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`touch-press rounded-full px-5 py-1.5 text-[13px] font-bold cursor-pointer ${
                    tab === t
                      ? 'bg-[var(--brand)] text-[var(--brand-ink)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {t === 'video' ? 'Videos' : 'Images'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => load()}
              disabled={loading}
              className="touch-press flex h-10 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 text-[13px] font-semibold text-[var(--ink)] disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {tab === 'video' ? (
          videos.length === 0 ? (
            <div className="vector-panel p-10 text-center text-[14px] text-[var(--muted)]">
              No videos yet. Create your first clip inside Video Studio.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((job) => (
                <div key={job.id} className="vector-card overflow-hidden">
                  <div className="aspect-video w-full bg-[var(--surface-subtle)]">
                    {job.status === 'done' && job.video_key ? (
                      <MediaThumb kind="video" id={job.id} token={token} />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-1.5 text-[12px] text-[var(--muted)]">
                        {(job.status === 'running' || job.status === 'queued' || job.status === 'sending') && (
                          <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
                        )}
                        <span className="font-bold uppercase">{job.status}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-[var(--ink)]">{job.model || 'Video job'}</p>
                      <p className="text-[12px] text-[var(--muted)] tabular-nums">
                        {job.seconds}s · {job.resolution}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--brand-50)] px-2.5 py-1 text-[11px] font-bold text-[var(--brand)] tabular-nums">
                      ৳{formatCreditNumber(job.cost, creditsPerBdt, 'cost')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : images.length === 0 ? (
          <div className="vector-panel p-10 text-center text-[14px] text-[var(--muted)]">
            No images yet. Generate your first frame inside Image Studio.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((gen) => (
              <div key={gen.id} className="vector-card overflow-hidden">
                <div className="aspect-[3/4] w-full bg-[var(--surface-subtle)]">
                  {gen.status === 'done' && gen.has_asset ? (
                    <MediaThumb kind="asset" id={gen.id} token={token} />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1.5 text-[12px] text-[var(--muted)]">
                      {(gen.status === 'running' || gen.status === 'queued' || gen.status === 'sending') && (
                        <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
                      )}
                      <span className="font-bold uppercase">{gen.status}</span>
                    </div>
                  )}
                </div>
                <div className="px-3.5 py-2.5">
                  <p className="truncate text-[13px] font-bold text-[var(--ink)]">{gen.model}</p>
                  <p className="text-[11.5px] text-[var(--muted)] tabular-nums">
                    ৳{formatCreditNumber(gen.cost, creditsPerBdt, 'cost')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
