import React, { useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { ApiError, createTopupCheckout } from '../lib/api';
import { useAuth } from '../lib/auth';
import { IconArrowRightSharp } from './StudioIcons';
import { Button, Modal } from './ui/Primitives';

export interface CreditPackDef {
  bdt: number;
  index: string;
  label: string;
  tagline: string;
  variant: 'dark' | 'white' | 'jade';
  features: string[];
}

export const CREDIT_PACKS_BDT: CreditPackDef[] = [
  {
    bdt: 100,
    index: '01',
    label: 'Starter',
    tagline: 'Try video & image models',
    variant: 'dark',
    features: [
      'One-time prepaid BDT top-up',
      'Enabled video & image models',
      'Credits never expire',
    ],
  },
  {
    bdt: 500,
    index: '02',
    label: 'Standard',
    tagline: 'Regular studio sessions',
    variant: 'white',
    features: [
      'One-time prepaid BDT top-up',
      '1080p & multi-aspect workflows',
      'Charged only on completion',
    ],
  },
  {
    bdt: 1000,
    index: '03',
    label: 'Studio',
    tagline: 'Multi-project production',
    variant: 'jade',
    features: [
      'One-time prepaid BDT top-up',
      'bKash, Nagad & Rocket checkout',
      'Full usage ledger & receipts',
    ],
  },
];

export function CreditPackCard({
  pack,
  creditsPerBdt,
  selected,
  loading,
  ctaLabel,
  onSelect,
}: {
  pack: CreditPackDef;
  creditsPerBdt: number | null;
  selected?: boolean;
  loading?: boolean;
  ctaLabel?: string;
  onSelect: () => void;
}) {
  const isWhite = pack.variant === 'white';
  const isJade = pack.variant === 'jade';

  const cardSurface = isWhite
    ? 'pack-white-card border-white text-[#0C0D10]'
    : isJade
      ? 'pack-jade-card border-[var(--accent)]/45 text-white'
      : 'bg-[var(--surface)] border-[var(--border)] text-white';

  const mutedColor = isWhite ? 'text-[#3A3E45]' : isJade ? 'text-[#B5CFC5]' : 'text-[var(--muted)]';
  const dividerCls = isWhite ? 'border-black/12' : 'border-white/10';
  const btnCls = isWhite
    ? 'bg-[#0C0D10] text-white hover:bg-[#00E59B] hover:text-[#04130D]'
    : isJade
      ? 'bg-[var(--accent)] text-[#04130D] hover:bg-[var(--accent-hover)]'
      : 'bg-[var(--raised)] text-white border border-[var(--border-strong)] hover:bg-white hover:text-[#0C0D10]';

  return (
    <div
      className={`rounded-[6px] border flex flex-col justify-between studio-transition ${cardSurface} ${
        selected ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]' : ''
      }`}
    >
      <div className="p-5 space-y-4">
        <div className={`flex items-baseline justify-between pb-3 border-b ${dividerCls}`}>
          <div>
            <h3 className="text-[20px] font-extrabold font-display uppercase tracking-tight leading-none">
              {pack.label}
            </h3>
            <p className={`text-[12px] mt-1 ${mutedColor}`}>{pack.tagline}</p>
          </div>
          <span className={`text-[12px] font-bold tabular-nums ${isJade ? 'text-[var(--accent)]' : mutedColor}`}>
            {pack.index}
          </span>
        </div>

        <div className="tabular-nums">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[36px] font-extrabold font-display leading-none">
              ৳{pack.bdt.toLocaleString('en-US')}
            </span>
            <span className={`text-[11px] uppercase tracking-wider font-semibold ${mutedColor}`}>
              prepaid
            </span>
          </div>
          {creditsPerBdt ? (
            <p className={`text-[12px] font-semibold mt-1.5 ${isJade ? 'text-[var(--accent)]' : ''}`}>
              {pack.bdt.toLocaleString('en-US')} credits
            </p>
          ) : null}
        </div>

        <ul className="space-y-2">
          {pack.features.map((feat) => (
            <li key={feat} className={`flex items-start gap-2 text-[12px] ${mutedColor}`}>
              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={2.25} aria-hidden="true" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="p-4 pt-0">
        <button
          type="button"
          disabled={loading}
          onClick={onSelect}
          className={`w-full h-11 px-4 rounded-[4px] text-[12px] font-bold uppercase tracking-wide flex items-center justify-between studio-transition cursor-pointer disabled:opacity-60 ${btnCls}`}
        >
          <span>{loading ? 'Opening checkout...' : ctaLabel || `Select ${pack.label}`}</span>
          <IconArrowRightSharp size={15} />
        </button>
      </div>
    </div>
  );
}

interface TopUpSheetProps {
  open: boolean;
  onClose: () => void;
  creditsPerBdt: number | null;
  minTopupBdt?: number;
  onRequireAuth: () => void;
  onOpenCheckout?: (amountBdt: number) => void;
}

export function TopUpSheet({
  open,
  onClose,
  creditsPerBdt,
  minTopupBdt = 50,
  onRequireAuth,
  onOpenCheckout,
}: TopUpSheetProps) {
  const { token } = useAuth();
  const [selected, setSelected] = useState<number>(500);
  const [custom, setCustom] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = custom.trim() ? Number(custom.trim()) : selected;
  const isValid = Number.isInteger(amount) && amount >= minTopupBdt && amount <= 50000;

  const handleCheckout = async (directAmount?: number) => {
    setError(null);
    const targetAmount = directAmount ?? amount;
    if (!Number.isInteger(targetAmount) || targetAmount < minTopupBdt || targetAmount > 50000) {
      setError(`Enter a whole amount between ৳${minTopupBdt} and ৳50,000.`);
      return;
    }
    if (onOpenCheckout) {
      onClose();
      onOpenCheckout(targetAmount);
      return;
    }
    if (!token) {
      onClose();
      onRequireAuth();
      return;
    }
    setLoading(true);
    try {
      const url = await createTopupCheckout(targetAmount, token);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to start checkout.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Prepaid credit packs" maxWidth="max-w-3xl">
      <div className="space-y-5">
        <p className="text-[13px] text-[var(--muted)]">
          Pay once in BDT via bKash, Nagad, or Rocket. No subscriptions or hidden renewals.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {CREDIT_PACKS_BDT.map((pack) => (
            <CreditPackCard
              key={pack.bdt}
              pack={pack}
              creditsPerBdt={creditsPerBdt}
              selected={!custom.trim() && selected === pack.bdt}
              loading={loading && selected === pack.bdt && !custom.trim()}
              ctaLabel={`Add ৳${pack.bdt.toLocaleString('en-US')}`}
              onSelect={() => {
                setCustom('');
                setSelected(pack.bdt);
                void handleCheckout(pack.bdt);
              }}
            />
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 pt-3 border-t border-[var(--border)]">
          <div className="flex-1">
            <label
              htmlFor="topup-custom-bdt"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5"
            >
              Custom amount (BDT)
            </label>
            <input
              id="topup-custom-bdt"
              type="number"
              inputMode="numeric"
              min={minTopupBdt}
              max={50000}
              step={1}
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                setError(null);
              }}
              placeholder={`${minTopupBdt} – 50,000`}
              className="w-full h-11 px-3.5 rounded-[4px] bg-[var(--rail)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[14px] text-white tabular-nums placeholder:text-[var(--subtle)]"
            />
          </div>
          <Button
            variant="accent"
            size="lg"
            className="h-11 tabular-nums"
            loading={loading && Boolean(custom.trim())}
            disabled={!isValid}
            onClick={() => handleCheckout()}
          >
            {isValid ? `Pay ৳${amount.toLocaleString('en-US')}` : 'Enter valid amount'}
          </Button>
        </div>

        {error ? (
          <div className="flex items-center gap-2 text-[13px] text-[var(--danger)]">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
