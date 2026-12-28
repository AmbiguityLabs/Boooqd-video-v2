import type {
  CatalogAllResponse,
  CatalogModelDetail,
  EstimateResult,
  GenerationItem,
  LedgerEntry,
  MfsId,
  OrderEntry,
  ShowcaseItem,
  TopupMethodsResponse,
  TopupOrderResponse,
  TopupVerifyResponse,
  VideoJobItem,
  VideoModelSummary,
  WalletData,
} from '../types/studio';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'request_failed') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const BLOCKED_TOKEN_PATTERNS = [
  new RegExp(atob('YmVhdGFwaXxwaWFwaQ=='), 'i'),
  /\b(upstream|provider|subrequest|postgrest)\b/i,
  /_key\b/i,
  /_url\b/i,
];

export function sanitizeUserMessage(raw: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 220) return fallback;
  if (BLOCKED_TOKEN_PATTERNS.some((re) => re.test(trimmed))) return fallback;
  return trimmed;
}

export function generateIdempotencyKey(prefix = 'bq'): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`.slice(0, 48);
}

export function formatCreditsToBdt(rawCredits: number | null, creditsPerBdt: number | null, mode: 'balance' | 'cost'): string | null {
  if (rawCredits === null || !Number.isFinite(rawCredits)) return null;
  if (!creditsPerBdt || !Number.isFinite(creditsPerBdt) || creditsPerBdt <= 0) return null;
  const scaled = (rawCredits / creditsPerBdt) * 100;
  const rounded = mode === 'balance' ? Math.floor(scaled) / 100 : Math.ceil(scaled) / 100;
  return `৳${rounded.toLocaleString('en-US', { minimumFractionDigits: rounded % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export function formatCreditNumber(rawCredits: number | null, creditsPerBdt: number | null, mode: 'balance' | 'cost'): string {
  if (rawCredits === null || !Number.isFinite(rawCredits)) return '—';
  if (creditsPerBdt && Number.isFinite(creditsPerBdt) && creditsPerBdt > 0) {
    const scaled = (rawCredits / creditsPerBdt) * 100;
    const rounded = mode === 'balance' ? Math.floor(scaled) / 100 : Math.ceil(scaled) / 100;
    return rounded.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  return Math.round(rawCredits).toLocaleString('en-US');
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE' | 'HEAD';
  token?: string | null;
  body?: unknown;
  rawBody?: BodyInit;
  contentType?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers = new Headers();
  if (opts.token) {
    headers.set('Authorization', `Bearer ${opts.token}`);
  }
  if (opts.idempotencyKey) {
    headers.set('Idempotency-Key', opts.idempotencyKey);
  }
  if (opts.contentType) {
    headers.set('Content-Type', opts.contentType);
  } else if (opts.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api/v1${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.rawBody !== undefined ? opts.rawBody : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });

  const payload = (await res.json().catch(() => null)) as
    | ({ error?: string | { code?: string; message?: string }; message?: string } & T)
    | null;

  if (!res.ok) {
    const code =
      typeof payload?.error === 'object' && payload.error?.code
        ? payload.error.code
        : typeof payload?.error === 'string'
          ? payload.error
          : `http_${res.status}`;
    const rawMsg =
      typeof payload?.error === 'object' && payload.error?.message
        ? payload.error.message
        : payload?.message;
    const fallback =
      res.status === 401
        ? 'Please sign in to continue.'
        : res.status === 429
          ? 'Too many requests. Wait a moment and try again.'
          : res.status >= 500
            ? 'Service is temporarily unavailable. Please try again.'
            : 'Request could not be completed.';
    throw new ApiError(sanitizeUserMessage(rawMsg, fallback), res.status, code);
  }

  return (payload ?? ({} as T)) as T;
}

// Public Catalog & Discovery
export async function fetchVideoModels(signal?: AbortSignal): Promise<VideoModelSummary[]> {
  const res = await apiRequest<{ data?: VideoModelSummary[] }>('/models', { signal });
  return Array.isArray(res.data) ? res.data : [];
}

export async function fetchCatalogAll(signal?: AbortSignal): Promise<CatalogAllResponse> {
  return apiRequest<CatalogAllResponse>('/catalog/all', { signal });
}

export async function fetchCatalogModelDetail(
  category: 'image' | 'audio',
  modelId: string,
  signal?: AbortSignal,
): Promise<CatalogModelDetail> {
  const res = await apiRequest<{ data: CatalogModelDetail }>(
    `/catalog/${category}/${encodeURIComponent(modelId)}`,
    { signal },
  );
  return res.data;
}

export async function fetchShowcase(limit = 20, offset = 0, signal?: AbortSignal): Promise<{ data: ShowcaseItem[]; hasMore: boolean }> {
  const res = await apiRequest<{ data?: ShowcaseItem[]; meta?: { has_more?: boolean } }>(
    `/showcase?limit=${limit}&offset=${offset}`,
    { signal },
  );
  return {
    data: Array.isArray(res.data) ? res.data : [],
    hasMore: Boolean(res.meta?.has_more),
  };
}

// Estimates (debounced by callers; pass AbortSignal)
export async function estimateVideoJob(body: Record<string, unknown>, token?: string | null, signal?: AbortSignal): Promise<EstimateResult> {
  const res = await apiRequest<{ data: EstimateResult }>('/jobs/estimate', {
    method: 'POST',
    body,
    token,
    signal,
  });
  return res.data;
}

export async function estimateGeneration(body: Record<string, unknown>, token?: string | null, signal?: AbortSignal): Promise<EstimateResult> {
  const res = await apiRequest<{ data: EstimateResult }>('/generations/estimate', {
    method: 'POST',
    body,
    token,
    signal,
  });
  return res.data;
}

// Uploads (same-origin multipart)
export async function uploadMediaFile(
  file: File,
  token: string,
  onProgress?: (pct: number) => void,
): Promise<{ key: string; mime?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/uploads');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      let json: { key?: string; error?: string; message?: string; mime?: string } | null = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        json = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && json?.key) {
        resolve({ key: json.key, mime: json.mime });
      } else {
        reject(new ApiError(sanitizeUserMessage(json?.message, 'Upload failed. Check file type and size.'), xhr.status, json?.error || 'upload_failed'));
      }
    };
    xhr.onerror = () => reject(new ApiError('Upload failed due to a network error.', 0, 'network'));
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

// Video Jobs
export async function createVideoJob(
  body: Record<string, unknown>,
  token: string,
  idempotencyKey: string,
): Promise<{ id: string; model?: string; cost?: number }> {
  return apiRequest<{ id: string; model?: string; cost?: number }>('/jobs', {
    method: 'POST',
    token,
    body,
    idempotencyKey,
  });
}

export async function getVideoJob(id: string, token: string, signal?: AbortSignal): Promise<VideoJobItem> {
  return apiRequest<VideoJobItem>(`/jobs/${id}`, { token, signal });
}

export async function listVideoJobs(token: string, limit = 24, offset = 0, signal?: AbortSignal): Promise<{ data: VideoJobItem[]; hasMore: boolean }> {
  const res = await apiRequest<{ data?: VideoJobItem[]; meta?: { has_more?: boolean } }>(
    `/jobs?limit=${limit}&offset=${offset}`,
    { token, signal },
  );
  return { data: Array.isArray(res.data) ? res.data : [], hasMore: Boolean(res.meta?.has_more) };
}

export async function cancelVideoJob(id: string, token: string): Promise<void> {
  await apiRequest(`/jobs/${id}/cancel`, { method: 'POST', token });
}

// Image / Audio Generations
export async function createGeneration(
  body: Record<string, unknown>,
  token: string,
  idempotencyKey: string,
): Promise<GenerationItem> {
  const res = await apiRequest<{ data: GenerationItem }>('/generations', {
    method: 'POST',
    token,
    body,
    idempotencyKey,
  });
  return res.data;
}

export async function getGeneration(id: string, token: string, signal?: AbortSignal): Promise<GenerationItem> {
  const res = await apiRequest<{ data: GenerationItem }>(`/generations/${id}`, { token, signal });
  return res.data;
}

export async function listGenerations(
  token: string,
  category: 'image' | 'audio' = 'image',
  limit = 24,
  offset = 0,
  signal?: AbortSignal,
): Promise<{ data: GenerationItem[]; hasMore: boolean }> {
  const res = await apiRequest<{ data?: GenerationItem[]; meta?: { has_more?: boolean } }>(
    `/generations?category=${category}&limit=${limit}&offset=${offset}`,
    { token, signal },
  );
  return { data: Array.isArray(res.data) ? res.data : [], hasMore: Boolean(res.meta?.has_more) };
}

export async function cancelGeneration(id: string, token: string): Promise<void> {
  await apiRequest(`/generations/${id}/cancel`, { method: 'POST', token });
}

// Owner-only binary media fetch (Bearer JWT -> Blob URL; see backend signed-URL note in audit report)
export async function fetchAuthedMediaBlob(
  kind: 'video' | 'asset',
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ url: string; contentType: string }> {
  const path = kind === 'video' ? `/api/v1/videos/${id}` : `/api/v1/assets/${id}`;
  const res = await fetch(path, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!res.ok) {
    throw new ApiError(res.status === 404 ? 'Media is not ready yet.' : 'Could not load media.', res.status);
  }
  const contentType = res.headers.get('Content-Type') || (kind === 'video' ? 'video/mp4' : 'image/png');
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), contentType };
}

// Wallet, Orders, Ledger, Top-up
export async function fetchWallet(token: string, signal?: AbortSignal): Promise<WalletData> {
  const res = await apiRequest<{ data: WalletData }>('/wallet', { token, signal });
  return res.data;
}

export async function fetchOrders(token: string, limit = 30, offset = 0, signal?: AbortSignal): Promise<{ data: OrderEntry[]; hasMore: boolean }> {
  const res = await apiRequest<{ data?: OrderEntry[]; meta?: { has_more?: boolean } }>(
    `/orders?limit=${limit}&offset=${offset}`,
    { token, signal },
  );
  return { data: Array.isArray(res.data) ? res.data : [], hasMore: Boolean(res.meta?.has_more) };
}

export async function fetchLedger(token: string, limit = 30, offset = 0, signal?: AbortSignal): Promise<{ data: LedgerEntry[]; hasMore: boolean }> {
  const res = await apiRequest<{ data?: LedgerEntry[]; meta?: { has_more?: boolean } }>(
    `/ledger?limit=${limit}&offset=${offset}`,
    { token, signal },
  );
  return { data: Array.isArray(res.data) ? res.data : [], hasMore: Boolean(res.meta?.has_more) };
}

export async function createTopupCheckout(amountBdt: number, token: string): Promise<string> {
  const res = await apiRequest<{ url?: string }>('/topup', {
    method: 'POST',
    token,
    body: { amount: amountBdt },
  });
  if (!res.url) {
    throw new ApiError('Checkout link could not be created.', 502, 'checkout');
  }
  return res.url;
}

export async function fetchTopupMethods(signal?: AbortSignal): Promise<TopupMethodsResponse> {
  return apiRequest<TopupMethodsResponse>('/topup/methods', { signal });
}

export async function createTopupOrder(amountBdt: number, token: string): Promise<TopupOrderResponse> {
  return apiRequest<TopupOrderResponse>('/topup/order', {
    method: 'POST',
    token,
    body: { amount: amountBdt },
  });
}

export async function verifyTopupPayment(
  params: { order_id: string; mfs_type: MfsId; txn_id?: string; sender?: string },
  token: string,
): Promise<TopupVerifyResponse> {
  return apiRequest<TopupVerifyResponse>('/topup/verify', {
    method: 'POST',
    token,
    body: params,
  });
}
