import React from 'react';
import type { MfsId } from '../types/studio';

export function BkashEmblem({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="8" fill="#E2136E" />
      <path d="M18.6 8.2L10.8 18.4L17.4 20.6L18.6 8.2Z" fill="#FFFFFF" />
      <path d="M19.8 10.6L18.8 20.2L26.2 16.4L19.8 10.6Z" fill="#F9B5D2" />
      <path d="M17.4 21.8L11.6 19.9L14.2 27.6L17.4 21.8Z" fill="#F9B5D2" />
      <path d="M18.6 21.6L15.4 27.8L25.4 18.1L18.6 21.6Z" fill="#FFFFFF" />
    </svg>
  );
}

export function NagadEmblem({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nagad-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F7941D" />
          <stop offset="100%" stopColor="#E02A26" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="8" fill="url(#nagad-grad)" />
      <circle cx="18" cy="18" r="9.2" fill="#FFFFFF" fillOpacity="0.18" />
      <path
        d="M11.6 21.8C12.8 16.2 17.8 12.1 23.6 11.4C22.4 17.4 17.5 21.6 11.6 21.8Z"
        fill="#FFFFFF"
      />
      <path
        d="M16.2 24.4C18.8 20.6 21.8 17.8 25.1 15.8C24.8 20.2 21.2 24.2 16.2 24.4Z"
        fill="#FFE3B3"
      />
    </svg>
  );
}

export function RocketEmblem({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="8" fill="#7A2B84" />
      <path
        d="M24.8 11.2C20.2 11.8 15.6 15.2 12.6 20.2L15.8 23.4C20.8 20.4 24.2 15.8 24.8 11.2Z"
        fill="#FFFFFF"
      />
      <circle cx="19.5" cy="16.5" r="1.8" fill="#7A2B84" />
      <path d="M11.5 21.3L10.2 25.8L14.7 24.5L11.5 21.3Z" fill="#E3BBE8" />
    </svg>
  );
}

export function MfsEmblem({ id, size = 28, className = '' }: { id: MfsId; size?: number; className?: string }) {
  if (id === 'BKASH') return <BkashEmblem size={size} className={className} />;
  if (id === 'NAGAD') return <NagadEmblem size={size} className={className} />;
  return <RocketEmblem size={size} className={className} />;
}

export function RocketPhoneIllustration({ amountBdt, number, step }: { amountBdt: number; number: string; step: 'send' | 'trx' }) {
  return (
    <div className="w-full h-full bg-[#F6EEF8] flex items-center justify-center p-6">
      <div className="w-[196px] rounded-[26px] bg-[#1F1724] p-[7px] shadow-[0_18px_40px_rgba(68,21,74,0.22)]">
        <div className="rounded-[20px] bg-white overflow-hidden">
          <div className="h-5 bg-[#7A2B84] flex items-center justify-center">
            <div className="w-10 h-1.5 rounded-full bg-white/30" />
          </div>
          {step === 'send' ? (
            <div className="p-3.5 space-y-2.5 text-[#1E1422]">
              <div className="flex items-center gap-2">
                <RocketEmblem size={22} />
                <span className="text-[12px] font-bold">Send Money</span>
              </div>
              <div className="rounded-[8px] border border-[#E5D2EA] bg-[#FAF6FB] px-2.5 py-2">
                <p className="text-[9px] text-[#7A5B82]">Account Number</p>
                <p className="text-[11px] font-mono font-bold tabular-nums">{number}</p>
              </div>
              <div className="rounded-[8px] border border-[#E5D2EA] bg-[#FAF6FB] px-2.5 py-2">
                <p className="text-[9px] text-[#7A5B82]">Amount (BDT)</p>
                <p className="text-[13px] font-bold tabular-nums">৳{amountBdt.toLocaleString('en-US')}</p>
              </div>
              <div className="h-7 rounded-[6px] bg-[#7A2B84] text-white text-[10px] font-bold flex items-center justify-center">
                Continue
              </div>
            </div>
          ) : (
            <div className="p-3.5 space-y-2.5 text-[#1E1422]">
              <div className="flex items-center gap-2 text-[#0D8A5A]">
                <span className="w-5 h-5 rounded-full bg-[#E5F7F0] text-[11px] font-bold flex items-center justify-center">
                  ✓
                </span>
                <span className="text-[11px] font-bold">Payment Sent</span>
              </div>
              <div className="rounded-[8px] border-2 border-[#7A2B84]/50 bg-[#F7EFFA] px-2.5 py-2">
                <p className="text-[9px] font-semibold text-[#7A2B84]">Txn ID (Copy this)</p>
                <p className="text-[12px] font-mono font-bold tracking-wider">RK82M91P04</p>
              </div>
              <div className="flex justify-between text-[10px] text-[#6B5A70] pt-1 border-t border-[#EFE5F2] tabular-nums">
                <span>Amount</span>
                <span className="font-bold text-[#1E1422]">৳{amountBdt.toLocaleString('en-US')}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
