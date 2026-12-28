import type { Env } from '../types.ts';
import { ALLOWED_MFS, MAX_TOPUP_BDT, MAX_WEBHOOK_AGE_SEC, MIN_TOPUP_BDT_DEFAULT, STRICT_UUID_RE, getMinTopupBdt } from './config.ts';
import { db, requireAuth, rpc } from './db.ts';
import { jsonResponse, validHmacHex } from './http.ts';

async function markOrderFailedIfEnabled(env: Env, orderId: string, reason: string): Promise<void> {
  if (env.USE_FAIL_ORDER_RPC !== 'true') return;
  try {
    await rpc(env, 'fail_order', { p_order: orderId, p_reason: reason });
  } catch (err) {
    console.log('Could not mark order as failed', orderId, reason, err instanceof Error ? err.message : String(err));
  }
}

async function saveReviewSafe(env: Env, e: Record<string, unknown> | null, reason: string): Promise<void> {
  try {
    const orderId =
      typeof e?.merchant_order_id === 'string' && STRICT_UUID_RE.test(e.merchant_order_id)
        ? e.merchant_order_id
        : null;
    const trxId = typeof e?.txn_id === 'string' ? e.txn_id.slice(0, 128) : null;
    const amount = Number.isInteger(e?.amount) ? (e?.amount as number) : null;

    await db(env, 'payment_reviews?on_conflict=trx_id,reason', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ order_id: orderId, trx_id: trxId, amount, reason }),
    });
  } catch (err) {
    console.log('Could not save payment review record', reason, err instanceof Error ? err.message : String(err));
  }
}

export async function handleTopup(req: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(req, env, 'billing');
  if (!auth.ok) {
    return jsonResponse(env, { error: auth.code, message: auth.message }, auth.status);
  }
  const uid = auth.principal.userId;

  const minTopup = getMinTopupBdt(env);
  const payload = (await req.json().catch(() => null)) as { amount?: unknown } | null;
  const amount = payload?.amount;
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < minTopup || amount > MAX_TOPUP_BDT) {
    return jsonResponse(env, { error: 'amount', message: `Please enter a whole amount between ${minTopup} and ${MAX_TOPUP_BDT} BDT.` }, 400);
  }

  // Fail closed BEFORE consuming rate-limit or creating orphan pending orders
  if (!env.VT_SECRET_KEY?.trim() || !env.SITE_URL?.trim()) {
    return jsonResponse(env, { error: 'payments_unconfigured', message: 'Top-up payments are temporarily unavailable. Please try again later.' }, 500);
  }
  let validSiteUrl = false;
  try {
    const u = new URL(env.SITE_URL);
    validSiteUrl = u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {
    validSiteUrl = false;
  }
  if (!validSiteUrl) {
    return jsonResponse(env, { error: 'payments_unconfigured', message: 'Top-up payments are temporarily unavailable. Please try again later.' }, 500);
  }

  if (!(await rpc<boolean>(env, 'hit_topup', { p_user: uid }))) {
    return jsonResponse(env, { error: 'rate_limited', message: 'Too many top-up attempts. Please wait a moment and try again.' }, 429);
  }

  const orderId = await rpc<string>(env, 'create_order', { p_user: uid, p_bdt: amount });
  let res: Response;
  try {
    res = await fetch('https://vtapi.byzo.cc/v1/checkout/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': env.VT_SECRET_KEY },
      body: JSON.stringify({
        amount,
        merchant_order_id: orderId,
        success_url: `${env.SITE_URL}/wallet`,
        expires_in_seconds: 3600,
      }),
    });
  } catch (err) {
    console.log('Network error while creating checkout session', orderId, err instanceof Error ? err.message : String(err));
    await markOrderFailedIfEnabled(env, orderId, 'network_error');
    return jsonResponse(env, { error: 'checkout', message: 'Unable to start checkout right now. Please try again shortly.' }, 502);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.log('Checkout session creation failed', orderId, res.status, errText.slice(0, 200));
    await markOrderFailedIfEnabled(env, orderId, `http_${res.status}`);
    return jsonResponse(env, { error: 'checkout', message: 'Unable to start checkout right now. Please try again shortly.' }, 502);
  }

  const session = (await res.json().catch(() => null)) as { checkout_url?: unknown } | null;
  if (typeof session?.checkout_url !== 'string' || !session.checkout_url) {
    await markOrderFailedIfEnabled(env, orderId, 'missing_checkout_url');
    return jsonResponse(env, { error: 'checkout' }, 502);
  }

  try {
    if (new URL(session.checkout_url).protocol !== 'https:') throw new Error('non_https');
  } catch {
    await markOrderFailedIfEnabled(env, orderId, 'invalid_checkout_url');
    return jsonResponse(env, { error: 'checkout' }, 502);
  }

  return jsonResponse(env, { url: session.checkout_url });
}

