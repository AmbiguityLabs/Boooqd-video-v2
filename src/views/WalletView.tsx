import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { CalligraphicFlourish, GuillochePattern } from '../components/MotionChrome';
import {
  ApiError,
  createTopupCheckout,
  createTopupOrder,
  fetchLedger,
  fetchOrders,
  fetchTopupMethods,
  formatCreditNumber,
  formatCreditsToBdt,
  verifyTopupPayment,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCountUp } from '../lib/motion';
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

const PACKS = [
  { bdt: 100, label: 'Starter', note: 'Quick tests & short clips' },
  { bdt: 500, label: 'Creator', note: 'Regular image & video runs' },
  { bdt: 1000, label: 'Studio', note: 'Extended 1080p production' },
];

const DEFAULT_METHOD_LABELS: { id: MfsId; label: string }[] = [
  { id: 'BKASH', label: 'bKash' },
  { id: 'NAGAD', label: 'Nagad' },
  { id: 'ROCKET', label: 'Rocket' },
];

function formatCountdown(secondsLeft: number): string {
  const s = Math.max(0, Math.floor(secondsLeft));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function WalletView({
  wallet,
  creditsPerBdt,
  onRefreshWallet,
  onRequireAuth,
}: {
  wallet: WalletData | null;
  creditsPerBdt: number | null;
  onRefreshWallet: () => void;
  onRequireAuth: (note?: string) => void;
}) {
  const { user, token } = useAuth();
  const [methodsInfo, setMethodsInfo] = useState<TopupMethodsResponse | null>(null);
  const [amount, setAmount] = useState<number>(500);
  const [selectedMfs, setSelectedMfs] = useState<MfsId>('BKASH');
  const [order, setOrder] = useState<TopupOrderResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [verifyMode, setVerifyMode] = useState<'trxid' | 'phone'>('trxid');
  const [trxInput, setTrxInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [hostedBusy, setHostedBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<TopupVerifyResponse | null>(null);

  // History state (wires previously unused Orders & Ledger APIs)
  const [historyTab, setHistoryTab] = useState<'orders' | 'ledger'>('orders');
  const [orders, setOrders] = useState<OrderEntry[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchTopupMethods(ctrl.signal)
      .then((res) => {
        setMethodsInfo(res);
        if (res.methods.length > 0) setSelectedMfs(res.methods[0].id);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  const loadHistory = (signal?: AbortSignal) => {
    if (!token) {
      setOrders([]);
      setLedger([]);
      return;
    }
    setHistoryLoading(true);
    Promise.all([
      fetchOrders(token, 20, 0, signal).catch(() => ({ data: [] })),
      fetchLedger(token, 20, 0, signal).catch(() => ({ data: [] })),
    ])
      .then(([oRes, lRes]) => {
        if (signal?.aborted) return;
        setOrders(oRes.data);
        setLedger(lRes.data);
      })
      .finally(() => {
        if (!signal?.aborted) setHistoryLoading(false);
      });
  };

  useEffect(() => {
    const ctrl = new AbortController();
    loadHistory(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Order expiry countdown
  useEffect(() => {
    if (!order || !order.expires_in_seconds) {
      setSecondsLeft(null);
      return;
    }
    setSecondsLeft(order.expires_in_seconds);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [order]);

  const minTopup = methodsInfo?.min_topup_bdt ?? 50;
  const maxTopup = methodsInfo?.max_topup_bdt ?? 50000;
  const amountError =
    amount < minTopup
      ? `Minimum top-up is ৳${minTopup}.`
      : amount > maxTopup
        ? `Maximum top-up is ৳${maxTopup.toLocaleString('en-US')}.`
        : null;

  const methods: MfsMethodConfig[] = order?.methods?.length
    ? order.methods
    : methodsInfo?.methods?.length
      ? methodsInfo.methods
      : [];

  const activeMethod = methods.find((m) => m.id === selectedMfs) || methods[0] || null;
  const canPhoneVerify = Boolean(activeMethod?.supports_phone_verify);
  const balanceText = wallet
    ? formatCreditsToBdt(wallet.balance, wallet.credits_per_bdt ?? creditsPerBdt, 'balance') ||
      `৳${wallet.balance_bdt}`
    : '৳0';
  const rawBalanceNum = (() => {
    const cleaned = balanceText.replace(/[^0-9.]/g, '');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  })();
  const isIntegerBalance = Number.isInteger(rawBalanceNum) && rawBalanceNum > 0;
  const animatedBalance = useCountUp(isIntegerBalance ? rawBalanceNum : 0, isIntegerBalance, 680);
  const displayBalance = isIntegerBalance
    ? `৳${animatedBalance.toLocaleString('en-US')}`
    : balanceText;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const handleCreateOrder = async () => {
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
      setOrder(created);
      if (created.methods.length > 0 && !created.methods.some((m) => m.id === selectedMfs)) {
        setSelectedMfs(created.methods[0].id);
      }
      loadHistory();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create order.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !token || !activeMethod) return;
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
      setTrxInput('');
      setPhoneInput('');
      onRefreshWallet();
      loadHistory();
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
      window.location.assign(url);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Hosted checkout is unavailable right now.',
      );
    } finally {
      setHostedBusy(false);
    }
  };

  return (
    <div className="bg-[var(--bg)] pb-24 md:pb-12 pt-5 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 sm:px-6 lg:px-8">
        <div>
          <h1 className="animate-calligraphy-rise text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-[var(--ink)]">
            Wallet &amp;{' '}
            <span className="font-calligraphy italic font-medium text-[1.16em] text-white/95">
              top-up
            </span>
          </h1>
          <CalligraphicFlourish className="mt-1 h-2.5 w-28" />
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Prepaid credits in BDT — pay only when you generate, no subscription lock-in.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left: Top-up Checkout */}
          <div className="studio-panel anim-rail-glide space-y-5 p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[var(--ink)]">Add credits</h2>
              <span className="text-[12px] text-[var(--muted)]">bKash · Nagad · Rocket</span>
            </div>

            {receipt && (
              <div className="anim-seal-stamp flex items-start gap-3 rounded-[12px] border border-[var(--ok)]/30 bg-[var(--ok-bg)] p-3.5 text-[13px]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--ok)]/40 bg-[var(--ok)]/15 text-[var(--ok)]">
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    className="anim-check-draw h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path
                      d="M4.5 10.5L8.2 14.2L15.5 6.5"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Payment verified · ৳{receipt.amount_bdt}
                  </p>
                  <p className="mt-0.5 font-mono text-[12px] text-[var(--ok)] tabular-nums">
                    TrxID: {receipt.trx_id}
                  </p>
                </div>
              </div>
            )}

            {!order ? (
              <>
                {/* Step 1: Pack or custom amount */}
                <div className="space-y-2.5">
                  <span className="block text-[12px] font-medium text-[var(--muted)]">
                    1. Choose amount
                  </span>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {PACKS.map((pack, idx) => {
                      const active = amount === pack.bdt;
                      const packAnims = ['anim-reveal-left', 'anim-reveal-up', 'anim-reveal-right'];
                      return (
                        <button
                          key={pack.bdt}
                          type="button"
                          style={{ animationDelay: `${idx * 65}ms` }}
                          onClick={() => {
                            setAmount(pack.bdt);
                            setError(null);
                          }}
                          className={`chroma-sweep ${packAnims[idx % packAnims.length]} rounded-[12px] border p-3.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--line)] bg-[var(--surface-subtle)] hover:border-[var(--line-strong)]'
                          }`}
                        >
                          <p className="font-calligraphy italic text-[14.5px] text-white/70">
                            {pack.label}
                          </p>
                          <p className="mt-0.5 font-mono text-[22px] font-bold text-[var(--ink)] tabular-nums">
                            ৳{pack.bdt}
                          </p>
                          <p className="mt-1 text-[11.5px] text-[var(--muted)]">{pack.note}</p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-1">
                    <label
                      htmlFor="wallet-amount"
                      className="mb-1.5 block text-[12px] font-medium text-[var(--muted)]"
                    >
                      Custom amount (৳{minTopup}–৳{maxTopup.toLocaleString('en-US')})
                    </label>
                    <input
                      id="wallet-amount"
                      type="number"
                      min={minTopup}
                      max={maxTopup}
                      value={amount || ''}
                      onChange={(e) => setAmount(Number(e.target.value) || 0)}
                      className="studio-input h-11 w-full px-4 font-mono text-[14.5px] font-medium tabular-nums"
                    />
                    {amountError && (
                      <p className="mt-1.5 text-[12px] text-[var(--danger)]">{amountError}</p>
                    )}
                  </div>
                </div>

                {/* Step 2: Select payment method BEFORE creating order */}
                <div className="space-y-2">
                  <span className="block text-[12px] font-medium text-[var(--muted)]">
                    2. Select payment method
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(methods.length > 0
                      ? methods.map((m) => ({ id: m.id, label: m.label }))
                      : DEFAULT_METHOD_LABELS
                    ).map((m) => {
                      const active = selectedMfs === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMfs(m.id)}
                          className={`h-11 rounded-[11px] border px-4 text-[13.5px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] font-semibold'
                              : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || Boolean(amountError)}
                  onClick={() => void handleCreateOrder()}
                  className="studio-btn-primary chroma-sweep flex h-12 w-full items-center justify-center gap-2 px-6 text-[14px] disabled:opacity-50 cursor-pointer"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    Continue with {selectedMfs === 'BKASH' ? 'bKash' : selectedMfs === 'NAGAD' ? 'Nagad' : 'Rocket'} · ৳{amount}
                  </span>
                </button>
              </>
            ) : (
              <form onSubmit={handleVerify} className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--line-subtle)] pb-3">
                  <div>
                    <p className="text-[12px] text-[var(--muted)]">Amount to send</p>
                    <p className="font-mono text-[22px] font-bold text-[var(--ink)] tabular-nums">
                      ৳{order.amount_bdt}
                    </p>
                  </div>
                  {secondsLeft !== null && (() => {
                    const total = Math.max(order.expires_in_seconds || 1, 1);
                    const pct = Math.max(0, Math.min(1, secondsLeft / total));
                    const circumference = 2 * Math.PI * 14;
                    const urgent = secondsLeft <= 60;
                    return (
                      <div className="flex items-center gap-2.5 text-right">
                        <div>
                          <p className="text-[11.5px] text-[var(--muted)]">Expires in</p>
                          <p
                            className={`font-mono text-[14px] font-semibold tabular-nums ${
                              urgent ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
                            }`}
                          >
                            {formatCountdown(secondsLeft)}
                          </p>
                        </div>
                        <svg width="34" height="34" viewBox="0 0 34 34" className="-rotate-90" aria-hidden="true">
                          <circle
                            cx="17"
                            cy="17"
                            r="14"
                            fill="none"
                            stroke="rgba(255,255,255,0.12)"
                            strokeWidth="2.5"
                          />
                          <circle
                            cx="17"
                            cy="17"
                            r="14"
                            fill="none"
                            stroke={urgent ? 'var(--danger)' : 'rgba(218,236,255,0.9)'}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={circumference * (1 - pct)}
                            style={{ transition: 'stroke-dashoffset 900ms linear' }}
                          />
                        </svg>
                      </div>
                    );
                  })()}
                </div>

                {methods.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {methods.map((m) => {
                      const active = m.id === (activeMethod?.id || selectedMfs);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedMfs(m.id);
                            if (!m.supports_phone_verify) setVerifyMode('trxid');
                          }}
                          className={`h-11 rounded-[11px] border px-4 text-[13.5px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] font-semibold'
                              : 'border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeMethod && (
                  <div className="flex items-center justify-between gap-3 rounded-[11px] border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-[12px] text-[var(--muted)]">
                        {activeMethod.action} · {activeMethod.account_type}
                      </p>
                      <p className="mt-0.5 font-mono text-[18px] font-semibold text-[var(--ink)] tabular-nums">
                        {activeMethod.number}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeMethod.number)}
                      className="studio-btn-secondary inline-flex h-10 shrink-0 items-center gap-1.5 px-4 text-[13px] cursor-pointer"
                    >
                      {copied ? <Check className="h-4 w-4 text-[var(--ok)]" /> : <Copy className="h-4 w-4" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}

                {canPhoneVerify && (
                  <div className="studio-segmented w-full">
                    {(['trxid', 'phone'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setVerifyMode(mode)}
                        className={`studio-seg-btn flex-1 ${
                          verifyMode === mode
                            ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {mode === 'trxid' ? 'Verify by TrxID' : 'Verify by Phone'}
                      </button>
                    ))}
                  </div>
                )}

                {verifyMode === 'phone' && canPhoneVerify ? (
                  <input
                    required
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Sender number (01XXXXXXXXX)"
                    className="studio-input h-11 w-full px-4 font-mono text-[14px] tabular-nums"
                  />
                ) : (
                  <input
                    required
                    type="text"
                    value={trxInput}
                    onChange={(e) => setTrxInput(e.target.value.toUpperCase())}
                    placeholder="Enter Transaction ID (TrxID)"
                    className="studio-input h-11 w-full px-4 font-mono text-[14px] uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
                  />
                )}

                <div className="flex items-center gap-2 text-[12px] text-[var(--muted)]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--ok)]" />
                  <span>We never ask for your PIN or OTP.</span>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrder(null);
                      setError(null);
                    }}
                    className="studio-btn-secondary h-11 px-5 text-[13.5px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || secondsLeft === 0}
                    className="studio-btn-primary chroma-sweep flex h-11 flex-1 items-center justify-center gap-2 px-5 text-[13.5px] disabled:opacity-50 cursor-pointer"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{secondsLeft === 0 ? 'Order expired' : 'Verify payment'}</span>
                  </button>
                </div>
              </form>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/25 bg-[var(--danger-bg)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {methodsInfo?.hosted_checkout_available !== false && (
              <div className="border-t border-[var(--line-subtle)] pt-4">
                <button
                  type="button"
                  disabled={hostedBusy || Boolean(amountError)}
                  onClick={() => void handleHosted()}
                  className="studio-btn-secondary flex h-11 w-full items-center justify-center gap-2 px-5 text-[13.5px] disabled:opacity-50 cursor-pointer"
                >
                  {hostedBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Pay via Hosted Checkout / Card</span>
                  <ExternalLink className="h-4 w-4 opacity-75" />
                </button>
              </div>
            )}
          </div>

          {/* Right: Cryptographic Obsidian Balance Card + Orders & Credit Ledger */}
          <div className="anim-stage-aperture space-y-5 lg:col-span-5">
            <div className="obsidian-crypto-card chroma-sweep p-5 sm:p-6 space-y-5">
              <GuillochePattern />
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-white/90">
                    <Wallet className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-white">
                      {user?.email || 'Guest account'}
                    </p>
                    <p className="font-calligraphy italic text-[14px] text-white/60">
                      {user ? 'Prepaid studio vault' : 'Sign in to track balance'}
                    </p>
                  </div>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={() => onRequireAuth('Sign in to manage credits.')}
                    className="studio-btn-primary h-10 min-w-[84px] shrink-0 px-4 text-[13px] cursor-pointer"
                  >
                    Sign in
                  </button>
                )}
              </div>

              <div className="relative z-10 border-t border-white/[0.1] pt-4 flex items-baseline justify-between gap-3">
                <div>
                  <span className="block text-[11.5px] uppercase tracking-[0.08em] text-zinc-400">
                    Balance
                  </span>
                  <span className="font-mono text-[11px] tracking-[0.14em] text-white/35">
                    BDT · INSTANT SETTLE
                  </span>
                </div>
                <span className="font-mono text-[32px] font-bold tracking-[-0.03em] text-white tabular-nums">
                  {displayBalance}
                </span>
              </div>
            </div>

            {/* Transaction History Panel */}
            <div className="studio-panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--line-subtle)] px-4 py-3">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">Activity</h2>
                <div className="studio-segmented">
                  {(['orders', 'ledger'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setHistoryTab(tab)}
                      className={`studio-seg-btn capitalize ${
                        historyTab === tab
                          ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-sm'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {tab === 'orders' ? 'Orders' : 'Ledger'}
                    </button>
                  ))}
                </div>
              </div>

              {!token ? (
                <p className="px-4 py-8 text-center text-[13px] text-[var(--muted)]">
                  Sign in to view top-up orders and credit ledger.
                </p>
              ) : historyLoading ? (
                <div className="space-y-2 p-4 animate-pulse">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-9 rounded-lg bg-[var(--surface-subtle)]" />
                  ))}
                </div>
              ) : historyTab === 'orders' ? (
                orders.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-[var(--muted)]">
                    No top-up orders yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--line-subtle)] max-h-80 overflow-y-auto">
                    {orders.map((ord) => (
                      <div key={ord.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[12.5px]">
                        <div className="min-w-0">
                          <p className="font-mono font-medium text-[var(--ink)] tabular-nums">
                            ৳{ord.amount_bdt}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--muted)]">
                            {ord.trx_id || new Date(ord.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`capitalize font-medium ${
                            ord.status === 'paid'
                              ? 'text-[var(--ok)]'
                              : ord.status === 'failed'
                                ? 'text-[var(--danger)]'
                                : 'text-[var(--warn)]'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : ledger.length === 0 ? (
                <p className="px-4 py-8 text-center text-[13px] text-[var(--muted)]">
                  No credit transactions yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line-subtle)] max-h-80 overflow-y-auto">
                  {ledger.map((entry) => {
                    const isCredit = entry.delta >= 0;
                    const formatted = formatCreditNumber(
                      Math.abs(entry.delta),
                      wallet?.credits_per_bdt ?? creditsPerBdt,
                      'cost',
                    );
                    return (
                      <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[12.5px]">
                        <div className="min-w-0">
                          <p className="truncate font-medium capitalize text-[var(--ink)]">
                            {entry.reason.replace(/_/g, ' ')}
                          </p>
                          <p className="text-[11.5px] text-[var(--muted)]">
                            {new Date(entry.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-medium tabular-nums ${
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
          </div>
        </div>
      </div>
    </div>
  );
}
