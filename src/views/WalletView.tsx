import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import {
  ApiError,
  createTopupCheckout,
  createTopupOrder,
  fetchLedger,
  fetchOrders,
  fetchTopupMethods,
  formatCreditNumber,
  formatCreditsToBdt,
  sanitizeUserMessage,
  verifyTopupPayment,
} from '../lib/api';
import { SCREEN_ART } from '../lib/studioAssets';
import { useAuth } from '../lib/auth';
import type {
  LedgerEntry,
  MfsId,
  MfsMethodConfig,
  OrderEntry,
  TopupMethodsResponse,
  TopupOrderResponse,
  TopupVerifyResponse,
  WalletData,
} from '../types/studio';

const CANDIDATE_PACKS = [100, 500, 1000, 2000];
const PENDING_ORDER_PREFIX = 'boooqd.pending_order.v1.';
const HOSTED_RETURN_KEY = 'boooqd.hosted_checkout_pending.v1';

type PaymentStep = 'amount' | 'order' | 'send' | 'verify' | 'receipt';

const STEP_LIST: { id: Exclude<PaymentStep, 'receipt'>; label: string }[] = [
  { id: 'amount', label: 'Amount' },
  { id: 'order', label: 'Order' },
  { id: 'send', label: 'Send' },
  { id: 'verify', label: 'Verify' },
];

interface StoredPendingOrder {
  order: TopupOrderResponse;
  expiresAtMs: number;
  selectedMfs: MfsId;
  step: 'order' | 'send' | 'verify';
}

function pendingOrderKey(userKey: string): string {
  return `${PENDING_ORDER_PREFIX}${userKey.trim().toLowerCase()}`;
}

