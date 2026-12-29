// Lightweight IndexedDB cache for first-frame video poster JPEGs captured when a user opens a video (G2).
// Never auto-downloads video blobs in the Library grid.
// Fails silently if IndexedDB or canvas export is unavailable.

const DB_NAME = 'boooqd_video_posters_v1';
const STORE_NAME = 'posters';
const DB_VERSION = 1;
const MAX_WIDTH = 480;
const JPEG_QUALITY = 0.72;
const MAX_ENTRIES = 120;

interface PosterRecord {
  id: string;
  dataUrl: string;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('savedAt', 'savedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedVideoPoster(jobId: string): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(jobId);
      req.onsuccess = () => {
        const row = req.result as PosterRecord | undefined;
        resolve(typeof row?.dataUrl === 'string' ? row.dataUrl : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function saveCachedVideoPoster(jobId: string, dataUrl: string): Promise<void> {
  if (!jobId || !dataUrl.startsWith('data:image/jpeg')) return;
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ id: jobId, dataUrl, savedAt: Date.now() } satisfies PosterRecord);

      // Opportunistically prune oldest entries if cache exceeds MAX_ENTRIES.
      const countReq = store.count();
      countReq.onsuccess = () => {
        const excess = countReq.result - MAX_ENTRIES;
        if (excess <= 0) return;
        const idx = store.index('savedAt');
        let deleted = 0;
        const cursorReq = idx.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor || deleted >= excess) return;
          cursor.delete();
          deleted += 1;
          cursor.continue();
        };
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function captureVideoPosterFromElement(video: HTMLVideoElement): string | null {
  try {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;
    const scale = Math.min(1, MAX_WIDTH / vw);
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return dataUrl.startsWith('data:image/jpeg') ? dataUrl : null;
  } catch {
    // Tainted canvas or unsupported browser
    return null;
  }
}
