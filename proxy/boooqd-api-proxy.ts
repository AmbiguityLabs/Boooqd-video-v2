export interface ProxyEnv {
  API_WORKER: { fetch(input: Request | string, init?: RequestInit): Promise<Response> };
  PRIVATE_ACCESS_KEY: string;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const SLUG = '[A-Za-z0-9._-]+';

const PUBLIC_GET_PATTERNS: RegExp[] = [
  /^\/models$/,
  /^\/v1\/models$/,
  new RegExp(`^\\/v1\\/models\\/${SLUG}$`),
  /^\/catalog$/,
  /^\/v1\/catalog$/,
  /^\/v1\/catalog\/all$/,
  new RegExp(`^\\/v1\\/catalog\\/(?:video|image|audio|text)\\/${SLUG}$`, 'i'),
  /^\/v1\/showcase$/,
  /^\/v1\/topup\/methods$/,
];

const PUBLIC_POST_PATTERNS: RegExp[] = [
  /^\/v1\/jobs\/estimate$/,
  /^\/v1\/generations\/estimate$/,
];

const AUTH_ROUTE_RULES: { methods: Set<string>; pattern: RegExp }[] = [
  { methods: new Set(['GET']), pattern: /^\/v1\/(?:me|wallet|ledger|orders)$/ },
  { methods: new Set(['GET', 'POST']), pattern: /^\/v1\/jobs$/ },
  { methods: new Set(['POST']), pattern: /^\/jobs$/ },
  { methods: new Set(['GET', 'HEAD']), pattern: new RegExp(`^\\/(?:v1\\/)?(?:jobs|videos)\\/${UUID}$`, 'i') },
  { methods: new Set(['POST']), pattern: new RegExp(`^\\/(?:v1\\/)?jobs\\/${UUID}\\/cancel$`, 'i') },
  { methods: new Set(['GET', 'POST']), pattern: /^\/v1\/generations$/ },
  { methods: new Set(['GET']), pattern: new RegExp(`^\\/v1\\/generations\\/${UUID}$`, 'i') },
  { methods: new Set(['POST']), pattern: new RegExp(`^\\/v1\\/generations\\/${UUID}\\/cancel$`, 'i') },
  { methods: new Set(['GET']), pattern: new RegExp(`^\\/v1\\/assets\\/${UUID}$`, 'i') },
  { methods: new Set(['POST']), pattern: /^\/(?:v1\/)?uploads$/ },
  { methods: new Set(['POST']), pattern: /^\/(?:v1\/)?topup$/ },
  { methods: new Set(['POST']), pattern: /^\/v1\/topup\/(?:order|verify)$/ },
  { methods: new Set(['GET', 'POST']), pattern: /^\/v1\/keys$/ },
  { methods: new Set(['DELETE']), pattern: new RegExp(`^\\/v1\\/keys\\/${UUID}$`, 'i') },
];

const ALLOWED_FORWARD_HEADERS = [
  'authorization',
  'x-api-key',
  'content-type',
  'content-length',
  'accept',
  'range',
  'idempotency-key',
  'x-request-id',
];

const ALLOWED_ORIGINS = new Set(['https://boooqd.com', 'https://bookvoidbd.pages.dev']);

const ESTIMATE_WINDOW_MS = 60_000;
const ESTIMATE_MAX_PER_IP = 30;
const estimateHitsByIp = new Map<string, number[]>();

function checkPublicEstimateRateLimit(ip: string, nowMs = Date.now()): number | null {
  const cutoff = nowMs - ESTIMATE_WINDOW_MS;
  if (estimateHitsByIp.size > 2000) {
    for (const [k, ts] of estimateHitsByIp) {
      const kept = ts.filter((t) => t > cutoff);
      if (kept.length === 0) estimateHitsByIp.delete(k);
      else estimateHitsByIp.set(k, kept);
    }
  }
  const recent = (estimateHitsByIp.get(ip) || []).filter((t) => t > cutoff);
  if (recent.length >= ESTIMATE_MAX_PER_IP) {
    estimateHitsByIp.set(ip, recent);
    const oldest = recent[0] ?? nowMs;
    return Math.max(1, Math.ceil((oldest + ESTIMATE_WINDOW_MS - nowMs) / 1000));
  }
  recent.push(nowMs);
  estimateHitsByIp.set(ip, recent);
  return null;
}

function jsonErr(error: string, message: string, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify({ error, message }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      ...extraHeaders,
    },
  });
}

function hasPathTraversal(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return (
    pathname.includes('..') ||
    pathname.includes('//') ||
    pathname.includes('\\') ||
    lower.includes('%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c')
  );
}

