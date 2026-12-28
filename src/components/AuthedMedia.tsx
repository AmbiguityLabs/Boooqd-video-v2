import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Volume2, VolumeX } from 'lucide-react';
import { fetchAuthedMediaBlob } from '../lib/api';

interface AuthedMediaProps {
  kind: 'video' | 'asset';
  id: string;
  token: string | null;
  alt: string;
  className?: string;
  controls?: boolean;
  autoPlayVisible?: boolean;
}

export function AuthedMedia({
  kind,
  id,
  token,
  alt,
  className = '',
  controls = false,
  autoPlayVisible = true,
}: AuthedMediaProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [contentType, setContentType] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setInView(true);
        }
        if (kind === 'video' && videoRef.current && autoPlayVisible) {
          if (entry?.isIntersecting) {
            void videoRef.current.play().catch(() => {});
          } else {
            videoRef.current.pause();
          }
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [autoPlayVisible, kind]);

  useEffect(() => {
    if (!inView || !token || !id) return;
    const ctrl = new AbortController();
    let createdUrl = '';
    setError(null);
    fetchAuthedMediaBlob(kind, id, token, ctrl.signal)
      .then((res) => {
        createdUrl = res.url;
        setSrc(res.url);
        setContentType(res.contentType);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to load media.');
      });

    return () => {
      ctrl.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [id, inView, kind, token]);

  const isVideo = kind === 'video' || contentType.startsWith('video/');

  return (
    <div ref={hostRef} className={`relative w-full h-full bg-[var(--raised)] overflow-hidden ${className}`}>
      {error ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center text-[var(--muted)]">
          <AlertCircle className="w-4 h-4 text-[var(--danger)]" strokeWidth={1.5} aria-hidden="true" />
          <span className="text-[12px]">{error}</span>
        </div>
      ) : !src ? (
        <div className="w-full h-full quiet-skeleton" aria-label={`Loading ${alt}`} />
      ) : isVideo ? (
        <>
          <video
            ref={videoRef}
            src={src}
            muted={muted}
            loop
            playsInline
            controls={controls}
            preload="metadata"
            aria-label={alt}
            className="w-full h-full object-cover"
          />
          {!controls ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMuted((m) => !m);
              }}
              aria-label={muted ? 'Unmute video' : 'Mute video'}
              className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/70 text-[var(--text)] inline-flex items-center justify-center hover:bg-black/85 quiet-transition-hover cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>
          ) : null}
        </>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      )}
    </div>
  );
}