export async function handleVerifyTakaWebhook(req: Request, env: Env): Promise<Response> {
  const raw = await req.arrayBuffer();
  const sig = req.headers.get('X-VerifyTaka-Signature');
  if (!(await validHmacHex(raw, sig, env.VT_WEBHOOK_SECRET))) {
    return jsonResponse(env, { error: 'signature' }, 401);
  }

  const tsHeader = req.headers.get('X-VerifyTaka-Timestamp');
  if (env.REQUIRE_WEBHOOK_TIMESTAMP === 'true' && !tsHeader) {
    return jsonResponse(env, { error: 'missing_timestamp' }, 401);
  }
  if (tsHeader) {
    const tsSec = Number(tsHeader);
    if (!Number.isFinite(tsSec) || Math.abs(Date.now() / 1000 - tsSec) > MAX_WEBHOOK_AGE_SEC) {
      return jsonResponse(env, { error: 'stale_timestamp' }, 401);
    }
  }

  let e: Record<string, unknown>;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(raw)) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(env, { error: 'invalid_payload' }, 400);
    }
    e = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(env, { error: 'invalid_json' }, 400);
  }

  if (e.event === 'payment.underpaid') {
    await saveReviewSafe(env, e, 'underpaid');
    return jsonResponse(env, { ignored: true });
  }
  if (e.event !== 'payment.verified') return jsonResponse(env, { ignored: true });

  if (
    typeof e.merchant_order_id !== 'string' ||
    !STRICT_UUID_RE.test(e.merchant_order_id) ||
    typeof e.txn_id !== 'string' ||
    !e.txn_id.trim() ||
    typeof e.amount !== 'number' ||
    !Number.isInteger(e.amount) ||
    e.amount < MIN_TOPUP_BDT_DEFAULT ||
    e.amount > MAX_TOPUP_BDT
  ) {
    await saveReviewSafe(env, e, 'invalid_fields');
    return jsonResponse(env, { error: 'invalid_fields' }, 400);
  }

  if (e.crypto_payment === true) {
    await saveReviewSafe(env, e, 'crypto');
    return jsonResponse(env, { ignored: true });
  }

  const mfsType = typeof e.mfs_type === 'string' ? e.mfs_type.trim().toUpperCase() : '';
  const badMethod = e.verification_method !== undefined && e.verification_method !== 'trxid';
  if (badMethod || !ALLOWED_MFS.has(mfsType)) {
    await saveReviewSafe(env, e, 'method');
    return jsonResponse(env, { ignored: true });
  }

  try {
    await rpc(env, 'settle_order', {
      p_order: e.merchant_order_id,
      p_trx: e.txn_id.trim(),
      p_bdt: e.amount,
    });
  } catch (err) {
    console.log('Order settlement failed', e.merchant_order_id, err instanceof Error ? err.message : String(err));
    await saveReviewSafe(env, e, 'settle_failed');
    return jsonResponse(env, { error: 'settle_failed', message: 'Unable to settle payment right now. It has been queued for review.' }, 500);
  }

  return jsonResponse(env, { ok: true });
}

export type MfsId = 'BKASH' | 'NAGAD' | 'ROCKET';
export type MfsAccountType = 'personal' | 'merchant' | 'agent';

export interface MfsMethodConfig {
  id: MfsId;
  label: string;
  number: string;
  account_type: MfsAccountType;
  action: 'Send Money' | 'Payment' | 'Cash Out';
  dial_code: string;
  supports_phone_verify: boolean;
}

const BD_MOBILE_RE = /^01[3-9]\d{8}$/;
const ROCKET_NUMBER_RE = /^01[3-9]\d{8,9}$/;
const TRX_ID_RE = /^[A-Za-z0-9-]{4,40}$/;

function parseAccountType(raw: string | undefined): MfsAccountType {
  const norm = raw?.trim().toLowerCase();
  if (norm === 'merchant') return 'merchant';
  if (norm === 'agent') return 'agent';
  return 'personal';
}

function actionForAccountType(type: MfsAccountType): 'Send Money' | 'Payment' | 'Cash Out' {
  if (type === 'merchant') return 'Payment';
  if (type === 'agent') return 'Cash Out';
  return 'Send Money';
}

