import React from 'react';

interface BrandLogoProps {
  className?: string;
  title?: string;
}

/** Minimal geometric aperture mark matching the monochrome studio aesthetic */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = 'h-6 w-6',
  title = 'boooqd',
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 32 32"
    fill="none"
    role="img"
    aria-label={title}
    className={className}
  >
    <rect width="32" height="32" rx="8" fill="currentColor" className="text-[var(--ink)]" />
    <path
      d="M9.5 11.25C9.5 10.2835 10.2835 9.5 11.25 9.5H17.25C19.8734 9.5 22 11.6266 22 14.25C22 15.1642 21.7417 16.018 21.2943 16.7426C22.3374 17.6143 23 18.9261 23 20.3929C23 22.9373 20.9373 25 18.3929 25H11.25C10.2835 25 9.5 24.2165 9.5 23.25V11.25Z"
      fill="var(--bg)"
      fillOpacity="0.96"
    />
    <path
      d="M14 13.5V16.25H16.5C17.2594 16.25 17.875 15.6344 17.875 14.875C17.875 14.1156 17.2594 13.5 16.5 13.5H14ZM14 18.75V21.5H17.5C18.2594 21.5 18.875 20.8844 18.875 20.125C18.875 19.3656 18.2594 18.75 17.5 18.75H14Z"
      fill="currentColor"
      className="text-[var(--ink)]"
    />
  </svg>
);
