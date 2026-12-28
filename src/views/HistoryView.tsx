import React, { useCallback, useEffect, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { AuthedMedia } from '../components/AuthedMedia';
import {
  CornerBrackets,
  IconApertureFrame,
  IconArchiveVault,
  IconArrowRightSharp,
  IconCinemaFrame,
} from '../components/StudioIcons';
import { Button, Drawer, ErrorState, Skeleton, StatusLabel } from '../components/ui/Primitives';
import {
  ApiError,
  fetchAuthedMediaBlob,
  formatCreditNumber,
  listGenerations,
  listVideoJobs,
} from '../lib/api';
import { formatModelName } from '../lib/schema';
import { getCachedJobPrompt } from '../lib/storage';
import { STUDIO_VISUALS } from '../lib/visuals';
import type { GenerationItem, StudioRoute, VideoJobItem } from '../types/studio';

interface HistoryViewProps {
  token: string | null;
  creditsPerBdt: number | null;
  onRequireAuth: (note?: string) => void;
  onNavigate: (route: StudioRoute) => void;
  onReuseVideo: (payload: {
    model: string;
    prompt: string;
    seconds?: number;
    resolution?: string;
    aspect_ratio?: string;
  }) => void;
  onReuseImage: (payload: {
    model: string;
    prompt: string;
    values?: Record<string, unknown>;
  }) => void;
}

type HistoryTab = 'all' | 'video' | 'image';

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function EmptyArchivePanel({
  title,
  message,
  ctaLabel,
  onAction,
}: {
  title: string;
  message: string;
  ctaLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="relative border border-[var(--border)] rounded-[4px] bg-[var(--surface)] p-10 md:p-16 flex flex-col items-center text-center gap-6 arch-grid-bg">
      <CornerBrackets />
      <div className="grid grid-cols-3 gap-2 w-full max-w-sm">
        <div className="aspect-[4/3] rounded-[3px] overflow-hidden border border-[var(--border)]">
          <img src={STUDIO_VISUALS.presetCrimson} alt="" aria-hidden="true" className="w-full h-full object-cover opacity-55" />
        </div>
        <div className="aspect-[4/3] rounded-[3px] overflow-hidden border border-[var(--accent)]/60">
          <img src={STUDIO_VISUALS.dustArena} alt="" aria-hidden="true" className="w-full h-full object-cover" />
        </div>
        <div className="aspect-[4/3] rounded-[3px] overflow-hidden border border-[var(--border)]">
          <img src={STUDIO_VISUALS.limeStreet} alt="" aria-hidden="true" className="w-full h-full object-cover opacity-55" />
        </div>
      </div>

      <div className="space-y-1.5 max-w-md">
        <h2 className="text-[20px] font-extrabold font-display uppercase text-white">{title}</h2>
        <p className="text-[13px] text-[var(--muted)]">{message}</p>
      </div>

      <Button variant="primary" size="md" onClick={onAction}>
        <span>{ctaLabel}</span>
        <IconArrowRightSharp size={14} />
      </Button>
    </div>
  );
}

export function HistoryView({
  token,
  creditsPerBdt,
  onRequireAuth,
  onNavigate,
  onReuseVideo,
  onReuseImage,
}: HistoryViewProps) {
  const [tab, setTab] = useState<HistoryTab>('all');
  const [videos, setVideos] = useState<VideoJobItem[]>([]);
  const [images, setImages] = useState<GenerationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<VideoJobItem | null>(null);
  const [selectedImage, setSelectedImage] = useState<GenerationItem | null>(null);
  const [downloading, setDownloading] = useState(false);

  const loadData = useCallback(() => {
    if (!token) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      listVideoJobs(token, 30, 0, ctrl.signal),
      listGenerations(token, 'image', 30, 0, ctrl.signal),
    ])
      .then(([vidRes, imgRes]) => {
        setVideos(vidRes.data);
        setImages(imgRes.data);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load archive.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [token]);

  useEffect(() => {
    return loadData();
  }, [loadData]);

  const handleDownload = async (kind: 'video' | 'asset', id: string, ext: string) => {
    if (!token) return;
    setDownloading(true);
    try {
      const { url } = await fetchAuthedMediaBlob(kind, id, token);
      const a = document.createElement('a');
      a.href = url;
      a.download = `boooqd-${id.slice(0, 8)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      // silent
    } finally {
      setDownloading(false);
    }
  };

  const totalCount = videos.length + images.length;
  const cachedVideo = selectedVideo ? getCachedJobPrompt(selectedVideo.id) : null;
  const cachedImage = selectedImage ? getCachedJobPrompt(selectedImage.id) : null;

  const tabs: { id: HistoryTab; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'all', label: 'All Assets', count: totalCount, icon: <IconArchiveVault size={15} /> },
    { id: 'video', label: 'Videos', count: videos.length, icon: <IconCinemaFrame size={15} /> },
    { id: 'image', label: 'Images', count: images.length, icon: <IconApertureFrame size={15} /> },
  ];

  const visibleVideos = tab === 'image' ? [] : videos;
  const visibleImages = tab === 'video' ? [] : images;

  return (
    <div className="max-w-[1440px] mx-auto w-full px-4 md:px-6 py-6 space-y-6">
      {/* Top Horizontal Filter Strip (eliminates double left sidebar next to global icon rail) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Asset filters">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 h-9 px-3.5 text-[12px] font-semibold uppercase tracking-wide border-b-2 studio-transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white border-[var(--accent)]'
                    : 'text-[var(--muted)] border-transparent hover:text-white'
                }`}
              >
                <span className={active ? 'text-[var(--accent)]' : ''}>{item.icon}</span>
                <span>{item.label}</span>
                <span className="text-[11px] tabular-nums text-[var(--subtle)]">{item.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onNavigate('image')}>
            New image
          </Button>
          <Button variant="primary" size="sm" onClick={() => onNavigate('video')}>
            New video
          </Button>
        </div>
      </div>

      {!token ? (
        <EmptyArchivePanel
          title="Sign in to access your archive"
          message="Your generated videos and images are stored privately inside your account."
          ctaLabel="Sign in"
          onAction={() => onRequireAuth('Sign in to view your generated assets.')}
        />
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-video w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : visibleVideos.length === 0 && visibleImages.length === 0 ? (
        <EmptyArchivePanel
          title="Archive is empty"
          message="Generate a video clip or image to start building your contact sheet."
          ctaLabel="Start generating"
          onAction={() => onNavigate(tab === 'image' ? 'image' : 'video')}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {visibleVideos.map((v) => (
            <button
              key={`v-${v.id}`}
              type="button"
              onClick={() => setSelectedVideo(v)}
              className="group text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-[4px] overflow-hidden studio-transition cursor-pointer"
            >
              <div className="aspect-video w-full bg-[var(--rail)]">
                {v.status === 'done' ? (
                  <AuthedMedia kind="video" id={v.id} token={token} alt={v.model || 'Video'} autoPlayVisible={false} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <StatusLabel status={v.status} />
                  </div>
                )}
              </div>
              <div className="p-3 space-y-1">
                <p className="text-[13px] font-semibold text-white truncate">
                  {v.model ? formatModelName(v.model) : 'Video'}
                </p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                  Video · {v.seconds}s · {v.resolution} · {formatDate(v.created_at)}
                </p>
              </div>
            </button>
          ))}

          {visibleImages.map((img) => (
            <button
              key={`i-${img.id}`}
              type="button"
              onClick={() => setSelectedImage(img)}
              className="group text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-[4px] overflow-hidden studio-transition cursor-pointer"
            >
              <div className="aspect-video w-full bg-[var(--rail)]">
                {img.status === 'done' && img.has_asset ? (
                  <AuthedMedia kind="asset" id={img.id} token={token} alt={img.model} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <StatusLabel status={img.status} />
                  </div>
                )}
              </div>
              <div className="p-3 space-y-1">
                <p className="text-[13px] font-semibold text-white truncate">
                  {formatModelName(img.model)}
                </p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                  Image · {formatDate(img.created_at)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Video Detail Drawer */}
      <Drawer
        open={Boolean(selectedVideo)}
        onClose={() => setSelectedVideo(null)}
        title={selectedVideo?.model ? formatModelName(selectedVideo.model) : 'Video details'}
      >
        {selectedVideo && token ? (
          <div className="space-y-5">
            <div className="aspect-video w-full rounded-[4px] overflow-hidden bg-[var(--rail)] border border-[var(--border)]">
              {selectedVideo.status === 'done' ? (
                <AuthedMedia kind="video" id={selectedVideo.id} token={token} alt="Video preview" controls />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <StatusLabel status={selectedVideo.status} />
                </div>
              )}
            </div>

            <div className="divide-y divide-[var(--border)] text-[13px]">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--muted)]">Status</span>
                <StatusLabel status={selectedVideo.status} />
              </div>
              <div className="flex items-center justify-between py-2.5 tabular-nums">
                <span className="text-[var(--muted)]">Settings</span>
                <span>
                  {selectedVideo.seconds}s · {selectedVideo.resolution}
                  {selectedVideo.aspect_ratio ? ` · ${selectedVideo.aspect_ratio}` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 tabular-nums">
                <span className="text-[var(--muted)]">Cost</span>
                <span>{formatCreditNumber(selectedVideo.cost, creditsPerBdt, 'cost')} credits</span>
              </div>
              <div className="flex items-center justify-between py-2.5 tabular-nums">
                <span className="text-[var(--muted)]">Created</span>
                <span>{formatDate(selectedVideo.created_at)}</span>
              </div>
              {cachedVideo?.prompt ? (
                <div className="pt-3 space-y-1">
                  <span className="text-[11px] uppercase tracking-wider text-[var(--muted)]">Saved prompt</span>
                  <p className="text-[13px] text-white leading-relaxed">{cachedVideo.prompt}</p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {selectedVideo.status === 'done' ? (
                <Button
                  variant="primary"
                  loading={downloading}
                  onClick={() => handleDownload('video', selectedVideo.id, 'mp4')}
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Download MP4</span>
                </Button>
              ) : null}
              <Button
                variant="secondary"
                onClick={() => {
                  onReuseVideo({
                    model: selectedVideo.model || 'kling-v4.5-preview',
                    prompt: cachedVideo?.prompt || '',
                    seconds: selectedVideo.seconds,
                    resolution: selectedVideo.resolution,
                    aspect_ratio: selectedVideo.aspect_ratio || undefined,
                  });
                  setSelectedVideo(null);
                  onNavigate('video');
                }}
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Load in Video Studio</span>
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      {/* Image Detail Drawer */}
      <Drawer
        open={Boolean(selectedImage)}
        onClose={() => setSelectedImage(null)}
        title={selectedImage ? formatModelName(selectedImage.model) : 'Image details'}
      >
        {selectedImage && token ? (
          <div className="space-y-5">
            <div className="aspect-square w-full rounded-[4px] overflow-hidden bg-[var(--rail)] border border-[var(--border)]">
              {selectedImage.status === 'done' && selectedImage.has_asset ? (
                <AuthedMedia kind="asset" id={selectedImage.id} token={token} alt="Image preview" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <StatusLabel status={selectedImage.status} />
                </div>
              )}
            </div>

            <div className="divide-y divide-[var(--border)] text-[13px]">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--muted)]">Status</span>
                <StatusLabel status={selectedImage.status} />
              </div>
              <div className="flex items-center justify-between py-2.5 tabular-nums">
                <span className="text-[var(--muted)]">Cost</span>
                <span>{formatCreditNumber(selectedImage.cost, creditsPerBdt, 'cost')} credits</span>
              </div>
              <div className="flex items-center justify-between py-2.5 tabular-nums">
                <span className="text-[var(--muted)]">Created</span>
                <span>{formatDate(selectedImage.created_at)}</span>
              </div>
              {cachedImage?.prompt ? (
                <div className="pt-3 space-y-1">
                  <span className="text-[11px] uppercase tracking-wider text-[var(--muted)]">Saved prompt</span>
                  <p className="text-[13px] text-white leading-relaxed">{cachedImage.prompt}</p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {selectedImage.status === 'done' && selectedImage.has_asset ? (
                <Button
                  variant="primary"
                  loading={downloading}
                  onClick={() => handleDownload('asset', selectedImage.id, 'png')}
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Download image</span>
                </Button>
              ) : null}
              <Button
                variant="secondary"
                onClick={() => {
                  onReuseImage({
                    model: selectedImage.model,
                    prompt: cachedImage?.prompt || '',
                    values: cachedImage?.settings,
                  });
                  setSelectedImage(null);
                  onNavigate('image');
                }}
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Load in Image Studio</span>
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
