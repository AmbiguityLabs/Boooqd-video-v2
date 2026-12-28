import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { PALETTE_OPTIONS, useTheme } from '../context/ThemeContext';
import {
  ApiError,
  createTopupCheckout,
  createTopupOrder,
  fetchTopupMethods,
  formatCreditsToBdt,
  verifyTopupPayment,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import type {
  MfsId,
  MfsMethodConfig,
  TopupMethodsResponse,
  TopupOrderResponse,
  TopupVerifyResponse,
  WalletData,
} from '../types/studio';

const PACKS = [
  { bdt: 100, label: 'Starter', note: 'Try image & short video clips' },
  { bdt: 500, label: 'Creator', note: 'Most popular for regular output' },
  { bdt: 1000, label: 'Studio', note: 'Full campaigns & 1080p runs' },
];

const MFS_STYLE: Record<MfsId, { dot: string; active: string; text: string }> = {
  BKASH: {
    dot: 'bg-[#E2136E]',
    active: 'border-[#E2136E] bg-[#E2136E]/12 text-[var(--ink)]',
    text: 'text-[#E2136E] dark:text-[#FF6BAA]',
  },
  NAGAD: {
    dot: 'bg-[#EA4B1E]',
    active: 'border-[#EA4B1E] bg-[#EA4B1E]/12 text-[var(--ink)]',
    text: 'text-[#D63F15] dark:text-[#FF8A5C]',
  },
  ROCKET: {
    dot: 'bg-[#8C3494]',
    active: 'border-[#8C3494] bg-[#8C3494]/12 text-[var(--ink)]',
    text: 'text-[#7A2B84] dark:text-[#C084FC]',
  },
};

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
  const { user, token, signOut } = useAuth();
  const { palette, setPalette } = useTheme();
  const [methodsInfo, setMethodsInfo] = useState<TopupMethodsResponse | null>(null);
  const [amount, setAmount] = useState<number>(500);
  const [order, setOrder] = useState<TopupOrderResponse | null>(null);
  const [selectedMfs, setSelectedMfs] = useState<MfsId>('BKASH');
  const [verifyMode, setVerifyMode] = useState<'trxid' | 'phone'>('trxid');
  const [trxInput, setTrxInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [hostedBusy, setHostedBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<TopupVerifyResponse | null>(null);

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

  const methods: MfsMethodConfig[] = order?.methods?.length
    ? order.methods
    : methodsInfo?.methods?.length
      ? methodsInfo.methods
      : [];

  const activeMethod = methods.find((m) => m.id === selectedMfs) || methods[0] || null;
  const accent = MFS_STYLE[activeMethod?.id || selectedMfs];
  const canPhoneVerify = Boolean(activeMethod?.supports_phone_verify);
  const balanceText = wallet
    ? formatCreditsToBdt(wallet.balance, wallet.credits_per_bdt ?? creditsPerBdt, 'balance') ||
      `৳${wallet.balance_bdt}`
    : '৳0';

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
    setBusy(true);
    try {
      const created = await createTopupOrder(amount, token);
      setOrder(created);
      if (created.methods.length > 0) setSelectedMfs(created.methods[0].id);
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
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed. Double-check and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleHosted = async () => {
    if (!token) {
      onRequireAuth('Sign in to continue to checkout.');
      return;
    }
    setError(null);
    setHostedBusy(true);
    try {
      const url = await createTopupCheckout(amount, token);
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Hosted checkout is unavailable right now.');
    } finally {
      setHostedBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-28 pt-5 text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            Pricing &amp; Wallet
          </h1>
          <p className="text-[13.5px] text-[var(--muted)]">
            Prepaid credits in BDT via direct bKash &amp; Nagad verification — no monthly lock-in.
          </p>
        </div>

        {/* Higgsfield-style 2-column grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Direct bKash & Nagad Checkout Console */}
          <div className="vector-panel space-y-5 p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Add credits
              </h2>
              <span className="rounded-full bg-[var(--brand-50)] px-3 py-1 text-[11.5px] font-bold text-[var(--brand)]">
                bKash &amp; Nagad Direct
              </span>
            </div>

            {receipt && (
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--ok)]/30 bg-[var(--ok-bg)] p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ok)]" />
                <div>
                  <p className="text-[14px] font-bold text-[var(--ink)]">
                    Payment verified · ৳{receipt.amount_bdt}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-[var(--ok)] tabular-nums">
                    TrxID: {receipt.trx_id}
                  </p>
                </div>
              </div>
            )}

            {!order ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {PACKS.map((pack) => {
                    const active = amount === pack.bdt;
                    return (
                      <button
                        key={pack.bdt}
                        type="button"
                        onClick={() => setAmount(pack.bdt)}
                        className={`touch-press rounded-[20px] border p-4 text-left cursor-pointer ${
                          active
                            ? 'border-[var(--brand)] bg-[var(--brand-50)]'
                            : 'border-[var(--line)] bg-[var(--surface-subtle)]/55 hover:border-[var(--brand)]/50'
                        }`}
                      >
                        <p className="text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--brand)]">
                          {pack.label}
                        </p>
                        <p className="mt-1 text-[24px] font-extrabold text-[var(--ink)] tabular-nums">
                          ৳{pack.bdt}
                        </p>
                        <p className="mt-1 text-[12px] text-[var(--muted)]">{pack.note}</p>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label
                    htmlFor="wallet-amount"
                    className="mb-1.5 block text-[12px] font-semibold text-[var(--muted)]"
                  >
                    Custom amount (BDT)
                  </label>
                  <input
                    id="wallet-amount"
                    type="number"
                    min={methodsInfo?.min_topup_bdt ?? 50}
                    max={methodsInfo?.max_topup_bdt ?? 50000}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value) || 0)}
                    className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-4 text-[15px] font-bold text-[var(--ink)] tabular-nums"
                  />
                </div>

                <button
                  type="button"
                  disabled={busy || amount < 50}
                  onClick={handleCreateOrder}
                  className="liquid-glass-cta flex h-[52px] w-full items-center justify-center gap-2 text-[14.5px] disabled:opacity-50 cursor-pointer"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Continue to bKash / Nagad · ৳{amount}</span>
                </button>
              </>
            ) : (
              <form onSubmit={handleVerify} className="space-y-4">
                <div className="flex items-center justify-between text-[13.5px]">
                  <span className="text-[var(--muted)]">Amount to send</span>
                  <span className="text-[20px] font-extrabold text-[var(--ink)] tabular-nums">
                    ৳{order.amount_bdt}
                  </span>
                </div>

                {methods.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
                          className={`touch-press flex h-12 items-center justify-center gap-2 rounded-2xl border text-[13.5px] font-bold cursor-pointer ${
                            active
                              ? MFS_STYLE[m.id].active
                              : 'border-[var(--line)] bg-[var(--surface-subtle)]/50 text-[var(--muted)]'
                          }`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${MFS_STYLE[m.id].dot}`} />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeMethod && (
                  <div className="flex items-center justify-between gap-3 rounded-[20px] border border-[var(--line)] bg-[var(--surface-subtle)]/75 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className={`text-[11.5px] font-bold uppercase ${accent.text}`}>
                        {activeMethod.action} · {activeMethod.account_type}
                      </p>
                      <p className="mt-0.5 font-mono text-[20px] font-bold tracking-tight text-[var(--ink)] tabular-nums">
                        {activeMethod.number}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeMethod.number)}
                      className="touch-press flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 text-[12.5px] font-bold text-[var(--ink)] cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[var(--ok)]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}

                {canPhoneVerify && (
                  <div className="flex rounded-full bg-[var(--surface-subtle)] p-1">
                    {(['trxid', 'phone'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setVerifyMode(mode)}
                        className={`flex-1 rounded-full py-2 text-[12.5px] font-semibold cursor-pointer ${
                          verifyMode === mode
                            ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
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
                    className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-4 text-[14px] text-[var(--ink)] tabular-nums"
                  />
                ) : (
                  <input
                    required
                    type="text"
                    value={trxInput}
                    onChange={(e) => setTrxInput(e.target.value.toUpperCase())}
                    placeholder="Enter Transaction ID (TrxID)"
                    className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-4 font-mono text-[14px] uppercase tracking-wider text-[var(--ink)] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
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
                    className="touch-press h-12 rounded-full border border-[var(--line)] px-5 text-[13.5px] font-semibold text-[var(--ink)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="liquid-glass-cta flex h-12 flex-1 items-center justify-center gap-2 text-[14px] disabled:opacity-50 cursor-pointer"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Verify payment</span>
                  </button>
                </div>
              </form>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-2xl bg-[var(--danger-bg)] px-4 py-3 text-[13px] text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {methodsInfo?.hosted_checkout_available !== false && (
              <button
                type="button"
                disabled={hostedBusy}
                onClick={handleHosted}
                className="touch-press flex w-full items-center justify-center gap-1.5 pt-1 text-[12.5px] font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>Use Hosted Checkout / Crypto instead</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Right: Account Balance + BookvoidBd Palette Switcher */}
          <div className="space-y-5 lg:col-span-5">
            <div className="vector-panel divide-y divide-[var(--line-subtle)] overflow-hidden">
              <div className="flex items-center justify-between gap-4 p-5">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-50)] text-[var(--brand)]">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-[var(--ink)]">
                      {user?.email || 'Guest account'}
                    </p>
                    <p className="text-[12.5px] text-[var(--muted)]">
                      {user ? 'Synced with live wallet' : 'Sign in to save balance'}
                    </p>
                  </div>
                </div>
                {user ? (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    aria-label="Sign out"
                    className="touch-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--ink)] cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequireAuth('Sign in to manage credits.')}
                    className="touch-press shrink-0 rounded-full bg-[var(--ink)] px-4 py-2 text-[12.5px] font-bold text-[var(--bg)] cursor-pointer"
                  >
                    Sign in
                  </button>
                )}
              </div>
              <div className="flex items-baseline justify-between px-5 py-4">
                <span className="text-[13px] font-medium text-[var(--muted)]">Available balance</span>
                <span className="text-[30px] font-extrabold tracking-[-0.03em] text-[var(--ink)] tabular-nums">
                  {balanceText}
                </span>
              </div>
            </div>

            {/* BookvoidBd Accent Palette Picker */}
            <div className="vector-panel space-y-3 p-5">
              <div>
                <h3 className="text-[15px] font-bold text-[var(--ink)]">Accent palette</h3>
                <p className="text-[12.5px] text-[var(--muted)]">
                  Switch your brand color across the studio.
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {PALETTE_OPTIONS.map((opt) => {
                  const active = palette === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPalette(opt.id)}
                      className={`touch-press flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 cursor-pointer ${
                        active
                          ? 'border-[var(--brand)] bg-[var(--brand-50)]'
                          : 'border-[var(--line)] bg-[var(--surface-subtle)]/40 hover:border-[var(--brand)]/50'
                      }`}
                    >
                      <span
                        className="h-6 w-6 rounded-full border border-white/25 shadow-sm"
                        style={{ backgroundColor: opt.swatch }}
                      />
                      <span className="text-[11px] font-semibold text-[var(--ink)]">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
