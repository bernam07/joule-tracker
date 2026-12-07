import { useId } from "react";

interface JouleLogoProps {
  size?: number;
  withTile?: boolean;
  className?: string;
}

export function JouleLogo({
  size = 40,
  withTile = true,
  className,
}: JouleLogoProps) {
  const uid = useId().replace(/:/g, "");
  const intakeId = `joule-intake-${uid}`;
  const burnId = `joule-burn-${uid}`;
  const bgId = `joule-bg-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id={bgId} cx="0.24" cy="0.18" r="0.95">
          <stop offset="0%" stopColor="#1E222B" />
          <stop offset="58%" stopColor="#13151A" />
          <stop offset="100%" stopColor="#0B0C0E" />
        </radialGradient>
        <linearGradient id={intakeId} x1="10" y1="54" x2="34" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={burnId} x1="38" y1="9" x2="55" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {withTile && (
        <>
          <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
          <rect
            x="0.75"
            y="0.75"
            width="62.5"
            height="62.5"
            rx="15.25"
            stroke="#282D37"
            strokeWidth="1.5"
          />
        </>
      )}

      <circle cx="32" cy="32" r="22.5" stroke="#1E222A" strokeWidth="4.2" />

      {/* Intake equilibrium arc (cerulean) */}
      <path
        d="M 47.9 47.9 A 22.5 22.5 0 1 1 26.2 10.3"
        stroke={`url(#${intakeId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Thermal burn arc (amber) */}
      <path
        d="M 37.8 10.3 A 22.5 22.5 0 0 1 53.7 37.8"
        stroke={`url(#${burnId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Geometric J monogram */}
      <path
        d="M 38 20.5 V 36.2 A 6.5 6.5 0 0 1 25 36.2"
        stroke="#F3F4F6"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Thermal spark */}
      <path
        d="M 26.2 18.8 L 27.5 22 L 30.7 23.3 L 27.5 24.6 L 26.2 27.8 L 24.9 24.6 L 21.7 23.3 L 24.9 22 Z"
        fill="#F59E0B"
      />
    </svg>
  );
}