export function getMfsMethods(env: Env): MfsMethodConfig[] {
  const out: MfsMethodConfig[] = [];

  const bkash = env.BKASH_NUMBER?.replace(/\s|-/g, '').trim() || '';
  if (BD_MOBILE_RE.test(bkash)) {
    const account_type = parseAccountType(env.BKASH_ACCOUNT_TYPE);
    out.push({
      id: 'BKASH',
      label: 'bKash',
      number: bkash,
      account_type,
      action: actionForAccountType(account_type),
      dial_code: '*247#',
      supports_phone_verify: true,
    });
  }

  const nagad = env.NAGAD_NUMBER?.replace(/\s|-/g, '').trim() || '';
  if (BD_MOBILE_RE.test(nagad)) {
    const account_type = parseAccountType(env.NAGAD_ACCOUNT_TYPE);
    out.push({
      id: 'NAGAD',
      label: 'Nagad',
      number: nagad,
      account_type,
      action: actionForAccountType(account_type),
      dial_code: '*167#',
      supports_phone_verify: true,
    });
  }

  const rocket = env.ROCKET_NUMBER?.replace(/\s|-/g, '').trim() || '';
  if (ROCKET_NUMBER_RE.test(rocket)) {
    const account_type = parseAccountType(env.ROCKET_ACCOUNT_TYPE);
    out.push({
      id: 'ROCKET',
      label: 'Rocket',
      number: rocket,
      account_type,
      action: actionForAccountType(account_type),
      dial_code: '*322#',
      supports_phone_verify: false,
    });
  }

  return out;
}

const CREDITS_PER_BDT_FALLBACK = 1000;

export function handleGetTopupMethods(_req: Request, env: Env): Response {
  const methods = getMfsMethods(env);
  const hasSecret = Boolean(env.VT_SECRET_KEY?.trim());
  let validSiteUrl = false;
  if (env.SITE_URL?.trim()) {
    try {
      const u = new URL(env.SITE_URL);
      validSiteUrl = u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    } catch {
      validSiteUrl = false;
    }
  }

  return jsonResponse(
    env,
    {
      ok: true,
      min_topup_bdt: getMinTopupBdt(env),
      max_topup_bdt: MAX_TOPUP_BDT,
      credits_per_bdt: CREDITS_PER_BDT_FALLBACK,
      direct_verify_available: hasSecret && methods.length > 0,
      hosted_checkout_available: hasSecret && validSiteUrl,
      methods,
    },
    200,
    { 'Cache-Control': 'public, max-age=60' },
  );
}

interface OrderDbRow {
  id: string;
  user_id: string;
  amount_bdt: number | string;
  credit: number | string;
  status: string;
  trx_id: string | null;
  created_at?: string;
}

export async function handleCreateTopupOrder(req: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(req, env, 'billing');
  if (!auth.ok) {
    return jsonResponse(env, { error: auth.code, message: auth.message }, auth.status);
  }
  const uid = auth.principal.userId;

  const minTopup = getMinTopupBdt(env);
  const payload = (await req.json().catch(() => null)) as { amount?: unknown } | null;
  const amount = payload?.amount;
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < minTopup || amount > MAX_TOPUP_BDT) {
    return jsonResponse(
      env,
      { error: 'amount', message: `Please enter a whole amount between ${minTopup} and ${MAX_TOPUP_BDT} BDT.` },
      400,
    );
  }

  const methods = getMfsMethods(env);
  if (!env.VT_SECRET_KEY?.trim() || methods.length === 0) {
    return jsonResponse(
      env,
      {
        error: 'payments_unconfigured',
        message: 'Direct MFS checkout is not configured on the server yet.',
      },
      503,
    );
  }

  if (!(await rpc<boolean>(env, 'hit_topup', { p_user: uid }))) {
    return jsonResponse(
      env,
      { error: 'rate_limited', message: 'Too many top-up attempts. Please wait a moment and try again.' },
      429,
    );
  }

  const orderId = await rpc<string>(env, 'create_order', { p_user: uid, p_bdt: amount });
  let lockedCredits = amount * CREDITS_PER_BDT_FALLBACK;
  let createdAt = new Date().toISOString();

  try {
    const rows = await db<OrderDbRow[]>(
      env,
      `orders?id=eq.${encodeURIComponent(orderId)}&user_id=eq.${encodeURIComponent(uid)}&select=id,amount_bdt,credit,status,created_at&limit=1`,
    );
    if (rows?.[0]) {
      const c = Number(rows[0].credit);
      if (Number.isFinite(c) && c > 0) lockedCredits = c;
      if (rows[0].created_at) createdAt = rows[0].created_at;
    }
  } catch {
    // Non-fatal: fallback to server constant rate
  }

  return jsonResponse(
    env,
    {
      ok: true,
      order_id: orderId,
      amount_bdt: amount,
      credit: lockedCredits,
      status: 'pending',
      expires_in_seconds: 3600,
      created_at: createdAt,
      methods,
    },
    201,
    { 'Cache-Control': 'private, no-store' },
  );
}

