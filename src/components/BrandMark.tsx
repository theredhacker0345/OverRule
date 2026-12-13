import { useId } from "react";

interface BrandMarkProps {
  className?: string;
  title?: string;
}

/**
 * The Overrule mark: an arrow driven up through the payer's ruling line.
 * The line is deliberately split, and its left half drained of colour,
 * because that ruling is the thing this product overturns.
 */
export function BrandMark({ className = "h-9 w-9", title = "Overrule" }: BrandMarkProps) {
  // Sanitised so the fragment reference stays valid when rendered more than once.
  const gradientId = `overrule-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={title}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#241E16" />
          <stop offset="1" stopColor="#3E3327" />
        </linearGradient>
      </defs>

      <rect width="64" height="64" rx="15" fill={`url(#${gradientId})`} />

      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 46h14" stroke="#F7F1E6" strokeOpacity={0.45} strokeWidth={4.5} />
        <path d="M34 46h14" stroke="#C2703F" strokeWidth={4.5} />
        <path d="M32 42V19" stroke="#F7F1E6" strokeWidth={5} />
        <path d="M22 29 32 19l10 10" stroke="#F7F1E6" strokeWidth={5} />
      </g>
    </svg>
  );
}
