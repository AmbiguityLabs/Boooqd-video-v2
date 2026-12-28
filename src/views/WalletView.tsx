import React, { useCallback, useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { CREDIT_PACKS_BDT, CreditPackCard } from '../components/TopUpSheet';
import {
  IconArrowRightSharp,
  IconCreditSlab,
  IconSlidersMatrix,
  IconUserSquare,
} from '../components/StudioIcons';
import { Button, EmptyState, ErrorState, Panel, Skeleton, StatusLabel } from '../components/ui/Primitives';
import {
  ApiError,
  createTopupCheckout,
  fetchLedger,
  fetchOrders,
  formatCreditNumber,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import type { LedgerEntry, OrderEntry, WalletData } from '../types/studio';

interface WalletViewProps {
  wallet: WalletData | null;
  creditsPerBdt: number | null;
  onRefreshWallet: () => void;
  onRequireAuth: (note?: string) => void;
  onOpenCheckout?: (amountBdt: number) => void;
}

type WalletSection = 'overview' | 'packs' | 'orders' | 'ledger' | 'account';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function WalletView({ wallet, creditsPerBdt, onRefreshWallet, onRequireAuth, onOpenCheckout }: WalletViewProps) {
  const { token, user, signOut } = useAuth();
  const [section, setSection] = useState<WalletSection>(token ? 'overview' : 'packs');
  const [orders, setOrders] = useState<OrderEntry[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState<number | 'custom' | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const effectiveCreditsPerBdt = wallet?.credits_per_bdt ?? creditsPerBdt;

  useEffect(() => {
    if (!token && section !== 'packs') setSection('packs');
  }, [section, token]);

  const loadBilling = useCallback(() => {
    if (!token) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([fetchOrders(token, 20, 0, ctrl.signal), fetchLedger(token, 30, 0, ctrl.signal)])
      .then(([ordRes, ledRes]) => {
        setOrders(ordRes.data);
        setLedger(ledRes.data);
        onRefreshWallet();
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load billing records.');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [onRefreshWallet, token]);

  useEffect(() => {
    return loadBilling();
  }, [loadBilling]);

  const startTopup = async (amountBdt: number, tag: number | 'custom') => {
    setCheckoutError(null);
    if (!Number.isInteger(amountBdt) || amountBdt < 50 || amountBdt > 50000) {
      setCheckoutError('Enter a whole amount between ৳50 and ৳50,000.');
      return;
    }
    if (onOpenCheckout) {
      onOpenCheckout(amountBdt);
      return;
    }
    if (!token) {
      onRequireAuth('Sign in to purchase prepaid credit packs.');
      return;
    }
    setCheckoutBusy(tag);
    try {
      const url = await createTopupCheckout(amountBdt, token);
      window.location.href = url;
    } catch (err) {
      setCheckoutError(err instanceof ApiError ? err.message : 'Unable to start checkout.');
    } finally {
      setCheckoutBusy(null);
    }
  };

  const navItems: { id: WalletSection; label: string; icon?: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <IconCreditSlab size={14} /> },
    { id: 'packs', label: 'Credit Packs' },
    { id: 'orders', label: 'Orders' },
    { id: 'ledger', label: 'Usage Ledger', icon: <IconSlidersMatrix size={14} /> },
    { id: 'account', label: 'Account', icon: <IconUserSquare size={14} /> },
  ];

  const packsContent = (
    <section className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-[26px] md:text-[32px] font-extrabold font-display uppercase tracking-tight text-white">
          Prepaid Credit Packs
        </h1>
        <p className="text-[13px] text-[var(--muted)]">
          One-time BDT top-ups via bKash, Nagad, or Rocket. Credits never expire and there are no subscriptions.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CREDIT_PACKS_BDT.map((pack) => (
          <CreditPackCard
            key={pack.bdt}
            pack={pack}
            creditsPerBdt={effectiveCreditsPerBdt}
            loading={checkoutBusy === pack.bdt}
            ctaLabel={`Add ৳${pack.bdt.toLocaleString('en-US')}`}
            onSelect={() => startTopup(pack.bdt, pack.bdt)}
          />
        ))}
      </div>

      <Panel className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <input
          type="number"
          inputMode="numeric"
          min={50}
          max={50000}
          step={1}
          value={customAmount}
          onChange={(e) => setCustomAmount(e.target.value)}
          placeholder="Custom BDT amount (50 – 50,000)"
          aria-label="Custom BDT amount"
          className="flex-1 h-11 px-3.5 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] text-[14px] text-white tabular-nums placeholder:text-[var(--subtle)]"
        />
        <Button
          variant="accent"
          size="lg"
          className="h-11 justify-between px-5"
          loading={checkoutBusy === 'custom'}
          disabled={!customAmount.trim()}
          onClick={() => startTopup(Number(customAmount.trim()), 'custom')}
        >
          <span>Continue to payment</span>
          <IconArrowRightSharp size={14} />
        </Button>
      </Panel>
      {checkoutError ? <p className="text-[13px] text-[var(--danger)]">{checkoutError}</p> : null}
    </section>
  );

  if (!token) {
    return (
      <div className="max-w-5xl mx-auto w-full px-4 md:px-6 py-10 space-y-8">
        {packsContent}
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 md:px-6 py-6 space-y-7">
      {/* Top Horizontal Segmented Tab Bar (eliminates double left sidebar next to global icon rail) */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)]" role="tablist">
        {navItems.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(item.id)}
              className={`inline-flex items-center gap-2 h-10 px-4 text-[12px] font-bold uppercase tracking-wide border-b-2 studio-transition cursor-pointer whitespace-nowrap ${
                active
                  ? 'text-white border-[var(--accent)]'
                  : 'text-[var(--muted)] border-transparent hover:text-white'
              }`}
            >
              {item.icon ? <span className={active ? 'text-[var(--accent)]' : ''}>{item.icon}</span> : null}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error ? <ErrorState message={error} onRetry={loadBilling} /> : null}

      {section === 'overview' ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 border border-[var(--border)] rounded-[4px] divide-y md:divide-y-0 md:divide-x divide-[var(--border)] bg-[var(--surface)]">
            <div className="p-6 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Available Balance
              </p>
              {wallet ? (
                <>
                  <p className="text-[34px] leading-none font-extrabold font-display text-white tabular-nums">
                    {formatCreditNumber(wallet.balance, effectiveCreditsPerBdt, 'balance')}
                  </p>
                  <p className="text-[12px] text-[var(--accent)] tabular-nums font-medium">
                    ৳{wallet.balance_bdt.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} eq.
                  </p>
                </>
              ) : (
                <Skeleton className="h-10 w-36" />
              )}
            </div>

            <div className="p-6 space-y-1.5 tabular-nums">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Orders
              </p>
              <p className="text-[34px] leading-none font-extrabold font-display text-white">{orders.length}</p>
              <button
                type="button"
                onClick={() => setSection('orders')}
                className="text-[12px] text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
              >
                Inspect receipts
              </button>
            </div>

            <div className="p-6 space-y-1.5 tabular-nums">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Ledger Entries
              </p>
              <p className="text-[34px] leading-none font-extrabold font-display text-white">{ledger.length}</p>
              <button
                type="button"
                onClick={() => setSection('ledger')}
                className="text-[12px] text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
              >
                Inspect usage
              </button>
            </div>
          </div>

          {packsContent}
        </div>
      ) : null}

      {section === 'packs' ? packsContent : null}

      {section === 'orders' ? (
        <section className="space-y-4">
          <h1 className="text-[22px] font-extrabold font-display uppercase text-white">Orders</h1>
          <Panel className="overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : orders.length === 0 ? (
              <EmptyState
                message="No top-up orders yet."
                actionLabel="View credit packs"
                onAction={() => setSection('packs')}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--rail)] text-[11px] uppercase tracking-wider text-[var(--muted)]">
                      <th className="text-left font-semibold px-4 py-3">Date</th>
                      <th className="text-left font-semibold px-4 py-3">Status</th>
                      <th className="text-right font-semibold px-4 py-3">Amount</th>
                      <th className="text-right font-semibold px-4 py-3">Credits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id} className="border-b border-[var(--border)] last:border-b-0">
                        <td className="px-4 py-3 text-[var(--muted)] tabular-nums whitespace-nowrap">
                          {formatDate(o.created_at)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusLabel
                            status={o.status === 'paid' ? 'paid' : o.status === 'failed' ? 'failed' : 'pending'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-white">
                          ৳{o.amount_bdt.toLocaleString('en-US')}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-white">
                          {formatCreditNumber(o.credit, effectiveCreditsPerBdt, 'balance')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </section>
      ) : null}

      {section === 'ledger' ? (
        <section className="space-y-4">
          <h1 className="text-[22px] font-extrabold font-display uppercase text-white">Usage Ledger</h1>
          <Panel className="overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : ledger.length === 0 ? (
              <EmptyState message="No credit activity yet." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--rail)] text-[11px] uppercase tracking-wider text-[var(--muted)]">
                      <th className="text-left font-semibold px-4 py-3">Date</th>
                      <th className="text-left font-semibold px-4 py-3">Activity</th>
                      <th className="text-right font-semibold px-4 py-3">Change</th>
                      <th className="text-right font-semibold px-4 py-3">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((row) => (
                      <tr key={row.id} className="border-b border-[var(--border)] last:border-b-0">
                        <td className="px-4 py-3 text-[var(--muted)] tabular-nums whitespace-nowrap">
                          {formatDate(row.created_at)}
                        </td>
                        <td className="px-4 py-3 capitalize whitespace-nowrap text-white">
                          {row.reason.replace(/_/g, ' ')}
                        </td>
                        <td
                          className={`px-4 py-3 text-right tabular-nums whitespace-nowrap font-semibold ${
                            row.delta >= 0 ? 'text-[var(--success)]' : 'text-white'
                          }`}
                        >
                          {row.delta >= 0 ? '+' : ''}
                          {formatCreditNumber(row.delta, effectiveCreditsPerBdt, row.delta >= 0 ? 'balance' : 'cost')}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-[var(--muted)]">
                          {formatCreditNumber(row.balance_after, effectiveCreditsPerBdt, 'balance')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </section>
      ) : null}

      {section === 'account' ? (
        <section className="space-y-4">
          <h1 className="text-[22px] font-extrabold font-display uppercase text-white">Account</h1>
          <Panel className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--muted)]">Signed-in email</p>
              <p className="text-[15px] font-semibold text-white mt-0.5">{user?.email || 'Account'}</p>
            </div>
            <Button variant="secondary" onClick={() => void signOut()}>
              <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </Panel>
        </section>
      ) : null}
    </div>
  );
}