function loadPendingOrder(userKey: string): StoredPendingOrder | null {
  if (!userKey.trim()) return null;
  try {
    const raw = window.sessionStorage.getItem(pendingOrderKey(userKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPendingOrder>;
    if (!parsed || !parsed.order || typeof parsed.order.order_id !== 'string') return null;
    if (typeof parsed.expiresAtMs !== 'number' || !Number.isFinite(parsed.expiresAtMs)) return null;
    const step = parsed.step === 'send' || parsed.step === 'verify' ? parsed.step : 'order';
    return {
      order: parsed.order,
      expiresAtMs: parsed.expiresAtMs,
      selectedMfs: parsed.selectedMfs || (parsed.order.methods?.[0]?.id as MfsId) || 'BKASH',
      step,
    };
  } catch {
    return null;
  }
}

function savePendingOrder(userKey: string, data: StoredPendingOrder | null): void {
  if (!userKey.trim()) return;
  try {
    const key = pendingOrderKey(userKey);
    if (!data) {
      window.sessionStorage.removeItem(key);
      return;
    }
    // Strictly never store TrxID or sender phone
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        order: data.order,
        expiresAtMs: data.expiresAtMs,
        selectedMfs: data.selectedMfs,
        step: data.step,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

function formatCountdown(secondsLeft: number): string {
  const s = Math.max(0, Math.floor(secondsLeft));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function orderStatusMeta(status: string): { icon: React.ReactNode; label: string; className: string } {
  const s = status.toLowerCase();
  if (s === 'paid') {
    return {
      icon: <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />,
      label: 'Paid',
      className: 'text-[var(--ok)]',
    };
  }
  if (s === 'failed') {
    return {
      icon: <XCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />,
      label: 'Failed',
      className: 'text-[var(--danger)]',
    };
  }
  return {
    icon: <Clock className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />,
    label: status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Pending',
    className: 'text-[var(--warn)]',
  };
}

export function WalletView({
  wallet,
  walletLoading = false,
  walletError = null,
  creditsPerBdt,
  initialAmount,
  amountKey,
  onRefreshWallet,
  onRequireAuth,
}: {
  wallet: WalletData | null;
  walletLoading?: boolean;
  walletError?: string | null;
  creditsPerBdt: number | null;
  initialAmount?: number;
  amountKey?: number;
  onRefreshWallet: () => void;
  onRequireAuth: (note?: string) => void;
}) {
  const { user, token } = useAuth();
  const userKey = user?.id || user?.email || '';

  // Top-up methods from API (no hardcoded fallback labels)
  const [methodsInfo, setMethodsInfo] = useState<TopupMethodsResponse | null>(null);
  const [methodsLoading, setMethodsLoading] = useState(true);
  const [methodsError, setMethodsError] = useState<string | null>(null);
  const [methodsRetryTick, setMethodsRetryTick] = useState(0);

  // Payment flow state
  const [step, setStep] = useState<PaymentStep>('amount');
  const [amount, setAmount] = useState<number>(
    typeof initialAmount === 'number' && Number.isFinite(initialAmount) && initialAmount > 0
      ? initialAmount
      : 500,
  );
  const [selectedMfs, setSelectedMfs] = useState<MfsId | null>(null);
  const [order, setOrder] = useState<TopupOrderResponse | null>(null);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [verifyMode, setVerifyMode] = useState<'trxid' | 'phone'>('trxid');
  const [trxInput, setTrxInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [receipt, setReceipt] = useState<TopupVerifyResponse | null>(null);

  const [busy, setBusy] = useState(false);
  const [hostedBusy, setHostedBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hostedReturnNotice, setHostedReturnNotice] = useState(false);

  // History state (strictly independent loading, empty, and error for Orders & Ledger)
  const [historyTab, setHistoryTab] = useState<'orders' | 'ledger'>('orders');
  const [orders, setOrders] = useState<OrderEntry[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  // Fetch payment methods strictly from API
  useEffect(() => {
    const ctrl = new AbortController();
    setMethodsLoading(true);
    setMethodsError(null);
    fetchTopupMethods(ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setMethodsInfo(res);
        setMethodsError(null);
        setSelectedMfs((prev) =>
          prev && res.methods.some((m) => m.id === prev)
            ? prev
            : res.methods[0]?.id ?? null,
        );
        // Clamp default amount strictly within min/max
        setAmount((prev) => Math.min(res.max_topup_bdt, Math.max(res.min_topup_bdt, prev)));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setMethodsInfo(null);
          setMethodsError('Could not load payment methods. Please try again.');
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setMethodsLoading(false);
      });
    return () => ctrl.abort();
  }, [methodsRetryTick]);

  // Apply prefilled amount from PricingView when requested
  useEffect(() => {
    if (!amountKey || typeof initialAmount !== 'number' || !Number.isFinite(initialAmount) || initialAmount <= 0) {
      return;
    }
    const clamped = methodsInfo
      ? Math.min(methodsInfo.max_topup_bdt, Math.max(methodsInfo.min_topup_bdt, Math.round(initialAmount)))
      : Math.round(initialAmount);
    setAmount(clamped);
    setError(null);
  }, [amountKey, initialAmount, methodsInfo]);

  // Restore pending order from per-user sessionStorage on load/account change
  useEffect(() => {
    if (!userKey) {
      setOrder(null);
      setExpiresAtMs(null);
      setSecondsLeft(null);
      setStep('amount');
      return;
    }
    const stored = loadPendingOrder(userKey);
    if (stored) {
      setOrder(stored.order);
      setExpiresAtMs(stored.expiresAtMs);
      setSelectedMfs(stored.selectedMfs);
      setStep(stored.step);
    }
  }, [userKey]);

  // Detect return from hosted checkout: refresh balance & show neutral notice (never fake "success")
  useEffect(() => {
    if (!token) return;
    try {
      const flag = window.sessionStorage.getItem(HOSTED_RETURN_KEY);
      if (flag === '1') {
        window.sessionStorage.removeItem(HOSTED_RETURN_KEY);
        setHostedReturnNotice(true);
        onRefreshWallet();
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Countdown from real expiresAtMs
  useEffect(() => {
    if (!order || expiresAtMs === null) {
      setSecondsLeft(null);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [order, expiresAtMs]);

  // Independent Orders & Ledger loaders
  const loadOrders = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) {
        setOrders([]);
        setOrdersError(null);
        setOrdersLoading(false);
        return;
      }
      setOrdersLoading(true);
      setOrdersError(null);
      try {
        const res = await fetchOrders(token, 20, 0, signal);
        if (!signal?.aborted) setOrders(res.data);
      } catch (err) {
        if (!signal?.aborted) {
          setOrdersError(err instanceof ApiError ? err.message : 'Could not load orders.');
        }
      } finally {
        if (!signal?.aborted) setOrdersLoading(false);
      }
    },
    [token],
  );

  const loadLedger = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) {
        setLedger([]);
        setLedgerError(null);
        setLedgerLoading(false);
        return;
      }
      setLedgerLoading(true);
      setLedgerError(null);
      try {
        const res = await fetchLedger(token, 20, 0, signal);
        if (!signal?.aborted) setLedger(res.data);
      } catch (err) {
        if (!signal?.aborted) {
          setLedgerError(err instanceof ApiError ? err.message : 'Could not load ledger.');
        }
      } finally {
        if (!signal?.aborted) setLedgerLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadOrders(ctrl.signal);
    void loadLedger(ctrl.signal);
    return () => ctrl.abort();
  }, [loadOrders, loadLedger]);

  // Persist current pending order step (never TrxID or phone)
  useEffect(() => {
    if (!userKey) return;
    if (order && expiresAtMs !== null && (step === 'order' || step === 'send' || step === 'verify')) {
      savePendingOrder(userKey, {
        order,
        expiresAtMs,
        selectedMfs: selectedMfs || (order.methods?.[0]?.id as MfsId) || 'BKASH',
        step,
      });
    }
  }, [userKey, order, expiresAtMs, selectedMfs, step]);

  const minTopup = methodsInfo?.min_topup_bdt ?? null;
  const maxTopup = methodsInfo?.max_topup_bdt ?? null;
  const packs = useMemo(() => {
    if (minTopup === null || maxTopup === null) return [];
    return CANDIDATE_PACKS.filter((bdt) => bdt >= minTopup && bdt <= maxTopup);
  }, [minTopup, maxTopup]);

  const amountError = useMemo(() => {
    if (minTopup === null || maxTopup === null) return null;
    if (!Number.isFinite(amount) || amount < minTopup) return `Minimum top-up is ৳${minTopup}.`;
    if (amount > maxTopup) return `Maximum top-up is ৳${maxTopup.toLocaleString('en-US')}.`;
    return null;
  }, [amount, minTopup, maxTopup]);

  const methods: MfsMethodConfig[] = order?.methods?.length
    ? order.methods
    : methodsInfo?.methods?.length
      ? methodsInfo.methods
      : [];

  const activeMethod = methods.find((m) => m.id === selectedMfs) || methods[0] || null;
  const canPhoneVerify = Boolean(activeMethod?.supports_phone_verify);
  const directVerifyAvailable = methodsInfo?.direct_verify_available === true;
  const hostedCheckoutAvailable = methodsInfo?.hosted_checkout_available === true;
  const isExpired = Boolean(order && secondsLeft === 0);

  const balanceText = wallet
    ? formatCreditsToBdt(wallet.balance, wallet.credits_per_bdt ?? creditsPerBdt, 'balance') ||
      `৳${wallet.balance_bdt}`
    : null;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const resetToAmount = () => {
    setOrder(null);
    setExpiresAtMs(null);
    setSecondsLeft(null);
    setTrxInput('');
    setPhoneInput('');
    setError(null);
    setReceipt(null);
    setStep('amount');
    if (userKey) savePendingOrder(userKey, null);
  };

  const handleCreateOrder = async () => {
    if (busy || !directVerifyAvailable) return;
    setError(null);
    setReceipt(null);
    if (!token) {
      onRequireAuth('Sign in to top up your wallet.');
      return;
    }
    if (amountError) {
      setError(amountError);
      return;
    }
    setBusy(true);
    try {
      const created = await createTopupOrder(amount, token);
      const expiry = Date.now() + Math.max(0, created.expires_in_seconds || 0) * 1000;
      const nextMethod =
        created.methods.find((m) => m.id === selectedMfs)?.id || created.methods[0]?.id || null;
      setOrder(created);
      setExpiresAtMs(expiry);
      setSelectedMfs(nextMethod);
      setStep('order');
      void loadOrders();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create order. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !order || !token || !activeMethod || isExpired) return;
    setError(null);
    setBusy(true);
    try {
      const usePhone = verifyMode === 'phone' && canPhoneVerify;
      const res = await verifyTopupPayment(
        {
          order_id: order.order_id,
          mfs_type: activeMethod.id,
          ...(usePhone ? { sender: phoneInput.trim() } : { txn_id: trxInput.trim().toUpperCase() }),
        },
        token,
      );
      setReceipt(res);
      setOrder(null);
      setExpiresAtMs(null);
      setSecondsLeft(null);
      setTrxInput('');
      setPhoneInput('');
      setStep('receipt');
      if (userKey) savePendingOrder(userKey, null);
      onRefreshWallet();
      void loadOrders();
      void loadLedger();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Verification failed. Double-check your details and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleHosted = async () => {
    if (hostedBusy || !hostedCheckoutAvailable) return;
    if (!token) {
      onRequireAuth('Sign in to continue to checkout.');
      return;
    }
    if (amountError) {
      setError(amountError);
      return;
    }
    setError(null);
    setHostedBusy(true);
    try {
      const url = await createTopupCheckout(amount, token);
      try {
        window.sessionStorage.setItem(HOSTED_RETURN_KEY, '1');
      } catch {
        // ignore storage errors
      }
      window.location.assign(url);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Hosted checkout is unavailable right now.',
      );
    } finally {
      setHostedBusy(false);
    }
  };

  const currentStepIndex =
    step === 'receipt'
      ? STEP_LIST.length
      : STEP_LIST.findIndex((s) => s.id === step);
  const displayStepNum = Math.min(STEP_LIST.length, Math.max(1, currentStepIndex + 1));
  const currentStepLabel =
    step === 'receipt'
      ? 'Done'
      : STEP_LIST[Math.max(0, currentStepIndex)]?.label || 'Amount';

  const effectiveRate = wallet?.credits_per_bdt ?? creditsPerBdt;

  return (
    <section className="mx-auto flex w-full max-w-[820px] flex-col gap-5 px-4 pb-28 pt-6 md:pb-14 md:pt-8">
      <header className="flex flex-col gap-1 border-b border-dotted border-white/14 pb-4">
        <h1 className="text-[22px] font-extrabold uppercase tracking-[-0.02em] text-[var(--ink)]">
          Wallet
        </h1>
        <p className="text-[13px] text-[var(--muted)]">
          Prepaid balance, top-ups, and transaction history.
        </p>
      </header>

      {/* Top 2-column summary strip (Higgsfield 20: Balance card + real Activity summary) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.25fr_1fr]">
        {/* Left: Sharp 0px balance artwork card */}
        <div className="relative overflow-hidden rounded-none border-0 bg-[#111113] shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
          <img
            src={SCREEN_ART.walletVault.src}
            alt={SCREEN_ART.walletVault.alt}
            style={{ objectPosition: SCREEN_ART.walletVault.position }}
            referrerPolicy="no-referrer"
            className="video-frame-reveal pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(0,0,0,0.82)_0%,rgba(0,0,0,0.42)_55%,rgba(0,0,0,0.68)_100%)]"
          />
          <div className="relative z-10 flex min-h-[168px] flex-col justify-between p-6">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
              Available balance
            </span>

            <div className="space-y-1.5">
              {!token ? (
                <p className="max-w-xs text-[13.5px] text-[var(--ink-secondary)]">
                  Sign in to view your wallet balance and add credits.
                </p>
              ) : walletLoading && !wallet ? (
                <Skeleton className="h-11 w-40" />
              ) : walletError ? (
                <ErrorState message={walletError} onRetry={onRefreshWallet} retryLabel="Retry" />
              ) : balanceText !== null ? (
                <span className="font-mono text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                  {balanceText}
                </span>
              ) : (
                <Skeleton className="h-11 w-40" />
              )}
              <p className="text-[12px] text-[var(--ink-secondary)]">
                {SCREEN_ART.walletVault.significance}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Frosted liquid glass Activity summary (strictly real API values) */}
        <div className="liquid-glass-surface flex flex-col justify-between rounded-[12px] border border-dotted p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-dotted border-white/14 pb-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
              Summary
            </h2>
          </div>

          {!token ? (
            <p className="py-6 text-[13px] text-[var(--muted)]">
              Sign in to see your orders and ledger activity.
            </p>
          ) : (
            <dl className="divide-y divide-dotted divide-white/10 pt-1">
              <div className="flex items-center justify-between py-2.5 text-[13.5px]">
                <dt className="text-[var(--muted)]">Orders</dt>
                <dd className="font-mono font-semibold tabular-nums text-[var(--ink)]">
                  {ordersLoading && orders.length === 0 ? '—' : orders.length}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5 text-[13.5px]">
                <dt className="text-[var(--muted)]">Ledger entries</dt>
                <dd className="font-mono font-semibold tabular-nums text-[var(--ink)]">
                  {ledgerLoading && ledger.length === 0 ? '—' : ledger.length}
                </dd>
              </div>
              {effectiveRate !== null && effectiveRate > 0 && (
                <div className="flex items-center justify-between py-2.5 text-[13.5px]">
                  <dt className="text-[var(--muted)]">Conversion</dt>
                  <dd className="font-mono font-semibold tabular-nums text-[var(--ink)]">
                    {effectiveRate} cr / ৳1
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </div>

      {hostedReturnNotice && (
        <div className="liquid-glass-surface-subtle flex items-start gap-2.5 rounded-[10px] border border-dotted px-4 py-3 text-[13px] text-[var(--ink-secondary)]">
          <Clock className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--muted)]" strokeWidth={1.5} aria-hidden="true" />
          <span>
            Returned from checkout. Balance has been refreshed — check Orders below for payment status.
          </span>
        </div>
      )}

      {/* 2 & 3. Amount & Payment Flow */}
      <div className="liquid-glass-surface space-y-5 rounded-[12px] border border-dotted p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-dotted border-white/14 pb-3">
          <h2 className="text-[15px] font-bold tracking-[-0.01em] text-[var(--ink)]">
            Add credits
          </h2>
          {minTopup !== null && maxTopup !== null && (
            <span className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
              ৳{minTopup}–৳{maxTopup.toLocaleString('en-US')}
            </span>
          )}
        </div>
        {/* 4-step indicator excluding Receipt (A3) */}
        {token && step !== 'receipt' && (
          <div className="space-y-2.5">
            {/* Mobile: Step X of 4 + 4-segment bar */}
            <div className="space-y-2 sm:hidden">
              <p className="font-mono text-[12px] font-medium tabular-nums text-[var(--ink-secondary)]">
                Step {displayStepNum} of 4: <span className="font-sans text-[var(--ink)]">{currentStepLabel}</span>
              </p>
              <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                {STEP_LIST.map((item, idx) => (
                  <span
                    key={item.id}
                    className={`h-1 rounded-full ${
                      idx <= currentStepIndex ? 'bg-[var(--accent)]' : 'bg-[var(--line-strong)]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Desktop (>=640px): full 4 labels */}
            <ol className="hidden items-center justify-between gap-2 sm:flex" aria-label="Payment steps">
              {STEP_LIST.map((item, idx) => {
                const active = idx === currentStepIndex;
                const done = idx < currentStepIndex;
                return (
                  <li
                    key={item.id}
                    aria-current={active ? 'step' : undefined}
                    className={`flex flex-1 items-center gap-2 text-[12px] ${
                      active
                        ? 'font-semibold text-[var(--ink)]'
                        : done
                          ? 'text-[var(--ink-secondary)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border-0 font-mono text-[11px] font-semibold tabular-nums ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : done
                            ? 'bg-white/[0.1] text-[var(--ink)]'
                            : 'bg-white/[0.04] text-[var(--text-muted)]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="truncate">{item.label}</span>
                    {idx < STEP_LIST.length - 1 && (
                      <span className="flex-1 border-t border-dotted border-white/16" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {methodsLoading && (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        )}

        {!methodsLoading && methodsError && (
          <ErrorState
            message={methodsError}
            onRetry={() => setMethodsRetryTick((n) => n + 1)}
            retryLabel="Retry"
          />
        )}

        {/* Step 1: Amount */}
        {!methodsLoading && !methodsError && step === 'amount' && (
          <div className="space-y-5">
            {packs.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {packs.map((bdt) => {
                  const active = amount === bdt;
                  return (
                    <button
                      key={bdt}
                      type="button"
                      onClick={() => {
                        setAmount(bdt);
                        setError(null);
                      }}
                      className={`flex h-12 items-center justify-center rounded-[10px] font-mono text-[15px] font-semibold tabular-nums transition-all cursor-pointer ${
                        active
                          ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-0 bg-white/[0.06] text-[var(--ink-secondary)] hover:bg-white/[0.1] hover:text-[var(--ink)]'
                      }`}
                    >
                      ৳{bdt.toLocaleString('en-US')}
                    </button>
                  );
                })}
              </div>
            )}

            {!token ? (
              <button
                type="button"
                onClick={() => onRequireAuth('Sign in to add money to your wallet.')}
                className="studio-btn-primary flex h-[52px] w-full items-center justify-center px-5 text-[14px] cursor-pointer"
              >
                Sign in to add money
              </button>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="wallet-amount" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                    Custom amount {minTopup !== null && maxTopup !== null ? `(৳${minTopup}–৳${maxTopup.toLocaleString('en-US')})` : ''}
                  </label>
                  <input
                    id="wallet-amount"
                    type="number"
                    min={minTopup ?? undefined}
                    max={maxTopup ?? undefined}
                    value={amount || ''}
                    onChange={(e) => {
                      setAmount(Number(e.target.value) || 0);
                      setError(null);
                    }}
                    className="studio-input h-12 w-full px-4 font-mono text-[16px] tabular-nums"
                  />
                  {amountError && (
                    <p className="text-[12px] text-[var(--danger)]">{amountError}</p>
                  )}
                </div>

                {directVerifyAvailable && (
                  <button
                    type="button"
                    disabled={busy || Boolean(amountError)}
                    onClick={() => void handleCreateOrder()}
                    className="studio-btn-primary flex h-[52px] w-full items-center justify-center gap-2 px-5 font-mono text-[14px] tabular-nums cursor-pointer"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                    <span>Add ৳{amount.toLocaleString('en-US')}</span>
                  </button>
                )}

                {hostedCheckoutAvailable && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={hostedBusy || Boolean(amountError)}
                      onClick={() => void handleHosted()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 text-[14px] text-[var(--muted)] underline-offset-4 transition-colors hover:text-[var(--ink)] hover:underline cursor-pointer disabled:text-[var(--text-muted)] disabled:cursor-not-allowed"
                    >
                      {hostedBusy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                      <span>Pay on a checkout page</span>
                      <ExternalLink className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {!directVerifyAvailable && !hostedCheckoutAvailable && (
                  <p className="rounded-[var(--radius-control)] border border-dotted border-white/14 bg-white/[0.04] px-4 py-3 text-[14px] text-[var(--muted)]">
                    Top-up payments are currently unavailable.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Step 2: Order summary & method selection (strictly from API) */}
        {step === 'order' && order && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-dotted border-white/14 pb-4">
              <div>
                <p className="text-[12px] text-[var(--muted)]">Order amount</p>
                <p className="font-mono text-[28px] font-semibold tabular-nums text-[var(--ink)]">
                  ৳{order.amount_bdt.toLocaleString('en-US')}
                </p>
              </div>
              {secondsLeft !== null && (
                <div className="text-right">
                  <p className="text-[12px] text-[var(--muted)]">Expires in</p>
                  <p
                    className={`font-mono text-[16px] font-semibold tabular-nums ${
                      isExpired ? 'text-[var(--danger)]' : secondsLeft <= 60 ? 'text-[var(--warn)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {formatCountdown(secondsLeft)}
                  </p>
                </div>
              )}
            </div>

            {isExpired ? (
              <div className="space-y-3">
                <p className="rounded-[var(--radius-control)] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-4 py-3 text-[13px] text-[var(--danger)]">
                  This order has expired. Start a new order to continue.
                </p>
                <button
                  type="button"
                  onClick={resetToAmount}
                  className="studio-btn-primary h-12 w-full px-5 text-[15px] cursor-pointer"
                >
                  Start new order
                </button>
              </div>
            ) : (
              <>
                {methods.length > 0 && (
                  <div className="space-y-2">
                    <span className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                      Payment method
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {methods.map((m) => {
                        const active = m.id === activeMethod?.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedMfs(m.id);
                              if (!m.supports_phone_verify) setVerifyMode('trxid');
                            }}
                            className={`h-11 rounded-[var(--radius-control)] px-4 text-[14px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border border-dotted border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--ink)]'
                                : 'border-0 bg-white/[0.06] text-[var(--ink-secondary)] hover:bg-white/[0.1] hover:text-[var(--ink)]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={resetToAmount}
                    className="studio-btn-secondary h-12 px-5 text-[14px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!activeMethod}
                    onClick={() => setStep('send')}
                    className="studio-btn-primary h-12 flex-1 px-5 text-[15px] cursor-pointer"
                  >
                    Next: send money
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Step 3: Send money (large number, amount, and copy button) */}
        {step === 'send' && order && activeMethod && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-dotted border-white/14 pb-4">
              <div>
                <p className="text-[12px] text-[var(--muted)]">
                  {activeMethod.action} · {activeMethod.account_type} ({activeMethod.label})
                </p>
                <p className="font-mono text-[28px] font-semibold tabular-nums text-[var(--ink)]">
                  ৳{order.amount_bdt.toLocaleString('en-US')}
                </p>
              </div>
              {secondsLeft !== null && (
                <div className="text-right">
                  <p className="text-[12px] text-[var(--muted)]">Expires in</p>
                  <p
                    className={`font-mono text-[16px] font-semibold tabular-nums ${
                      isExpired ? 'text-[var(--danger)]' : secondsLeft <= 60 ? 'text-[var(--warn)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {formatCountdown(secondsLeft)}
                  </p>
                </div>
              )}
            </div>

            {isExpired ? (
              <div className="space-y-3">
                <p className="rounded-[var(--radius-control)] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-4 py-3 text-[13px] text-[var(--danger)]">
                  This order has expired. Start a new order to continue.
                </p>
                <button
                  type="button"
                  onClick={resetToAmount}
                  className="studio-btn-primary h-12 w-full px-5 text-[15px] cursor-pointer"
                >
                  Start new order
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-dotted border-white/16 bg-white/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[12px] text-[var(--muted)]">Send to this number</p>
                    <p className="mt-1 font-mono text-[24px] font-semibold tracking-wide text-[var(--ink)] tabular-nums">
                      {activeMethod.number}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeMethod.number)}
                    aria-label={copied ? 'Copied' : 'Copy number'}
                    title={copied ? 'Copied' : 'Copy number'}
                    className="studio-btn-secondary inline-flex h-12 w-12 shrink-0 items-center justify-center cursor-pointer"
                  >
                    {copied ? (
                      <Check className="h-[18px] w-[18px] text-[var(--ok)]" strokeWidth={1.85} aria-hidden="true" />
                    ) : (
                      <Copy className="h-[18px] w-[18px]" strokeWidth={1.65} aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-[var(--ok)]" strokeWidth={1.5} aria-hidden="true" />
                  <span>Never share your PIN or OTP.</span>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('order')}
                    className="studio-btn-secondary h-12 px-5 text-[14px] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('verify')}
                    className="studio-btn-primary h-12 flex-1 px-5 text-[15px] cursor-pointer"
                  >
                    I sent the money
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Step 4: Verify (manual submit only, disabled while busy, no auto-retry) */}
        {step === 'verify' && order && activeMethod && (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-dotted border-white/14 pb-3">
              <div>
                <p className="text-[12px] text-[var(--muted)]">{activeMethod.label}</p>
                <p className="font-mono text-[20px] font-semibold tabular-nums text-[var(--ink)]">
                  ৳{order.amount_bdt.toLocaleString('en-US')}
                </p>
              </div>
              {secondsLeft !== null && (
                <p
                  className={`font-mono text-[15px] font-semibold tabular-nums ${
                    isExpired ? 'text-[var(--danger)]' : secondsLeft <= 60 ? 'text-[var(--warn)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {formatCountdown(secondsLeft)}
                </p>
              )}
            </div>

            {isExpired ? (
              <div className="space-y-3">
                <p className="rounded-[var(--radius-control)] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-4 py-3 text-[13px] text-[var(--danger)]">
                  This order has expired. Verification is closed.
                </p>
                <button
                  type="button"
                  onClick={resetToAmount}
                  className="studio-btn-primary h-12 w-full px-5 text-[15px] cursor-pointer"
                >
                  Start new order
                </button>
              </div>
            ) : (
              <>
                {canPhoneVerify && (
                  <div className="studio-segmented w-full">
                    {(['trxid', 'phone'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setVerifyMode(mode)}
                        className={`studio-seg-btn flex-1 ${
                          verifyMode === mode
                            ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {mode === 'trxid' ? 'Verify by TrxID' : 'Verify by Phone'}
                      </button>
                    ))}
                  </div>
                )}

                {verifyMode === 'phone' && canPhoneVerify ? (
                  <div className="space-y-1.5">
                    <label htmlFor="verify-phone" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                      Sender phone number
                    </label>
                    <input
                      id="verify-phone"
                      required
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="studio-input h-12 w-full px-4 font-mono text-[15px] tabular-nums"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label htmlFor="verify-trxid" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                      Transaction ID (TrxID)
                    </label>
                    <input
                      id="verify-trxid"
                      required
                      type="text"
                      value={trxInput}
                      onChange={(e) => setTrxInput(e.target.value.toUpperCase())}
                      placeholder="Enter TrxID"
                      className="studio-input h-12 w-full px-4 font-mono text-[15px] uppercase tracking-wider"
                    />
                  </div>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStep('send')}
                    className="studio-btn-secondary h-12 px-5 text-[14px] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy || isExpired}
                    className="studio-btn-primary flex h-12 flex-1 items-center justify-center gap-2 px-5 text-[15px] cursor-pointer disabled:cursor-not-allowed"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                    <span>{busy ? 'Verifying…' : 'Verify payment'}</span>
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* Step 5: Receipt */}
        {step === 'receipt' && receipt && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-dotted border-[var(--ok)]/40 bg-[var(--ok-bg)] p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ok)]" strokeWidth={1.5} aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-[15px] font-semibold text-[var(--ink)]">
                  {receipt.already_paid
                    ? 'Already added'
                    : `Payment verified · ৳${receipt.amount_bdt.toLocaleString('en-US')}`}
                </p>
                {receipt.already_paid && (
                  <p className="text-[13px] text-[var(--ink-secondary)]">
                    This payment was already added to your balance.
                  </p>
                )}
                <p className="font-mono text-[13px] tabular-nums text-[var(--ok)]">
                  TrxID: {receipt.trx_id}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetToAmount}
              className="studio-btn-secondary h-12 w-full px-5 text-[14px] cursor-pointer"
            >
              Add more credits
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-control)] border border-dotted border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* 4. History (hidden when signed out — H1; borderless EmptyState — H5) */}
      {token && (
        <div className="liquid-glass-surface overflow-hidden rounded-[12px] border border-dotted">
          <div className="flex items-center justify-between border-b border-dotted border-white/14 px-5 py-3.5">
            <h2 className="text-[15px] font-bold tracking-[-0.01em] text-[var(--ink)]">History</h2>
            <div className="studio-segmented" role="tablist" aria-label="Wallet history">
              {(['orders', 'ledger'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={historyTab === tab}
                  data-active={historyTab === tab}
                  onClick={() => setHistoryTab(tab)}
                  className="studio-seg-btn cursor-pointer"
                >
                  {tab === 'orders' ? 'Orders' : 'Ledger'}
                </button>
              ))}
            </div>
          </div>

          {historyTab === 'orders' ? (
            ordersLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : ordersError ? (
              <div className="p-4">
                <ErrorState message={ordersError} onRetry={() => void loadOrders()} />
              </div>
            ) : orders.length === 0 ? (
              <EmptyState
                borderless
                title="No orders yet"
                description="Top-up orders will appear here."
              />
            ) : (
              <div className="divide-y divide-dotted divide-white/10">
                {orders.map((ord) => {
                  const status = orderStatusMeta(ord.status);
                  const reason = ord.failure_reason
                    ? sanitizeUserMessage(ord.failure_reason, 'Payment could not be completed.')
                    : null;
                  return (
                    <div key={ord.id} className="flex items-start justify-between gap-3 px-4 py-3.5 text-[14px]">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono font-medium tabular-nums text-[var(--ink)]">
                          ৳{ord.amount_bdt.toLocaleString('en-US')}
                        </p>
                        <p className="truncate text-[12px] text-[var(--muted)]">
                          {ord.trx_id || new Date(ord.created_at).toLocaleDateString()}
                        </p>
                        {reason && (
                          <p className="text-[12px] text-[var(--danger)]">{reason}</p>
                        )}
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium ${status.className}`}>
                        {status.icon}
                        <span>{status.label}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : ledgerLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : ledgerError ? (
            <div className="p-4">
              <ErrorState message={ledgerError} onRetry={() => void loadLedger()} />
            </div>
          ) : ledger.length === 0 ? (
            <EmptyState
              borderless
              title="No credit activity yet"
              description="Credit additions and deductions appear here."
            />
          ) : (
            <div className="divide-y divide-dotted divide-white/10">
              {ledger.map((entry) => {
                const isCredit = entry.delta >= 0;
                const formatted = formatCreditNumber(
                  Math.abs(entry.delta),
                  wallet?.credits_per_bdt ?? creditsPerBdt,
                  'cost',
                );
                return (
                  <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3.5 text-[14px]">
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-medium capitalize text-[var(--ink)]">
                        {entry.reason.replace(/_/g, ' ')}
                      </p>
                      <p className="text-[12px] text-[var(--muted)]">
                        {new Date(entry.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono font-medium tabular-nums ${
                        isCredit ? 'text-[var(--ok)]' : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}৳{formatted}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
