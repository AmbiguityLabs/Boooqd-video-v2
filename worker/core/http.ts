import type { Env } from '../types.ts';
import { DEFAULT_VIDEO_HOST_SUFFIXES } from './config.ts';

export function corsHeaders(env: Env, extraHeaders: Record<string, string> = {}): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env.SITE_URL,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, X-API-Key, X-Private-Key, Content-Type, Range, Idempotency-Key, X-Deploy-Key, X-Request-Id',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, X-Request-Id, X-API-Version',
    Vary: 'Origin',
    ...extraHeaders,
  };
}

export function jsonResponse(
  env: Env,
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(env, extraHeaders),
    },
  });
}

export function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (
    !lower ||
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::' ||
    lower === '::1' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.local') ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata'
  ) {
    return true;
  }
  // Block non-dotted decimal, hex, and octal-style IPv4 host representations
  if (/^\d+$/.test(lower) || /^0x[0-9a-f]+$/i.test(lower) || /^0[0-7]+\./.test(lower)) {
    return true;
  }
  // Block IPv4-mapped and IPv4-compatible IPv6 addresses (e.g. ::ffff:127.0.0.1, ::ffff:7f00:1)
  if (lower.startsWith('::ffff:') || lower.startsWith('0:0:0:0:0:ffff:') || lower.startsWith('::')) {
    return true;
  }
  if (
    /^127\./.test(lower) ||
    /^0\./.test(lower) ||
    /^10\./.test(lower) ||
    /^169\.254\./.test(lower) ||
    /^192\.168\./.test(lower) ||
    /^192\.0\.0\./.test(lower)
  ) {
    return true;
  }
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(lower)) {
    return true;
  }
  // Carrier-grade NAT (100.64.0.0/10) and benchmarking (198.18.0.0/15)
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(lower) || /^198\.1[89]\./.test(lower)) {
    return true;
  }
  if (/^(fc|fd|fe80|ff|64:ff9b:|2001:0{1,4}:|2002:)/i.test(lower)) {
    return true;
  }
  return false;
}

export async function readBodyWithLimit(
  source: Request | Response,
  maxBytes: number,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: 'too_large' | 'empty' }> {
  const reader = source.body?.getReader();
  if (!reader) {
    const buf = new Uint8Array(await source.arrayBuffer());
    if (buf.byteLength === 0) return { ok: false, error: 'empty' };
    if (buf.byteLength > maxBytes) return { ok: false, error: 'too_large' };
    return { ok: true, bytes: buf };
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        chunks.length = 0;
        return { ok: false, error: 'too_large' };
      }
      chunks.push(value);
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    throw err;
  }

  if (total === 0) return { ok: false, error: 'empty' };
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: merged };
}

export function isPublicHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith('https://')) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
    return !isPrivateOrBlockedHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function isAllowedVideoUrl(rawUrl: string, env: Env): boolean {
  if (!isPublicHttpsUrl(rawUrl)) return false;
  const host = new URL(rawUrl).hostname.toLowerCase();
  const custom =
    env.ALLOWED_VIDEO_HOSTS?.trim()
      ? env.ALLOWED_VIDEO_HOSTS.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)
      : DEFAULT_VIDEO_HOST_SUFFIXES;

  return custom.some((rule) => (rule.startsWith('.') ? host.endsWith(rule) || host === rule.slice(1) : host === rule));
}

export async function validHmacHex(raw: ArrayBuffer | Uint8Array, sig: string | null, secret: string): Promise<boolean> {
  if (!secret || !/^[0-9a-f]{64}$/i.test(sig || '')) return false;
  const rawBytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const sigPairs = (sig as string).match(/../g);
  if (!sigPairs) return false;
  const sigBytes = Uint8Array.from(sigPairs, (h) => parseInt(h, 16));
  return crypto.subtle.verify('HMAC', key, sigBytes, rawBytes as unknown as BufferSource);
}

export async function constantTimeEqualText(expected: string, provided: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
  ]);
  const ab = new Uint8Array(a);
  const bb = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

export function isPrivateAccessGateActive(env: Env): boolean {
  const flag = env.REQUIRE_PRIVATE_ACCESS?.trim().toLowerCase() === 'true';
  return flag || Boolean(env.PRIVATE_ACCESS_KEY?.trim());
}

export async function verifyPrivateAccess(
  req: Request,
  env: Env,
): Promise<{ ok: true } | { ok: false; status: 401 | 503; error: 'unauthorized' | 'private_access_unconfigured' }> {
  if (!isPrivateAccessGateActive(env)) return { ok: true };
  const configured = env.PRIVATE_ACCESS_KEY?.trim() || '';
  if (!configured) {
    return { ok: false, status: 503, error: 'private_access_unconfigured' };
  }
  const directHeader = req.headers.get('X-Private-Key')?.trim() || '';
  const authHeader = req.headers.get('Authorization')?.trim() || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const provided = directHeader || bearer;
  if (!provided) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }
  return (await constantTimeEqualText(configured, provided))
    ? { ok: true }
    : { ok: false, status: 401, error: 'unauthorized' };
}

export function parseSingleByteRange(
  rangeHeader: string | null,
  totalSize: number,
): { invalid: true } | { invalid: false; offset: number; length: number; start: number; end: number } | null {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;

  let start: number;
  let end: number;
  if (startStr === '') {
    const suffix = Number(endStr);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    end = endStr ? Math.min(Number(endStr), totalSize - 1) : totalSize - 1;
  }

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || start >= totalSize) {
    return { invalid: true };
  }
  return { invalid: false, offset: start, length: end - start + 1, start, end };
}

export const agoIso = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