export async function handleApiProxy(req: Request, env: ProxyEnv): Promise<Response> {
  if (!env.API_WORKER || !env.PRIVATE_ACCESS_KEY?.trim()) {
    return jsonErr('proxy_unconfigured', 'API proxy is temporarily unavailable.', 503);
  }

  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) {
    return jsonErr('not_found', 'Endpoint not found.', 404);
  }
  if (hasPathTraversal(url.pathname)) {
    return jsonErr('forbidden', 'Invalid path.', 403);
  }

  const origin = req.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin) && origin !== url.origin) {
    return jsonErr('forbidden', 'Cross-origin request denied.', 403);
  }

  if (req.method === 'OPTIONS') {
    const headers: Record<string, string> = {
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, X-API-Key, Content-Type, Range, Idempotency-Key, X-Request-Id',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    };
    if (origin && (ALLOWED_ORIGINS.has(origin) || origin === url.origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
    }
    return new Response(null, { status: 204, headers });
  }

  const upstreamPath = url.pathname.slice(4); // strips leading "/api"
  // Block admin upload target and all internal/admin/webhook/doc/input paths
  const hasBlockedQueryParam = Array.from(url.searchParams.entries()).some(([k, v]) => {
    const lk = k.toLowerCase();
    const lv = v.toLowerCase();
    return (lk === 'target' && lv === 'beatapi') || (lk === 'pricing' && lv === 'true');
  });
  if (
    hasBlockedQueryParam ||
    upstreamPath === '/health' ||
    upstreamPath === '/v1/health' ||
    upstreamPath === '/openapi.json' ||
    upstreamPath === '/v1/openapi.json' ||
    upstreamPath === '/v1' ||
    upstreamPath === '/v1/docs' ||
    upstreamPath.startsWith('/admin/') ||
    upstreamPath.startsWith('/v1/admin/') ||
    upstreamPath.startsWith('/webhook/') ||
    upstreamPath.startsWith('/v1/webhook/') ||
    upstreamPath.startsWith('/ai/') ||
    upstreamPath.startsWith('/v1/ai/') ||
    upstreamPath.startsWith('/inputs/')
  ) {
    return jsonErr('forbidden', 'This endpoint is not accessible via the public site proxy.', 403);
  }

  const isPublicGet = req.method === 'GET' && PUBLIC_GET_PATTERNS.some((re) => re.test(upstreamPath));
  const isPublicPost = req.method === 'POST' && PUBLIC_POST_PATTERNS.some((re) => re.test(upstreamPath));
  const isPublic = isPublicGet || isPublicPost;

  const matchedAuthRule = AUTH_ROUTE_RULES.find(
    (rule) => rule.methods.has(req.method) && rule.pattern.test(upstreamPath),
  );

  if (!isPublic && !matchedAuthRule) {
    return jsonErr('forbidden', 'Endpoint is not allowed.', 403);
  }

  if (isPublicPost) {
    const clientIp = req.headers.get('cf-connecting-ip')?.trim() || 'unknown';
    const retryAfterSec = checkPublicEstimateRateLimit(clientIp);
    if (retryAfterSec !== null) {
      return jsonErr(
        'rate_limited',
        'Too many estimate requests. Please wait a moment and try again.',
        429,
        { 'Retry-After': String(retryAfterSec) },
      );
    }
  }

  if (matchedAuthRule) {
    const authHeader = req.headers.get('authorization')?.trim() || '';
    const apiKeyHeader = req.headers.get('x-api-key')?.trim() || '';
    if (!authHeader && !apiKeyHeader) {
      return jsonErr('unauthorized', 'Authentication required.', 401);
    }
  }

  const forwardHeaders = new Headers();
  for (const name of ALLOWED_FORWARD_HEADERS) {
    const val = req.headers.get(name);
    if (val !== null) forwardHeaders.set(name, val);
  }
  // Never allow client-supplied private/access/admin headers to reach the backend Worker
  forwardHeaders.set('X-Private-Key', env.PRIVATE_ACCESS_KEY.trim());

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const upstreamReq = new Request(`https://video.boooqd.com${upstreamPath}${url.search}`, {
    method: req.method,
    headers: forwardHeaders,
    body: hasBody ? req.body : undefined,
    redirect: 'manual',
  });

  const upstreamRes = await env.API_WORKER.fetch(upstreamReq);
  const resHeaders = new Headers(upstreamRes.headers);
  resHeaders.set('X-Content-Type-Options', 'nosniff');
  resHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!resHeaders.has('Content-Security-Policy')) {
    resHeaders.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  }
  resHeaders.delete('Access-Control-Allow-Origin');
  resHeaders.delete('Access-Control-Allow-Credentials');
  if (origin && (ALLOWED_ORIGINS.has(origin) || origin === url.origin)) {
    resHeaders.set('Access-Control-Allow-Origin', origin);
    resHeaders.set('Vary', 'Origin');
  }

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders,
  });
}

export default {
  fetch(req: Request, env: ProxyEnv): Promise<Response> {
    return handleApiProxy(req, env);
  },
};
