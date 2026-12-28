import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Custom architectural miter-corner geometric icon set for boooqd.
 * Crisp square caps & subtle solid accent shapes give studio hardware clarity.
 */
export function IconBrandMark({ className = '', size = 20 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="2" stroke="currentColor" strokeWidth="1.75" />
      <path d="M7 7H14V11.5H7V7Z" fill="currentColor" />
      <path d="M7 13H17V17H7V13Z" fill="var(--accent)" />
    </svg>
  );
}

export function IconCompassGrid({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="6.5" height="6.5" stroke="currentColor" strokeWidth="1.6" />
      <rect x="11" y="2.5" width="6.5" height="6.5" stroke="currentColor" strokeWidth="1.6" />
      <rect x="2.5" y="11" width="6.5" height="6.5" stroke="currentColor" strokeWidth="1.6" />
      <rect x="11" y="11" width="6.5" height="6.5" fill="currentColor" />
    </svg>
  );
}

export function IconCinemaFrame({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="4" width="16" height="12" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8.2 7.2L13.2 10L8.2 12.8V7.2Z" fill="currentColor" />
      <path d="M2 7H4.5M15.5 7H18M2 13H4.5M15.5 13H18" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconApertureFrame({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 7V2.5H7M13 2.5H17.5V7M17.5 13V17.5H13M7 17.5H2.5V13" stroke="currentColor" strokeWidth="1.6" />
      <rect x="6.5" y="6.5" width="7" height="7" stroke="currentColor" strokeWidth="1.5" />
      <rect x="8.8" y="8.8" width="2.4" height="2.4" fill="currentColor" />
    </svg>
  );
}

export function IconArchiveVault({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 5.5H8L9.5 7.5H17.5V16.5H2.5V5.5Z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2.5 10.5H17.5" stroke="currentColor" strokeWidth="1.5" />
      <rect x="8.2" y="12.5" width="3.6" height="1.8" fill="currentColor" />
    </svg>
  );
}

export function IconCreditSlab({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="2.2" y="4.2" width="15.6" height="11.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2.2 8H17.8" stroke="currentColor" strokeWidth="1.6" />
      <rect x="5" y="11.5" width="4.5" height="2" fill="currentColor" />
      <rect x="13.2" y="11.5" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function IconArrowDiagonal({ className = '', size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 11.5L11.5 4.5M6 4.5H11.5V10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

export function IconArrowRightSharp({ className = '', size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 8H13M9 4L13 8L9 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

export function IconShutterSpark({ className = '', size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M8 1.5L9.5 6.5L14.5 8L9.5 9.5L8 14.5L6.5 9.5L1.5 8L6.5 6.5L8 1.5Z" fill="currentColor" />
    </svg>
  );
}

export function IconSlidersMatrix({ className = '', size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M2 4H14M2 8H14M2 12H14" stroke="currentColor" strokeWidth="1.4" />
      <rect x="4.5" y="2.5" width="3" height="3" fill="currentColor" />
      <rect x="9.5" y="6.5" width="3" height="3" fill="currentColor" />
      <rect x="5.5" y="10.5" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

export function IconFilmStrip({ className = '', size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect x="1.8" y="3" width="12.4" height="10" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5 3V13M11 3V13M1.8 6.3H5M1.8 9.7H5M11 6.3H14.2M11 9.7H14.2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function IconUploadTarget({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M10 13V4M6.5 7.5L10 4L13.5 7.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
      <path d="M3 13V16.5H17V13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

export function IconUserSquare({ className = '', size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="14" height="14" stroke="currentColor" strokeWidth="1.6" />
      <rect x="7.8" y="6.2" width="4.4" height="4.4" fill="currentColor" />
      <path d="M5.5 16.5V13.8C5.5 13 6.2 12.5 7 12.5H13C13.8 12.5 14.5 13 14.5 13.8V16.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function CornerBrackets({ className = '' }: { className?: string }) {
  return (
    <>
      <span
        className={`pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[var(--accent)] ${className}`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[var(--accent)] ${className}`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[var(--accent)] ${className}`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[var(--accent)] ${className}`}
        aria-hidden="true"
      />
    </>
  );
}
