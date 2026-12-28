import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker/index.ts';
import type { Env, R2BucketLike } from '../worker/types.ts';

const OWNER_KEY = 'owner-private-key-0123456789abcdef';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const FILE_ID = '22222222-2222-4222-8222-222222222222';

function makeEmptyR2(): R2BucketLike {
  return {
    async head() {
      return null;
    },
    async get() {
      return null;
    },
    async put() {},
  };
}

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    SUPABASE_URL: 'https://mock.supabase.co',
    SERVICE_KEY: 'mock-service-key',
    VT_SECRET_KEY: 'mock-vt',
    VT_WEBHOOK_SECRET: 'mock-wh',
    BEATAPI_WEBHOOK_SECRET: 'mock-beat-wh',
    SITE_URL: 'https://app.example.com',
    API_BASE_URL: 'https://video.boooqd.com',
    BEATAPI_KEY: 'mock-beat-key',
    PIAPI_KEY: 'mock-pi-key',
    VIDEOS: makeEmptyR2(),
    REQUIRE_PRIVATE_ACCESS: 'true',
    PRIVATE_ACCESS_KEY: OWNER_KEY,
    ...overrides,
  };
}

test('private access gate blocks every non-HMAC route when key is missing or wrong', async () => {
  const env = makeEnv();
  const cases: { method: string; path: string }[] = [
    { method: 'OPTIONS', path: '/v1/health' },
    { method: 'GET', path: '/health' },
    { method: 'GET', path: '/v1/health' },
    { method: 'GET', path: '/openapi.json' },
    { method: 'GET', path: '/v1/openapi.json' },
    { method: 'GET', path: '/v1' },
    { method: 'GET', path: '/v1/docs' },
    { method: 'GET', path: '/v1/showcase' },
    { method: 'GET', path: '/models' },
    { method: 'GET', path: '/v1/models' },
    { method: 'GET', path: '/v1/models/kling-v4.5-preview' },
    { method: 'GET', path: '/catalog' },
    { method: 'GET', path: '/v1/catalog/all' },
    { method: 'POST', path: '/v1/jobs/estimate' },
    { method: 'POST', path: '/v1/generations/estimate' },
    { method: 'GET', path: '/v1/me' },
    { method: 'GET', path: '/does-not-exist' },
    // Non-matching HTTP methods on exception paths must also be blocked
    { method: 'GET', path: '/webhook/verifytaka' },
    { method: 'GET', path: '/webhook/beatapi' },
    { method: 'POST', path: `/inputs/${USER_ID}/${FILE_ID}.png` },
  ];

  for (const c of cases) {
    const resMissing = await worker.fetch(new Request(`https://video.boooqd.com${c.path}`, { method: c.method }), env);
    assert.equal(resMissing.status, 401, `${c.method} ${c.path} without key should be 401`);
    assert.equal(resMissing.headers.get('Access-Control-Allow-Origin'), null, '401 must not emit CORS allow header');
    assert.equal(resMissing.headers.get('Cache-Control'), 'private, no-store');

    const resWrong = await worker.fetch(
      new Request(`https://video.boooqd.com${c.path}`, {
        method: c.method,
        headers: { 'X-Private-Key': 'wrong-key' },
      }),
      env,
    );
    assert.equal(resWrong.status, 401, `${c.method} ${c.path} with wrong key should be 401`);
  }
});

test('private access gate ignores query-string key and allows valid X-Private-Key or Bearer', async () => {
  const env = makeEnv();

  const resQuery = await worker.fetch(
    new Request(`https://video.boooqd.com/v1/health?key=${OWNER_KEY}&private_key=${OWNER_KEY}`),
    env,
  );
  assert.equal(resQuery.status, 401);

  const resDirect = await worker.fetch(
    new Request('https://video.boooqd.com/v1/health', {
      headers: { 'X-Private-Key': OWNER_KEY },
    }),
    env,
  );
  assert.equal(resDirect.status, 200);

  const resBearer = await worker.fetch(
    new Request('https://video.boooqd.com/v1/health', {
      headers: { Authorization: `Bearer ${OWNER_KEY}` },
    }),
    env,
  );
  assert.equal(resBearer.status, 200);
});

test('private access gate fails closed with 503 when REQUIRE_PRIVATE_ACCESS=true and key is unset', async () => {
  const env = makeEnv({ REQUIRE_PRIVATE_ACCESS: 'true', PRIVATE_ACCESS_KEY: '' });
  const res = await worker.fetch(new Request('https://video.boooqd.com/v1/health'), env);
  assert.equal(res.status, 503);
  const body = (await res.json()) as { error?: string };
  assert.equal(body.error, 'private_access_unconfigured');
});

test('private access gate activates when PRIVATE_ACCESS_KEY is set even without REQUIRE_PRIVATE_ACCESS', async () => {
  const env = makeEnv({ REQUIRE_PRIVATE_ACCESS: undefined, PRIVATE_ACCESS_KEY: OWNER_KEY });
  const denied = await worker.fetch(new Request('https://video.boooqd.com/health'), env);
  assert.equal(denied.status, 401);

  const allowed = await worker.fetch(
    new Request('https://video.boooqd.com/health', { headers: { 'X-Private-Key': OWNER_KEY } }),
    env,
  );
  assert.equal(allowed.status, 200);
});

test('X-Private-Key does not conflict with Authorization header on authenticated routes', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: USER_ID, email: 'owner@example.com' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify([{ id: USER_ID, balance: 5000 }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const env = makeEnv();
    const res = await worker.fetch(
      new Request('https://video.boooqd.com/v1/me', {
        headers: {
          'X-Private-Key': OWNER_KEY,
          Authorization: 'Bearer mock-supabase-jwt',
        },
      }),
      env,
    );
    assert.equal(res.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('3 HMAC-verified machine endpoints bypass the private gate and still enforce signature verification', async () => {
  const env = makeEnv();

  const vt = await worker.fetch(
    new Request('https://video.boooqd.com/webhook/verifytaka', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'payment.completed' }),
    }),
    env,
  );
  assert.equal(vt.status, 401);
  const vtBody = (await vt.json()) as { error?: string };
  assert.equal(vtBody.error, 'signature'); // rejected by HMAC verifier, NOT private gate

  const beat = await worker.fetch(
    new Request('https://video.boooqd.com/webhook/beatapi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'task.completed' }),
    }),
    env,
  );
  assert.equal(beat.status, 401);
  const beatBody = (await beat.json()) as { error?: string };
  assert.equal(beatBody.error, 'stale_timestamp'); // rejected by BeatAPI webhook verifier, NOT private gate

  const input = await worker.fetch(
    new Request(`https://video.boooqd.com/inputs/${USER_ID}/${FILE_ID}.png`, { method: 'GET' }),
    env,
  );
  assert.equal(input.status, 403);
  const inputBody = (await input.json()) as { error?: string };
  assert.ok(inputBody.error === 'expired' || inputBody.error === 'forbidden'); // rejected by signed-URL verifier
});
