import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  Smartphone,
} from 'lucide-react';
import bkashSendImg from '../assets/images/bkash_send_guide_1798436299763.jpg';
import bkashTrxImg from '../assets/images/bkash_trxid_guide_1798436304370.jpg';
import nagadSendImg from '../assets/images/nagad_send_guide_1798436304167.jpg';
import nagadTrxImg from '../assets/images/nagad_trxid_guide_1798436303587.jpg';
import { MfsEmblem, RocketPhoneIllustration } from '../components/MfsIcons';
import { IconArrowRightSharp, IconBrandMark } from '../components/StudioIcons';
import {
  ApiError,
  createTopupCheckout,
  createTopupOrder,
  fetchTopupMethods,
  formatCreditNumber,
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

interface CheckoutViewProps {
  initialAmount?: number | null;
  wallet: WalletData | null;
  creditsPerBdt: number | null;
  onRefreshWallet: () => void;
  onBack: () => void;
  onGoStudio: () => void;
  onRequireAuth: (note?: string) => void;
}

type Lang = 'en' | 'bn';
type VerifyMode = 'trxid' | 'phone';
type GuideStep = 'send' | 'trx';

interface BrandPalette {
  bar: string;
  primary: string;
  primaryHover: string;
  tint: string;
  border: string;
  text: string;
  sampleTrx: string;
  senderName: string;
}

const BRAND_THEME: Record<MfsId, BrandPalette> = {
  BKASH: {
    bar: 'bg-[#E2136E]',
    primary: 'bg-[#E2136E] hover:bg-[#C60F60] text-white',
    primaryHover: '#C60F60',
    tint: 'bg-[#FDF2F7]',
    border: 'border-[#F3C6DA]',
    text: 'text-[#B80D58]',
    sampleTrx: 'DE23P0YC09',
    senderName: 'bKash',
  },
  NAGAD: {
    bar: 'bg-gradient-to-r from-[#E02A26] to-[#F7941D]',
    primary: 'bg-[#D62820] hover:bg-[#B92019] text-white',
    primaryHover: '#B92019',
    tint: 'bg-[#FFF6EE]',
    border: 'border-[#F7D3B5]',
    text: 'text-[#B8221B]',
    sampleTrx: '72A9K1P0Q4',
    senderName: 'Nagad',
  },
  ROCKET: {
    bar: 'bg-[#7A2B84]',
    primary: 'bg-[#7A2B84] hover:bg-[#64226C] text-white',
    primaryHover: '#64226C',
    tint: 'bg-[#F6EEF8]',
    border: 'border-[#DFC6E6]',
    text: 'text-[#662070]',
    sampleTrx: 'RK82M91P04',
    senderName: 'Rocket',
  },
};

const PREVIEW_METHODS: MfsMethodConfig[] = [
  {
    id: 'BKASH',
    label: 'bKash',
    number: '017XXXXXXXX',
    account_type: 'personal',
    action: 'Send Money',
    dial_code: '*247#',
    supports_phone_verify: true,
  },
  {
    id: 'NAGAD',
    label: 'Nagad',
    number: '018XXXXXXXX',
    account_type: 'personal',
    action: 'Send Money',
    dial_code: '*167#',
    supports_phone_verify: true,
  },
];

const QUICK_AMOUNTS = [
  { bdt: 100, labelEn: 'Starter', labelBn: 'স্টার্টার' },
  { bdt: 500, labelEn: 'Standard', labelBn: 'স্ট্যান্ডার্ড' },
  { bdt: 1000, labelEn: 'Studio', labelBn: 'স্টুডিও' },
];

const ACTION_BN: Record<MfsMethodConfig['action'], string> = {
  'Send Money': 'সেন্ড মানি',
  Payment: 'পেমেন্ট',
  'Cash Out': 'ক্যাশ আউট',
};

const ACCOUNT_TYPE_BN: Record<MfsMethodConfig['account_type'], string> = {
  personal: 'পার্সোনাল',
  merchant: 'মার্চেন্ট',
  agent: 'এজেন্ট',
};

const WALLET_BN: Record<MfsId, string> = {
  BKASH: 'বিকাশ',
  NAGAD: 'নগদ',
  ROCKET: 'রকেট',
};

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shortOrderRef(id: string): string {
  return id.length > 13 ? `${id.slice(0, 8).toUpperCase()}-${id.slice(-4).toUpperCase()}` : id.toUpperCase();
}

export function CheckoutView({
  initialAmount,
  wallet,
  creditsPerBdt,
  onRefreshWallet,
  onBack,
  onGoStudio,
  onRequireAuth,
}: CheckoutViewProps) {
  const { token } = useAuth();
  const [lang, setLang] = useState<Lang>('en');

  // Server method discovery
  const [methodsInfo, setMethodsInfo] = useState<TopupMethodsResponse | null>(null);
  const [methodsLoading, setMethodsLoading] = useState(true);

  // Order & amount step
  const [selectedAmount, setSelectedAmount] = useState<number>(
    initialAmount && initialAmount >= 50 && initialAmount <= 50000 ? initialAmount : 500,
  );
  const [customInput, setCustomInput] = useState<string>('');
  const [order, setOrder] = useState<TopupOrderResponse | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);

  // Active wallet & verification state
  const [selectedMfs, setSelectedMfs] = useState<MfsId>('BKASH');
  const [verifyMode, setVerifyMode] = useState<VerifyMode>('trxid');
  const [trxInput, setTrxInput] = useState('');
  const [senderInput, setSenderInput] = useState('');
  const [guideStep, setGuideStep] = useState<GuideStep>('send');
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  // Verification / Hosted / Receipt states
  const [verifying, setVerifying] = useState(false);
  const [hostedBusy, setHostedBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<TopupVerifyResponse | null>(null);

  // Countdown timer for active pending order
  const [remainingSec, setRemainingSec] = useState<number>(3600);

  const effectiveCreditsPerBdt = methodsInfo?.credits_per_bdt ?? wallet?.credits_per_bdt ?? creditsPerBdt ?? 1000;
  const minTopup = methodsInfo?.min_topup_bdt ?? 50;
  const maxTopup = methodsInfo?.max_topup_bdt ?? 50000;

  useEffect(() => {
    const ctrl = new AbortController();
    setMethodsLoading(true);
    fetchTopupMethods(ctrl.signal)
      .then((res) => {
        setMethodsInfo(res);
        if (res.methods.length > 0) {
          setSelectedMfs(res.methods[0].id);
        }
        // In live preview when backend MFS env vars aren't configured yet, open interactive gateway preview directly
        if (!res.direct_verify_available) {
          setPreviewMode(true);
        }
      })
      .catch(() => {
        setMethodsInfo(null);
        setPreviewMode(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setMethodsLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  // Auto-start real order if navigated with an initialAmount AND signed in AND configured
  useEffect(() => {
    if (!initialAmount || !token || !methodsInfo?.direct_verify_available || order || receipt) return;
    if (!Number.isInteger(initialAmount) || initialAmount < minTopup || initialAmount > maxTopup) return;
    let cancelled = false;
    setCreatingOrder(true);
    setError(null);
    createTopupOrder(initialAmount, token)
      .then((created) => {
        if (cancelled) return;
        setOrder(created);
        setPreviewMode(false);
        setRemainingSec(created.expires_in_seconds || 3600);
        if (created.methods.length > 0) {
          setSelectedMfs(created.methods[0].id);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Unable to create order.');
      })
      .finally(() => {
        if (!cancelled) setCreatingOrder(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialAmount, maxTopup, methodsInfo?.direct_verify_available, minTopup, order, receipt, token]);

  useEffect(() => {
    if (!order || receipt) return;
    const timer = window.setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [order, receipt]);

  const activeMethods: MfsMethodConfig[] = useMemo(() => {
    if (order?.methods?.length) return order.methods;
    if (methodsInfo?.methods?.length) return methodsInfo.methods;
    return PREVIEW_METHODS;
  }, [methodsInfo?.methods, order?.methods]);

  const activeMethod: MfsMethodConfig = useMemo(() => {
    return activeMethods.find((m) => m.id === selectedMfs) || activeMethods[0];
  }, [activeMethods, selectedMfs]);

  const theme = BRAND_THEME[activeMethod.id];

  // Lock Rocket strictly to TrxID mode per VerifyTaka specification
  useEffect(() => {
    if (!activeMethod.supports_phone_verify && verifyMode === 'phone') {
      setVerifyMode('trxid');
    }
  }, [activeMethod.supports_phone_verify, verifyMode]);

  const parsedCustom = customInput.trim() ? Number(customInput.trim()) : null;
  const activeAmount = order ? order.amount_bdt : parsedCustom !== null ? parsedCustom : selectedAmount;
  const amountValid = Number.isInteger(activeAmount) && activeAmount >= minTopup && activeAmount <= maxTopup;
  const displayCredits = order ? order.credit : amountValid ? activeAmount * effectiveCreditsPerBdt : 0;

  const isLiveConfigured = Boolean(methodsInfo?.direct_verify_available);
  const showingGateway = Boolean(order) || previewMode;

  const copyText = useCallback((key: string, value: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
      })
      .catch(() => {});
  }, []);

  const handleCreateOrder = async () => {
    setError(null);
    if (!amountValid) {
      setError(
        lang === 'bn'
          ? `অনুগ্রহ করে ৳${minTopup} থেকে ৳${maxTopup.toLocaleString('en-US')} এর মধ্যে পূর্ণ সংখ্যা দিন।`
          : `Enter a whole amount between ৳${minTopup} and ৳${maxTopup.toLocaleString('en-US')}.`,
      );
      return;
    }
    if (!isLiveConfigured) {
      setPreviewMode(true);
      return;
    }
    if (!token) {
      onRequireAuth(lang === 'bn' ? 'ক্রেডিট কিনতে আগে সাইন ইন করুন।' : 'Sign in to continue to payment.');
      return;
    }
    setCreatingOrder(true);
    try {
      const created = await createTopupOrder(activeAmount, token);
      setOrder(created);
      setPreviewMode(false);
      setRemainingSec(created.expires_in_seconds || 3600);
      if (created.methods.length > 0 && !created.methods.some((m) => m.id === selectedMfs)) {
        setSelectedMfs(created.methods[0].id);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : lang === 'bn'
            ? 'অর্ডার তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Unable to create order. Please try again.',
      );
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isLiveConfigured) {
      setError(
        lang === 'bn'
          ? 'লাইভ পেমেন্ট যাচাই চালু করতে আপনার সার্ভারে BKASH_NUMBER, NAGAD_NUMBER এবং VT_SECRET_KEY সেট করুন।'
          : 'Live verification is disabled in preview until BKASH_NUMBER, NAGAD_NUMBER, and VT_SECRET_KEY are set on your server.',
      );
      return;
    }

    if (!token) {
      onRequireAuth(lang === 'bn' ? 'পেমেন্ট যাচাই করতে সাইন ইন করুন।' : 'Sign in to verify your payment.');
      return;
    }

    if (!order) {
      await handleCreateOrder();
      return;
    }

    const cleanTrx = trxInput.trim().toUpperCase();
    const cleanSender = senderInput.replace(/\s|-/g, '').trim();

    if (verifyMode === 'trxid') {
      if (!/^[A-Za-z0-9-]{4,40}$/.test(cleanTrx)) {
        setError(
          lang === 'bn'
            ? 'সঠিক Transaction ID (TrxID) লিখুন (যেমন DE23P0YC09)।'
            : 'Enter a valid Transaction ID (letters and numbers, e.g. DE23P0YC09).',
        );
        return;
      }
    } else {
      if (!/^01[3-9]\d{8}$/.test(cleanSender)) {
        setError(
          lang === 'bn'
            ? '১১ ডিজিটের সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।'
            : 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).',
        );
        return;
      }
    }

    setVerifying(true);
    try {
      const res = await verifyTopupPayment(
        verifyMode === 'trxid'
          ? { order_id: order.order_id, mfs_type: activeMethod.id, txn_id: cleanTrx }
          : { order_id: order.order_id, mfs_type: activeMethod.id, sender: cleanSender },
        token,
      );
      setReceipt(res);
      onRefreshWallet();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : lang === 'bn'
            ? 'পেমেন্ট যাচাই করা যায়নি। তথ্য মিলিয়ে আবার চেষ্টা করুন।'
            : 'Could not verify payment. Double-check your details and try again.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleHostedFallback = async () => {
    setError(null);
    if (!token) {
      onRequireAuth(lang === 'bn' ? 'Hosted checkout শুরু করতে সাইন ইন করুন।' : 'Sign in to open hosted checkout.');
      return;
    }
    if (!amountValid) {
      setError(
        lang === 'bn'
          ? `অনুগ্রহ করে ৳${minTopup} থেকে ৳${maxTopup.toLocaleString('en-US')} এর মধ্যে পরিমাণ দিন।`
          : `Enter a whole amount between ৳${minTopup} and ৳${maxTopup.toLocaleString('en-US')}.`,
      );
      return;
    }
    setHostedBusy(true);
    try {
      const url = await createTopupCheckout(activeAmount, token);
      window.location.href = url;
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : lang === 'bn'
            ? 'Hosted checkout খোলা যায়নি।'
            : 'Unable to open hosted checkout right now.',
      );
    } finally {
      setHostedBusy(false);
    }
  };

  const activeGuideImage =
    activeMethod.id === 'BKASH'
      ? guideStep === 'send'
        ? bkashSendImg
        : bkashTrxImg
      : activeMethod.id === 'NAGAD'
        ? guideStep === 'send'
          ? nagadSendImg
          : nagadTrxImg
        : null;

  const imgKey = `${activeMethod.id}_${guideStep}`;
  const walletName = lang === 'bn' ? WALLET_BN[activeMethod.id] : activeMethod.label;
  const actionText = lang === 'bn' ? ACTION_BN[activeMethod.action] : activeMethod.action;
  const accountTypeText = lang === 'bn' ? ACCOUNT_TYPE_BN[activeMethod.account_type] : activeMethod.account_type;

  const steps = useMemo(() => {
    if (lang === 'bn') {
      return [
        {
          n: '01',
          title: `${walletName} অ্যাপ খুলুন অথবা ${activeMethod.dial_code} ডায়াল করুন`,
          desc: 'আপনার মোবাইল থেকে মেনু চালু করে লেনদেনের অপশনে যান।',
        },
        {
          n: '02',
          title: `“${actionText}” বেছে নিয়ে নম্বরটি বসান`,
          desc: `${activeMethod.number} (${accountTypeText}) নম্বরটি কপি করে পেস্ট করুন।`,
        },
        {
          n: '03',
          title: `ঠিক ৳${(amountValid ? activeAmount : 500).toLocaleString('en-US')} পাঠান`,
          desc: 'নিজের অ্যাপে PIN দিয়ে পেমেন্ট সম্পন্ন করুন।',
        },
        {
          n: '04',
          title:
            verifyMode === 'trxid'
              ? 'SMS বা রিসিট থেকে TrxID কপি করে যাচাই করুন'
              : 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি দিয়ে যাচাই করুন',
          desc:
            verifyMode === 'trxid'
              ? 'যাচাই সফল হলেই সাথে সাথে ওয়ালেটে ক্রেডিট যোগ হয়ে যাবে।'
              : 'গত ২৪ ঘণ্টার অব্যবহৃত পেমেন্ট স্বয়ংক্রিয়ভাবে মিলিয়ে নেওয়া হবে।',
        },
      ];
    }
    return [
      {
        n: '01',
        title: `Open ${activeMethod.label} app or dial ${activeMethod.dial_code}`,
        desc: 'Launch your mobile wallet to start the transfer.',
      },
      {
        n: '02',
        title: `Select “${activeMethod.action}” and enter our number`,
        desc: `Paste ${activeMethod.number} (${activeMethod.account_type} account).`,
      },
      {
        n: '03',
        title: `Send exact amount ৳${(amountValid ? activeAmount : 500).toLocaleString('en-US')}`,
        desc: `Confirm the transfer with your PIN inside the ${activeMethod.label} app.`,
      },
      {
        n: '04',
        title:
          verifyMode === 'trxid'
            ? 'Copy the TrxID from SMS & verify on the left'
            : 'Enter your sender number & verify on the left',
        desc:
          verifyMode === 'trxid'
            ? 'Credits are added to your studio balance immediately on match.'
            : 'Unused payments from the last 24 hours are matched automatically.',
      },
    ];
  }, [
    accountTypeText,
    actionText,
    activeAmount,
    activeMethod.account_type,
    activeMethod.action,
    activeMethod.dial_code,
    activeMethod.label,
    activeMethod.number,
    amountValid,
    lang,
    verifyMode,
    walletName,
  ]);

  return (
    <div className="flex-1 arch-grid-bg px-4 py-6 md:px-6 md:py-10">
      <div className="max-w-[1000px] mx-auto w-full space-y-4">
        {/* Top Context Row */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 h-9 px-3 rounded-[4px] text-[13px] font-medium text-[var(--muted)] hover:text-white hover:bg-white/[0.05] studio-transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{lang === 'bn' ? 'ওয়ালেটে ফিরুন' : 'Back to Wallet'}</span>
          </button>

          <div
            className="inline-flex items-center p-0.5 rounded-[4px] bg-[var(--surface)] border border-[var(--border)]"
            role="group"
            aria-label="Checkout language"
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`h-8 px-3 text-[12px] font-semibold rounded-[3px] studio-transition cursor-pointer whitespace-nowrap shrink-0 ${
                lang === 'en' ? 'bg-white text-[#0C0D10]' : 'text-[var(--muted)] hover:text-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('bn')}
              className={`h-8 px-3 text-[12px] font-semibold rounded-[3px] studio-transition cursor-pointer whitespace-nowrap shrink-0 ${
                lang === 'bn' ? 'bg-white text-[#0C0D10]' : 'text-[var(--muted)] hover:text-white'
              }`}
            >
              বাংলা
            </button>
          </div>
        </div>

        {/* Main Official-Style Gateway Card (Single-elevation white sheet inside dark studio canvas) */}
        <div className="rounded-[10px] bg-white text-[#12151C] overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.65)] border border-white/20">
          {/* Dynamic Brand Accent Top Bar */}
          <div
            className={`h-[5px] w-full transition-colors duration-200 ${receipt ? 'bg-[#00A870]' : theme.bar}`}
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_390px] items-stretch">
            {/* LEFT COLUMN: Merchant Header + Selector + Transfer Details + Verification Form */}
            <div className="p-6 md:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-6">
                {/* Merchant & Order Amount Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E5E8EF]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-[8px] bg-[#0C0D10] text-white flex items-center justify-center shrink-0">
                      <IconBrandMark size={22} />
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-[19px] font-extrabold font-display tracking-tight text-[#0C0D10] leading-tight">
                        {lang === 'bn' ? 'boooqd ক্রেডিট চেকআউট' : 'boooqd Credit Checkout'}
                      </h1>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#5B6472] mt-0.5">
                        {order ? (
                          <>
                            <span className="font-mono tabular-nums">#{shortOrderRef(order.order_id)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                              {formatCountdown(remainingSec)}
                            </span>
                          </>
                        ) : (
                          <>
                            <span>{lang === 'bn' ? 'এককালীন প্রিপেইড টপ-আপ' : 'One-time prepaid top-up'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{lang === 'bn' ? 'কোনো সাবস্ক্রিপশন নেই' : 'No subscription'}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right tabular-nums shrink-0">
                    <p className="text-[30px] leading-none font-extrabold font-display text-[#0C0D10]">
                      ৳{amountValid ? activeAmount.toLocaleString('en-US') : '—'}
                    </p>
                    <p className="text-[12px] font-medium text-[#5B6472] mt-1">
                      {amountValid
                        ? `${formatCreditNumber(displayCredits, effectiveCreditsPerBdt, 'balance')} credits`
                        : `${minTopup} – ${maxTopup.toLocaleString('en-US')} BDT`}
                    </p>
                  </div>
                </div>

                {/* Honest Preview Banner when server env keys are not yet configured */}
                {!methodsLoading && !isLiveConfigured && !receipt ? (
                  <div className="rounded-[6px] border border-[#E5E8EF] bg-[#F7F8FB] px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] text-[#454E5C]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#7A5AF8]" strokeWidth={1.9} aria-hidden="true" />
                    <span>
                      {lang === 'bn'
                        ? 'এটি ডিজাইন প্রিভিউ মোড। লাইভ পেমেন্ট নিতে সার্ভারে BKASH_NUMBER, NAGAD_NUMBER ও VT_SECRET_KEY সেট করুন।'
                        : 'Preview mode — configure BKASH_NUMBER, NAGAD_NUMBER, and VT_SECRET_KEY on the Worker to accept live payments.'}
                    </span>
                  </div>
                ) : null}

                {/* RECEIPT STATE */}
                {receipt ? (
                  <div className="space-y-6 py-2">
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-full bg-[#E5F7F0] text-[#059669] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-6 h-6" strokeWidth={2} aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="text-[20px] font-extrabold font-display text-[#0C0D10]">
                          {lang === 'bn' ? 'পেমেন্ট সফলভাবে যাচাই হয়েছে' : 'Payment verified & credited'}
                        </h2>
                        <p className="text-[13px] text-[#5B6472] mt-0.5">
                          {lang === 'bn'
                            ? 'আপনার ওয়ালেটে ক্রেডিট যোগ হয়ে গেছে। এখনই ভিডিও বা ইমেজ তৈরি শুরু করতে পারেন।'
                            : 'Credits have been added to your studio wallet. You are ready to create.'}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-[8px] border border-[#E5E8EF] divide-y divide-[#ECEFF5] text-[13px]">
                      <div className="px-4 py-3 flex items-center justify-between gap-4">
                        <span className="text-[#5B6472]">{lang === 'bn' ? 'অর্ডার আইডি' : 'Order ID'}</span>
                        <span className="font-mono font-semibold text-[#0C0D10] tabular-nums">
                          #{shortOrderRef(receipt.order_id)}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-between gap-4">
                        <span className="text-[#5B6472]">{lang === 'bn' ? 'মাধ্যম' : 'Method'}</span>
                        <span className="inline-flex items-center gap-2 font-semibold text-[#0C0D10]">
                          <MfsEmblem id={receipt.mfs_type} size={18} />
                          <span>{lang === 'bn' ? WALLET_BN[receipt.mfs_type] : receipt.mfs_type}</span>
                        </span>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-between gap-4">
                        <span className="text-[#5B6472]">TrxID</span>
                        <span className="font-mono font-bold text-[#0C0D10]">{receipt.trx_id}</span>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-between gap-4 tabular-nums">
                        <span className="text-[#5B6472]">{lang === 'bn' ? 'পরিশোধিত' : 'Amount Paid'}</span>
                        <span className="font-bold text-[#0C0D10]">৳{receipt.amount_bdt.toLocaleString('en-US')}</span>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-between gap-4 tabular-nums bg-[#F3FBF7]">
                        <span className="text-[#047857] font-medium">
                          {lang === 'bn' ? 'যোগ হওয়া ক্রেডিট' : 'Credits Added'}
                        </span>
                        <span className="font-extrabold text-[#047857]">
                          +{formatCreditNumber(receipt.credits_added, effectiveCreditsPerBdt, 'balance')} cr
                        </span>
                      </div>
                      {receipt.balance !== null ? (
                        <div className="px-4 py-3 flex items-center justify-between gap-4 tabular-nums">
                          <span className="text-[#5B6472]">{lang === 'bn' ? 'নতুন ব্যালেন্স' : 'New Balance'}</span>
                          <span className="font-bold text-[#0C0D10]">
                            {formatCreditNumber(receipt.balance, effectiveCreditsPerBdt, 'balance')} cr
                          </span>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <button
                        type="button"
                        onClick={onGoStudio}
                        className="flex-1 h-12 px-5 rounded-[6px] bg-[#0C0D10] hover:bg-[#1E222B] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 studio-transition cursor-pointer whitespace-nowrap"
                      >
                        <span>{lang === 'bn' ? 'ভিডিও তৈরি শুরু করুন' : 'Start Creating'}</span>
                        <IconArrowRightSharp size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={onBack}
                        className="h-12 px-5 rounded-[6px] border border-[#D4D9E3] hover:bg-[#F5F7FA] text-[#1E232E] text-[14px] font-semibold studio-transition cursor-pointer whitespace-nowrap"
                      >
                        {lang === 'bn' ? 'ওয়ালেটে ফিরুন' : 'Return to Wallet'}
                      </button>
                    </div>
                  </div>
                ) : !showingGateway ? (
                  /* PACK SELECTION STEP */
                  <div className="space-y-5">
                    <div className="space-y-1">
                      <h2 className="text-[15px] font-bold text-[#0C0D10]">
                        {lang === 'bn' ? '১. ক্রেডিট প্যাক নির্বাচন করুন' : '1. Choose a top-up amount'}
                      </h2>
                      <p className="text-[13px] text-[#5B6472]">
                        {lang === 'bn'
                          ? 'প্যাক বেছে নিয়ে সরাসরি বিকাশ বা নগদে পেমেন্ট সম্পন্ন করুন।'
                          : 'Pick a preset pack or enter a custom BDT amount to pay with bKash or Nagad.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      {QUICK_AMOUNTS.map((pack) => {
                        const active = !customInput.trim() && selectedAmount === pack.bdt;
                        return (
                          <button
                            key={pack.bdt}
                            type="button"
                            onClick={() => {
                              setCustomInput('');
                              setSelectedAmount(pack.bdt);
                              setError(null);
                            }}
                            className={`rounded-[8px] border px-3 py-4 text-left studio-transition cursor-pointer ${
                              active
                                ? 'border-[#0C0D10] bg-[#0C0D10] text-white'
                                : 'border-[#DCE0E8] bg-white hover:border-[#9CA3AF] text-[#0C0D10]'
                            }`}
                          >
                            <p className={`text-[11px] font-semibold ${active ? 'text-[#A0AAB8]' : 'text-[#5B6472]'}`}>
                              {lang === 'bn' ? pack.labelBn : pack.labelEn}
                            </p>
                            <p className="text-[20px] font-extrabold font-display tabular-nums mt-1 leading-none">
                              ৳{pack.bdt.toLocaleString('en-US')}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-custom-bdt"
                        className="block text-[12px] font-semibold text-[#374151] mb-1.5"
                      >
                        {lang === 'bn' ? 'অথবা নিজের পরিমাণ লিখুন (BDT)' : 'Or enter a custom amount (BDT)'}
                      </label>
                      <input
                        id="checkout-custom-bdt"
                        type="number"
                        inputMode="numeric"
                        min={minTopup}
                        max={maxTopup}
                        step={1}
                        value={customInput}
                        onChange={(e) => {
                          setCustomInput(e.target.value);
                          setError(null);
                        }}
                        placeholder={`${minTopup} – ${maxTopup.toLocaleString('en-US')}`}
                        className="w-full h-12 px-4 rounded-[6px] border border-[#D4D9E3] bg-white text-[15px] font-semibold text-[#0C0D10] tabular-nums placeholder:text-[#9CA3AF] focus:border-[#0C0D10] focus:shadow-[0_0_0_3px_rgba(12,13,16,0.1)]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={creatingOrder || !amountValid}
                      onClick={() => void handleCreateOrder()}
                      className={`w-full h-12 px-5 rounded-[6px] text-[14px] font-bold inline-flex items-center justify-center gap-2 studio-transition cursor-pointer disabled:opacity-50 ${theme.primary}`}
                    >
                      <span>
                        {creatingOrder
                          ? lang === 'bn'
                            ? 'অর্ডার তৈরি হচ্ছে...'
                            : 'Creating order...'
                          : lang === 'bn'
                            ? `৳${amountValid ? activeAmount.toLocaleString('en-US') : 0} পেমেন্টে যান`
                            : `Continue to pay ৳${amountValid ? activeAmount.toLocaleString('en-US') : 0}`}
                      </span>
                      <IconArrowRightSharp size={15} />
                    </button>

                    {error ? (
                      <div className="flex items-start gap-2 text-[13px] text-[#B91C1C]">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.9} aria-hidden="true" />
                        <span>{error}</span>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  /* ACTIVE GATEWAY PAYMENT STEP */
                  <form onSubmit={(e) => void handleVerifySubmit(e)} className="space-y-5">
                    {/* Wallet Selector Tabs */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[#374151]">
                          {lang === 'bn' ? 'পেমেন্ট মাধ্যম বেছে নিন' : 'Choose mobile wallet'}
                        </span>
                        {previewMode && !order ? (
                          <div className="flex items-center gap-1.5">
                            {QUICK_AMOUNTS.map((p) => (
                              <button
                                key={p.bdt}
                                type="button"
                                onClick={() => {
                                  setCustomInput('');
                                  setSelectedAmount(p.bdt);
                                  setError(null);
                                }}
                                className={`h-7 px-2.5 rounded-[4px] text-[11px] font-bold tabular-nums studio-transition cursor-pointer ${
                                  !customInput.trim() && selectedAmount === p.bdt
                                    ? 'bg-[#0C0D10] text-white'
                                    : 'bg-[#F1F3F7] text-[#4B5563] hover:bg-[#E5E8EF]'
                                }`}
                              >
                                ৳{p.bdt}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div
                        className={`grid gap-2.5 ${activeMethods.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}
                        role="tablist"
                        aria-label="Mobile wallet"
                      >
                        {activeMethods.map((method) => {
                          const isActive = method.id === activeMethod.id;
                          const mt = BRAND_THEME[method.id];
                          return (
                            <button
                              key={method.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => {
                                setSelectedMfs(method.id);
                                setGuideStep('send');
                                setError(null);
                              }}
                              className={`h-14 px-3.5 rounded-[8px] border flex items-center gap-2.5 text-left studio-transition cursor-pointer ${
                                isActive
                                  ? `${mt.tint} ${mt.border} ring-1 ring-inset ring-current ${mt.text}`
                                  : 'bg-white border-[#DCE0E8] text-[#1F2937] hover:border-[#AEB6C4]'
                              }`}
                            >
                              <MfsEmblem id={method.id} size={28} className="shrink-0" />
                              <div className="min-w-0 leading-tight">
                                <p className="text-[14px] font-bold truncate text-[#0C0D10]">
                                  {lang === 'bn' ? WALLET_BN[method.id] : method.label}
                                </p>
                                <p className="text-[11px] text-[#5B6472] truncate">
                                  {lang === 'bn' ? ACTION_BN[method.action] : method.action}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Transfer Details Box (Exact Number + Exact Amount + Copy Buttons) */}
                    <div className={`rounded-[8px] border p-4 space-y-3 transition-colors duration-200 ${theme.tint} ${theme.border}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/[0.08]">
                        <div className="min-w-0">
                          <p className={`text-[12px] font-semibold ${theme.text}`}>
                            {lang === 'bn'
                              ? `এই ${walletName} ${accountTypeText} নম্বরে ${actionText} করুন`
                              : `${activeMethod.action} to this ${activeMethod.label} ${activeMethod.account_type} number`}
                          </p>
                          <p className="text-[22px] font-mono font-extrabold tracking-tight text-[#0C0D10] tabular-nums mt-0.5 select-all">
                            {activeMethod.number}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('number', activeMethod.number)}
                          className="h-9 px-3.5 rounded-[6px] bg-white border border-black/12 hover:border-black/25 text-[12px] font-bold text-[#0C0D10] inline-flex items-center gap-1.5 studio-transition cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {copiedKey === 'number' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" strokeWidth={2.5} aria-hidden="true" />
                              <span>{lang === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                              <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-medium text-[#5B6472]">
                            {lang === 'bn' ? 'সঠিক পরিমাণ' : 'Exact amount to send'}
                          </p>
                          <p className="text-[18px] font-extrabold font-display text-[#0C0D10] tabular-nums leading-tight">
                            ৳{activeAmount.toLocaleString('en-US')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('amount', String(activeAmount))}
                          className="h-9 px-3.5 rounded-[6px] bg-white border border-black/12 hover:border-black/25 text-[12px] font-bold text-[#0C0D10] inline-flex items-center gap-1.5 studio-transition cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {copiedKey === 'amount' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" strokeWidth={2.5} aria-hidden="true" />
                              <span>{lang === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                              <span>{lang === 'bn' ? 'পরিমাণ কপি' : 'Copy amount'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <p className="text-[12px] text-[#4B5563]">
                        {lang === 'bn'
                          ? `ডায়াল কোড ${activeMethod.dial_code} · ${accountTypeText} অ্যাকাউন্ট`
                          : `Dial ${activeMethod.dial_code} or open app · ${activeMethod.account_type} account`}
                      </p>
                    </div>

                    {/* Verify Mode Toggle + Input */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={verifyMode === 'trxid' ? 'checkout-trxid' : 'checkout-sender'}
                          className="text-[13px] font-bold text-[#0C0D10]"
                        >
                          {verifyMode === 'trxid'
                            ? lang === 'bn'
                              ? 'আপনার Transaction ID (TrxID) দিন'
                              : 'Enter Transaction ID (TrxID)'
                            : lang === 'bn'
                              ? 'যে নম্বর থেকে টাকা পাঠিয়েছেন'
                              : 'Enter sender mobile number'}
                        </label>

                        {activeMethod.supports_phone_verify ? (
                          <div
                            className="inline-flex p-0.5 rounded-[5px] bg-[#F1F3F7] border border-[#E2E6EE]"
                            role="group"
                            aria-label="Verification method"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyMode('trxid');
                                setGuideStep('trx');
                                setError(null);
                              }}
                              className={`h-7 px-2.5 text-[11px] font-semibold rounded-[4px] studio-transition cursor-pointer whitespace-nowrap shrink-0 ${
                                verifyMode === 'trxid' ? 'bg-white text-[#0C0D10] shadow-xs' : 'text-[#5B6472] hover:text-[#0C0D10]'
                              }`}
                            >
                              TrxID
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyMode('phone');
                                setGuideStep('send');
                                setError(null);
                              }}
                              className={`h-7 px-2.5 text-[11px] font-semibold rounded-[4px] studio-transition cursor-pointer whitespace-nowrap shrink-0 ${
                                verifyMode === 'phone' ? 'bg-white text-[#0C0D10] shadow-xs' : 'text-[#5B6472] hover:text-[#0C0D10]'
                              }`}
                            >
                              {lang === 'bn' ? 'ফোন নম্বর' : 'Sender Phone'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#5B6472]">
                            {lang === 'bn' ? 'রকেটে TrxID বাধ্যতামূলক' : 'TrxID required for Rocket'}
                          </span>
                        )}
                      </div>

                      {verifyMode === 'trxid' ? (
                        <input
                          id="checkout-trxid"
                          type="text"
                          autoComplete="off"
                          spellCheck={false}
                          value={trxInput}
                          onFocus={() => setGuideStep('trx')}
                          onChange={(e) => {
                            setTrxInput(e.target.value.toUpperCase());
                            setError(null);
                          }}
                          placeholder={`e.g. ${theme.sampleTrx}`}
                          className="w-full h-12 px-4 rounded-[6px] border border-[#CFD5E1] bg-white font-mono text-[15px] font-bold tracking-wider uppercase text-[#0C0D10] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9CA3AF] focus:border-[#0C0D10] focus:shadow-[0_0_0_3px_rgba(12,13,16,0.08)]"
                        />
                      ) : (
                        <input
                          id="checkout-sender"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          value={senderInput}
                          onChange={(e) => {
                            setSenderInput(e.target.value);
                            setError(null);
                          }}
                          placeholder="017XXXXXXXX"
                          className="w-full h-12 px-4 rounded-[6px] border border-[#CFD5E1] bg-white font-mono text-[15px] font-bold tracking-wide text-[#0C0D10] tabular-nums placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9CA3AF] focus:border-[#0C0D10] focus:shadow-[0_0_0_3px_rgba(12,13,16,0.08)]"
                        />
                      )}

                      <p className="text-[12px] text-[#5B6472]">
                        {verifyMode === 'trxid'
                          ? lang === 'bn'
                            ? `${walletName} অ্যাপের রিসিট অথবা কনফার্মেশন SMS-এ TrxID পাবেন।`
                            : `Find your TrxID on the ${activeMethod.label} receipt screen or confirmation SMS.`
                          : lang === 'bn'
                            ? 'গত ২৪ ঘণ্টায় এই নম্বর থেকে পাঠানো অব্যবহৃত পেমেন্ট স্বয়ংক্রিয়ভাবে মিলিয়ে নেওয়া হবে।'
                            : 'Matches unused payments received from this number in the last 24 hours.'}
                      </p>
                    </div>

                    {error ? (
                      <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 flex items-start gap-2 text-[13px] text-[#B91C1C]">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                        <span>{error}</span>
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      disabled={verifying}
                      className={`w-full h-12 px-5 rounded-[6px] text-[14px] font-bold inline-flex items-center justify-center gap-2 studio-transition cursor-pointer disabled:opacity-60 ${theme.primary}`}
                    >
                      <span>
                        {verifying
                          ? lang === 'bn'
                            ? 'পেমেন্ট যাচাই হচ্ছে...'
                            : 'Verifying payment...'
                          : lang === 'bn'
                            ? `৳${activeAmount.toLocaleString('en-US')} পেমেন্ট যাচাই করুন`
                            : `Verify ৳${activeAmount.toLocaleString('en-US')} Payment`}
                      </span>
                      <IconArrowRightSharp size={15} />
                    </button>
                  </form>
                )}
              </div>

              {/* Clean Footer Actions */}
              {!receipt ? (
                <div className="pt-4 border-t border-[#ECEFF5] flex flex-wrap items-center justify-between gap-3 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setOrder(null);
                      setPreviewMode(false);
                      setError(null);
                    }}
                    className="font-medium text-[#5B6472] hover:text-[#0C0D10] studio-transition cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'bn' ? 'পরিমাণ পরিবর্তন করুন' : 'Change amount'}
                  </button>

                  <button
                    type="button"
                    disabled={hostedBusy}
                    onClick={() => void handleHostedFallback()}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#374151] hover:text-[#0C0D10] studio-transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <span>
                      {hostedBusy
                        ? lang === 'bn'
                          ? 'খুলছে...'
                          : 'Opening...'
                        : lang === 'bn'
                          ? 'Hosted Checkout / Crypto দিয়ে পে করুন'
                          : 'Pay via Hosted Checkout / Crypto'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>

            {/* RIGHT COLUMN: Official App Visual Guide + Live Mock Receipt */}
            <aside className="bg-[#F6F7FA] border-t lg:border-t-0 lg:border-l border-[#E5E8EF] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Smartphone className={`w-4 h-4 shrink-0 ${theme.text}`} strokeWidth={1.9} aria-hidden="true" />
                    <h2 className="text-[13px] font-bold text-[#0C0D10] truncate">
                      {lang === 'bn' ? `${walletName} অ্যাপ গাইড` : `${activeMethod.label} App Guide`}
                    </h2>
                  </div>

                  {/* Interactive Illustration Step Switcher */}
                  <div className="inline-flex p-0.5 rounded-[5px] bg-[#E8EBF1]" role="group" aria-label="Guide step">
                    <button
                      type="button"
                      onClick={() => setGuideStep('send')}
                      className={`h-7 px-2.5 text-[11px] font-semibold rounded-[4px] studio-transition cursor-pointer whitespace-nowrap shrink-0 ${
                        guideStep === 'send' ? 'bg-white text-[#0C0D10] shadow-xs' : 'text-[#5B6472] hover:text-[#0C0D10]'
                      }`}
                    >
                      {lang === 'bn' ? '১. পাঠান' : '1. Send'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuideStep('trx')}
                      className={`h-7 px-2.5 text-[11px] font-semibold rounded-[4px] studio-transition cursor-pointer whitespace-nowrap shrink-0 ${
                        guideStep === 'trx' ? 'bg-white text-[#0C0D10] shadow-xs' : 'text-[#5B6472] hover:text-[#0C0D10]'
                      }`}
                    >
                      {lang === 'bn' ? '২. TrxID' : '2. TrxID'}
                    </button>
                  </div>
                </div>

                {/* Crisp 3D Isometric App Illustration Frame */}
                <div className="aspect-[4/3] rounded-[8px] overflow-hidden border border-[#E2E6EE] bg-white">
                  {activeGuideImage && !imgFailed[imgKey] ? (
                    <img
                      src={activeGuideImage}
                      alt={
                        guideStep === 'send'
                          ? `${activeMethod.label} send money screen guide`
                          : `${activeMethod.label} transaction ID receipt guide`
                      }
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed((prev) => ({ ...prev, [imgKey]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <RocketPhoneIllustration
                      amountBdt={amountValid ? activeAmount : 500}
                      number={activeMethod.number}
                      step={guideStep}
                    />
                  )}
                </div>

                {/* Live Contextual SMS Receipt Example (mirrors exact order amount & number) */}
                <div className="rounded-[8px] bg-white border border-[#E2E6EE] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#5B6472]">
                    <span className="font-semibold text-[#0C0D10]">
                      {lang === 'bn' ? `${walletName} SMS উদাহরণ` : `${activeMethod.label} SMS preview`}
                    </span>
                    <span className="tabular-nums">{lang === 'bn' ? 'এই অংশটি কপি করুন' : 'Highlight to copy'}</span>
                  </div>
                  <p className="text-[12px] leading-relaxed text-[#374151] font-mono tabular-nums">
                    {activeMethod.action} Tk {(amountValid ? activeAmount : 500).toLocaleString('en-US')}.00 to{' '}
                    <span className="font-semibold text-[#0C0D10]">{activeMethod.number}</span> successful. TrxID{' '}
                    <span className={`px-1 py-0.5 rounded-[3px] font-bold ${theme.tint} ${theme.text}`}>
                      {theme.sampleTrx}
                    </span>
                  </p>
                </div>

                {/* Numbered 4-Step Visual Checklist */}
                <ol className="space-y-3 pt-1">
                  {steps.map((s) => (
                    <li key={s.n} className="flex items-start gap-3">
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums pt-0.5 shrink-0 ${theme.text}`}
                      >
                        {s.n}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold text-[#0C0D10] leading-snug">{s.title}</p>
                        <p className="text-[11.5px] text-[#5B6472] leading-snug mt-0.5">{s.desc}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Honest PIN Safety Note */}
              <div className="pt-4 border-t border-[#E2E6EE] flex items-start gap-2 text-[11.5px] text-[#5B6472]">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#059669]" strokeWidth={2} aria-hidden="true" />
                <span>
                  {lang === 'bn'
                    ? 'এই পেজে কখনোই আপনার বিকাশ, নগদ বা রকেট পিন/ওটিপি দেবেন না। শুধু TrxID দিয়ে যাচাই করুন।'
                    : 'Never enter your bKash, Nagad, or Rocket PIN or OTP on this page. Only your TrxID is needed.'}
                </span>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
