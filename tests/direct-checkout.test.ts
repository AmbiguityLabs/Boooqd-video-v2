import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.ts';
import { handleApiProxy } from '../proxy/boooqd-api-proxy.ts';
import type { Env, R2BucketLike } from '../worker/types.ts';

const USER_A = '11111111-1111-4111-8111-111111111111';
const ORDER_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeDummyR2(): R2BucketLike {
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
    SUPABASE_URL: 'https://example.supabase.co',
    SERVICE_KEY: 'svc_test_key',
    VT_SECRET_KEY: 'vt_sk_test_secret_never_leak',
    VT_WEBHOOK_SECRET: 'vt_wh_test_secret',
    SITE_URL: 'https://boooqd.com',
    BEATAPI_KEY: 'ba_test',
    VIDEOS: makeDummyR2(),
    BKASH_NUMBER: '01712345678',
    BKASH_ACCOUNT_TYPE: 'personal',
    NAGAD_NUMBER: '01812345678',
    NAGAD_ACCOUNT_TYPE: 'merchant',
    ROCKET_NUMBER: '019123456789',
    ROCKET_ACCOUNT_TYPE: 'personal',
    ...overrides,
  };
}

test('GET /v1/topup/methods returns configured MFS methods without leaking secrets', async () => {
  const res = await worker.fetch(new Request('https://api.boooqd.com/v1/topup/methods'), makeEnv());
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(!text.includes('vt_sk_test_secret_never_leak'), 'must never expose VT_SECRET_KEY');
  const json = JSON.parse(text) as {
    ok: boolean;
    direct_verify_available: boolean;
    methods: { id: string; action: string; supports_phone_verify: boolean; number: string }[];
  };
  assert.equal(json.ok, true);
  assert.equal(json.direct_verify_available, true);
  assert.equal(json.methods.length, 3);
  assert.deepEqual(
    json.methods.map((m) => [m.id, m.action, m.supports_phone_verify]),
    [
      ['BKASH', 'Send Money', true],
      ['NAGAD', 'Payment', true],
      ['ROCKET', 'Send Money', false],
    ],
  );
});

test('POST /v1/topup/order fails closed when MFS numbers are missing', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: USER_A }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
  try {
    const res = await worker.fetch(
      new Request('https://api.boooqd.com/v1/topup/order', {
        method: 'POST',
        headers: { Authorization: 'Bearer jwt_ok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 500 }),
      }),
      makeEnv({ BKASH_NUMBER: undefined, NAGAD_NUMBER: undefined, ROCKET_NUMBER: undefined }),
    );
    assert.equal(res.status, 503);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('POST /v1/topup/verify verifies locked DB amount, blocks Rocket phone mode, and settles idempotently', async () => {
  const origFetch = globalThis.fetch;
  let orderStatus = 'pending';
  let orderTrx: string | null = null;
  let settledArgs: Record<string, unknown> | null = null;
  let lastVerifyBody: Record<string, unknown> | null = null;
  let walletBalance = 250000;

  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: USER_A }), { status: 200 });
    }
    if (url.includes('/rest/v1/orders')) {
      return new Response(
        JSON.stringify([
          {
            id: ORDER_1,
            user_id: USER_A,
            amount_bdt: 500,
            credit: 500000,
            status: orderStatus,
            trx_id: orderTrx,
          },
        ]),
        { status: 200 },
      );
    }
    if (url === 'https://vtapi.byzo.cc/v1/verify') {
      lastVerifyBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          verified: true,
          result: 'SUCCESS',
          txn_id: 'DE23P0YC09',
          amount: 500,
          mfs_type: 'BKASH',
        }),
        { status: 200 },
      );
    }
    if (url.includes('/rest/v1/rpc/settle_order')) {
      settledArgs = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      orderStatus = 'paid';
      orderTrx = String(settledArgs.p_trx);
      walletBalance += 500000;
      return new Response(JSON.stringify(true), { status: 200 });
    }
    if (url.includes('/rest/v1/wallets')) {
      return new Response(JSON.stringify([{ balance: walletBalance }]), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  try {
    // 1. Rocket requires TrxID
    const rocketRes = await worker.fetch(
      new Request('https://api.boooqd.com/v1/topup/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer jwt_ok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: ORDER_1, mfs_type: 'ROCKET', sender: '01712345678' }),
      }),
      makeEnv(),
    );
    assert.equal(rocketRes.status, 400);

    // 2. bKash phone mode matches locked 500 BDT (ignores any spoofed amount) and settles order
    const verifyRes = await worker.fetch(
      new Request('https://api.boooqd.com/v1/topup/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer jwt_ok', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: ORDER_1,
          mfs_type: 'BKASH',
          sender: '01712345678',
          amount: 1, // spoofed — must be ignored
        }),
      }),
      makeEnv(),
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(lastVerifyBody?.amount, 500);
    assert.deepEqual(settledArgs, { p_order: ORDER_1, p_trx: 'DE23P0YC09', p_bdt: 500 });
    const verifyJson = (await verifyRes.json()) as { status: string; balance: number; trx_id: string };
    assert.equal(verifyJson.status, 'paid');
    assert.equal(verifyJson.trx_id, 'DE23P0YC09');
    assert.equal(verifyJson.balance, 750000);

    // 3. Re-calling verify on paid order returns idempotently without re-hitting VerifyTaka
    lastVerifyBody = null;
    const repeatRes = await worker.fetch(
      new Request('https://api.boooqd.com/v1/topup/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer jwt_ok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: ORDER_1, mfs_type: 'BKASH', txn_id: 'DE23P0YC09' }),
      }),
      makeEnv(),
    );
    assert.equal(repeatRes.status, 200);
    assert.equal(lastVerifyBody, null);
    const repeatJson = (await repeatRes.json()) as { already_paid?: boolean };
    assert.equal(repeatJson.already_paid, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Pages API proxy allows /v1/topup/methods (public) and /v1/topup/order|verify (auth)', async () => {
  const seen: string[] = [];
  const env = {
    PRIVATE_ACCESS_KEY: 'priv_key_ok',
    API_WORKER: {
      async fetch(input: Request | string) {
        const url = typeof input === 'string' ? input : input.url;
        seen.push(new URL(url).pathname);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  };

  const r1 = await handleApiProxy(new Request('https://boooqd.com/api/v1/topup/methods'), env);
  assert.equal(r1.status, 200);

  // Unauthenticated POST order blocked at proxy
  const r2 = await handleApiProxy(
    new Request('https://boooqd.com/api/v1/topup/order', { method: 'POST' }),
    env,
  );
  assert.equal(r2.status, 401);

  const r3 = await handleApiProxy(
    new Request('https://boooqd.com/api/v1/topup/order', {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt_ok' },
    }),
    env,
  );
  assert.equal(r3.status, 200);

  const r4 = await handleApiProxy(
    new Request('https://boooqd.com/api/v1/topup/verify', {
      method: 'POST',
      headers: { Authorization: 'Bearer jwt_ok' },
    }),
    env,
  );
  assert.equal(r4.status, 200);
  assert.deepEqual(seen, ['/v1/topup/methods', '/v1/topup/order', '/v1/topup/verify']);
});