const VERIFY_ERROR_MESSAGES: Record<string, { status: number; message: string }> = {
  NOT_FOUND: {
    status: 404,
    message: 'No matching payment found yet. Double-check your TrxID or wait a moment for the SMS to sync.',
  },
  AMOUNT_MISMATCH: {
    status: 400,
    message: 'The received amount does not match your order total. Please verify the exact BDT amount.',
  },
  SENDER_MISMATCH: {
    status: 400,
    message: 'The sender number does not match this transaction.',
  },
  MFS_TYPE_MISMATCH: {
    status: 400,
    message: 'That transaction belongs to a different mobile wallet. Switch to the matching method.',
  },
  EXPIRED: {
    status: 400,
    message: 'This transaction is older than the verification window and cannot be claimed automatically.',
  },
  ALREADY_USED: {
    status: 409,
    message: 'This transaction ID has already been used for another order.',
  },
};

export async function handleVerifyTopupPayment(req: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(req, env, 'billing');
  if (!auth.ok) {
    return jsonResponse(env, { error: auth.code, message: auth.message }, auth.status);
  }
  const uid = auth.principal.userId;

  const payload = (await req.json().catch(() => null)) as {
    order_id?: unknown;
    mfs_type?: unknown;
    txn_id?: unknown;
    sender?: unknown;
  } | null;

  const orderId = typeof payload?.order_id === 'string' ? payload.order_id.trim() : '';
  if (!STRICT_UUID_RE.test(orderId)) {
    return jsonResponse(env, { error: 'invalid_order', message: 'A valid order ID is required.' }, 400);
  }

  const mfsType = typeof payload?.mfs_type === 'string' ? payload.mfs_type.trim().toUpperCase() : '';
  if (!ALLOWED_MFS.has(mfsType)) {
    return jsonResponse(env, { error: 'invalid_mfs', message: 'Choose bKash, Nagad, or Rocket.' }, 400);
  }

  const rawTxn = typeof payload?.txn_id === 'string' ? payload.txn_id.trim().toUpperCase() : '';
  const rawSender = typeof payload?.sender === 'string' ? payload.sender.replace(/\s|-/g, '').trim() : '';

  if (!rawTxn && !rawSender) {
    return jsonResponse(
      env,
      { error: 'missing_proof', message: 'Enter your Transaction ID (TrxID) or sender mobile number.' },
      400,
    );
  }
  if (rawTxn && !TRX_ID_RE.test(rawTxn)) {
    return jsonResponse(
      env,
      { error: 'invalid_trx', message: 'Enter a valid Transaction ID (letters and numbers only).' },
      400,
    );
  }
  if (!rawTxn && mfsType === 'ROCKET') {
    return jsonResponse(
      env,
      { error: 'rocket_requires_trx', message: 'Rocket requires the Transaction ID (TrxID) for verification.' },
      400,
    );
  }
  if (rawSender && !BD_MOBILE_RE.test(rawSender)) {
    return jsonResponse(
      env,
      { error: 'invalid_sender', message: 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).' },
      400,
    );
  }

  if (!env.VT_SECRET_KEY?.trim()) {
    return jsonResponse(
      env,
      { error: 'payments_unconfigured', message: 'Payment verification is temporarily unavailable.' },
      503,
    );
  }

  const orderRows = await db<OrderDbRow[]>(
    env,
    `orders?id=eq.${encodeURIComponent(orderId)}&user_id=eq.${encodeURIComponent(uid)}&select=id,user_id,amount_bdt,credit,status,trx_id,created_at&limit=1`,
  );
  const order = orderRows?.[0];
  if (!order) {
    return jsonResponse(env, { error: 'order_not_found', message: 'Order was not found for this account.' }, 404);
  }

  const lockedAmount = Number(order.amount_bdt);
  const lockedCredits = Number(order.credit);
  if (!Number.isFinite(lockedAmount) || lockedAmount < MIN_TOPUP_BDT_DEFAULT || lockedAmount > MAX_TOPUP_BDT) {
    return jsonResponse(env, { error: 'invalid_order', message: 'Order amount is invalid.' }, 400);
  }

  if (order.status === 'paid') {
    const wallets = await db<{ balance: number | string }[]>(env, `wallets?user_id=eq.${encodeURIComponent(uid)}&select=balance&limit=1`).catch(() => []);
    return jsonResponse(
      env,
      {
        ok: true,
        status: 'paid',
        already_paid: true,
        order_id: order.id,
        amount_bdt: lockedAmount,
        credits_added: lockedCredits,
        trx_id: order.trx_id,
        mfs_type: mfsType,
        balance: wallets?.[0] ? Number(wallets[0].balance) : null,
      },
      200,
      { 'Cache-Control': 'private, no-store' },
    );
  }

  if (order.status !== 'pending') {
    return jsonResponse(
      env,
      { error: 'order_not_pending', message: 'This order is no longer open. Start a new top-up order.' },
      409,
    );
  }

  const verifyBody: Record<string, unknown> = {
    amount: lockedAmount,
    mfs_type: mfsType,
  };
  if (rawTxn) verifyBody.txn_id = rawTxn;
  if (rawSender) verifyBody.sender = rawSender;

  let vtRes: Response;
  try {
    vtRes = await fetch('https://vtapi.byzo.cc/v1/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': env.VT_SECRET_KEY,
      },
      body: JSON.stringify(verifyBody),
    });
  } catch (err) {
    console.log('VerifyTaka verify network error', order.id, err instanceof Error ? err.message : String(err));
    return jsonResponse(
      env,
      { error: 'verify_unavailable', message: 'Unable to reach verification service. Please try again in a moment.' },
      502,
    );
  }

  const vtData = (await vtRes.json().catch(() => null)) as {
    verified?: unknown;
    result?: unknown;
    txn_id?: unknown;
    txn_ids?: unknown;
    amount?: unknown;
    mfs_type?: unknown;
    message?: unknown;
  } | null;

  if (!vtRes.ok || vtData?.verified !== true) {
    const code = typeof vtData?.result === 'string' ? vtData.result.toUpperCase() : 'NOT_FOUND';
    const mapped = VERIFY_ERROR_MESSAGES[code];
    return jsonResponse(
      env,
      {
        error: code.toLowerCase(),
        message: mapped?.message || (typeof vtData?.message === 'string' && vtData.message.trim() ? vtData.message.trim().slice(0, 180) : 'Payment could not be verified. Check your details and try again.'),
      },
      mapped?.status ?? 400,
    );
  }

  const returnedAmount = Number(vtData.amount);
  if (!Number.isFinite(returnedAmount) || returnedAmount !== lockedAmount) {
    await saveReviewSafe(
      env,
      { merchant_order_id: order.id, txn_id: typeof vtData.txn_id === 'string' ? vtData.txn_id : rawTxn, amount: returnedAmount },
      'amount_mismatch',
    );
    return jsonResponse(
      env,
      { error: 'amount_mismatch', message: 'Verified amount did not match your order total. Contact support.' },
      409,
    );
  }

  const canonicalTrx =
    typeof vtData.txn_id === 'string' && vtData.txn_id.trim()
      ? vtData.txn_id.trim().toUpperCase()
      : Array.isArray(vtData.txn_ids) && typeof vtData.txn_ids[0] === 'string'
        ? String(vtData.txn_ids[0]).trim().toUpperCase()
        : rawTxn;

  if (!canonicalTrx) {
    await saveReviewSafe(env, { merchant_order_id: order.id, amount: lockedAmount }, 'missing_trx_on_verify');
    return jsonResponse(
      env,
      { error: 'settle_failed', message: 'Payment matched but transaction reference was missing. Queued for review.' },
      500,
    );
  }

  try {
    await rpc(env, 'settle_order', {
      p_order: order.id,
      p_trx: canonicalTrx,
      p_bdt: lockedAmount,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log('Direct verify settle_order failed', order.id, msg);
    if (msg.includes('trx_already_used')) {
      return jsonResponse(
        env,
        { error: 'already_used', message: 'This transaction ID has already been credited to another order.' },
        409,
      );
    }
    await saveReviewSafe(env, { merchant_order_id: order.id, txn_id: canonicalTrx, amount: lockedAmount }, 'settle_failed');
    return jsonResponse(
      env,
      { error: 'settle_failed', message: 'Payment verified, but crediting failed. It has been queued for review.' },
      500,
    );
  }

  const wallets = await db<{ balance: number | string }[]>(
    env,
    `wallets?user_id=eq.${encodeURIComponent(uid)}&select=balance&limit=1`,
  ).catch(() => []);

  return jsonResponse(
    env,
    {
      ok: true,
      status: 'paid',
      order_id: order.id,
      amount_bdt: lockedAmount,
      credits_added: lockedCredits,
      trx_id: canonicalTrx,
      mfs_type: mfsType,
      balance: wallets?.[0] ? Number(wallets[0].balance) : null,
    },
    200,
    { 'Cache-Control': 'private, no-store' },
  );
}

