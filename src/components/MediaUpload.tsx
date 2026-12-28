import React, { useCallback, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { ApiError, uploadMediaFile } from '../lib/api';
import type { UploadedRef } from '../types/studio';

interface MediaUploadProps {
  uploads: UploadedRef[];
  maxItems: number;
  acceptKinds: ('image' | 'video' | 'audio')[];
  token: string | null;
  onRequireAuth: () => void;
  onChange: (next: UploadedRef[]) => void;
  compact?: boolean;
  label?: string;
}

// Verified limits from worker/core/config.ts
const MAX_BYTES_BY_KIND: Record<'image' | 'video' | 'audio', number> = {
  image: 10 * 1024 * 1024,
  video: 25 * 1024 * 1024,
  audio: 15 * 1024 * 1024,
};

const ACCEPT_MIME_BY_KIND: Record<'image' | 'video' | 'audio', string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/quicktime', 'video/webm'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a'],
};

function detectKind(file: File): 'image' | 'video' | 'audio' | null {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return null;
}

export function MediaUpload({
  uploads,
  maxItems,
  acceptKinds,
  token,
  onRequireAuth,
  onChange,
  compact = false,
  label = 'Reference media',
}: MediaUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const acceptAttr = acceptKinds.flatMap((k) => ACCEPT_MIME_BY_KIND[k]).join(',');

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      setError(null);
      const files = Array.from(fileList);
      if (files.length === 0) return;

      if (!token) {
        onRequireAuth();
        return;
      }

      const remaining = maxItems - uploads.length;
      if (remaining <= 0) {
        setError(`Maximum ${maxItems} file${maxItems === 1 ? '' : 's'} allowed for this model.`);
        return;
      }

      const next = [...uploads];
      for (const file of files.slice(0, remaining)) {
        const kind = detectKind(file);
        if (!kind || !acceptKinds.includes(kind)) {
          setError(`Unsupported file type. Allowed: ${acceptKinds.join(', ')}.`);
          continue;
        }
        const allowedMimes = ACCEPT_MIME_BY_KIND[kind];
        if (!allowedMimes.includes(file.type)) {
          setError(`Unsupported format for ${file.name}.`);
          continue;
        }
        const limitBytes = MAX_BYTES_BY_KIND[kind];
        if (file.size > limitBytes) {
          setError(`${file.name} exceeds ${Math.round(limitBytes / (1024 * 1024))} MB limit.`);
          continue;
        }

        try {
          setProgress(1);
          const uploaded = await uploadMediaFile(file, token, (pct) => setProgress(pct));
          const previewUrl = kind === 'image' ? URL.createObjectURL(file) : '';
          next.push({
            key: uploaded.key,
            name: file.name,
            kind,
            mime: uploaded.mime || file.type,
            previewUrl,
          });
          onChange([...next]);
        } catch (err) {
          setError(err instanceof ApiError ? err.message : 'Upload failed.');
        } finally {
          setProgress(null);
        }
      }
    },
    [acceptKinds, maxItems, onChange, onRequireAuth, token, uploads],
  );

  const removeAt = (idx: number) => {
    const item = uploads[idx];
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    onChange(uploads.filter((_, i) => i !== idx));
    setError(null);
  };

  if (maxItems <= 0) return null;

  return (
    <div
      className="space-y-2"
      onPaste={(e) => {
        const items = Array.from(e.clipboardData?.files || []);
        if (items.length > 0) {
          e.preventDefault();
          void handleFiles(items);
        }
      }}
    >
      {compact ? (
        <div className="flex items-center gap-2 flex-wrap">
          {uploads.map((u, idx) => (
            <div
              key={u.key}
              className="relative w-10 h-10 rounded-[4px] overflow-hidden border border-[var(--border)] bg-[var(--raised)] shrink-0"
            >
              {u.previewUrl ? (
                <img src={u.previewUrl} alt={u.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--muted)]">
                  {u.kind}
                </div>
              )}
              <button
                type="button"
                onClick={() => removeAt(idx)}
                aria-label={`Remove ${u.name}`}
                className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center text-[var(--text)] quiet-transition-hover cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          ))}
          {uploads.length < maxItems ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={progress !== null}
              aria-label={`Add ${label}`}
              className="w-10 h-10 rounded-[4px] border border-[var(--border)] hover:border-[var(--border-hover)] bg-[var(--raised)] text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center justify-center quiet-transition-hover cursor-pointer shrink-0"
            >
              {progress !== null ? (
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <ImagePlus className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--muted)]">{label}</span>
            <span className="text-[12px] text-[var(--muted)] tabular-nums">
              {uploads.length} / {maxItems}
            </span>
          </div>

          {uploads.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {uploads.map((u, idx) => (
                <div
                  key={u.key}
                  className="relative group rounded-[4px] overflow-hidden border border-[var(--border)] bg-[var(--raised)] aspect-video"
                >
                  {u.previewUrl ? (
                    <img src={u.previewUrl} alt={u.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center px-2 text-center">
                      <span className="text-[12px] text-[var(--text)] truncate w-full">{u.name}</span>
                      <span className="text-[11px] text-[var(--muted)]">Uploaded</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removeAt(idx)}
                    aria-label={`Remove ${u.name}`}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-[4px] bg-black/75 text-[var(--text)] inline-flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 quiet-transition-hover cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {uploads.length < maxItems ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFiles(e.dataTransfer.files);
              }}
              className={`w-full py-5 px-3 rounded-[4px] border border-dashed text-center flex flex-col items-center justify-center gap-1.5 quiet-transition-hover cursor-pointer ${
                dragging
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text)]'
                  : 'border-[var(--border-hover)] bg-[var(--raised)]/60 text-[var(--muted)] hover:text-[var(--text)] hover:border-white/25'
              }`}
            >
              {progress !== null ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
                  <span className="text-[12px] text-[var(--text)] tabular-nums">Uploading · {progress}%</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
                  <span className="text-[13px] text-[var(--text)]">Add reference image</span>
                  <span className="text-[12px] text-[var(--muted)]">Drag, paste, or tap · JPG, PNG, WebP · max 10 MB</span>
                </>
              )}
            </button>
          ) : null}
        </>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        multiple={maxItems - uploads.length > 1}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {error ? <p className="text-[12px] text-[var(--danger)]">{error}</p> : null}
    </div>
  );
}
