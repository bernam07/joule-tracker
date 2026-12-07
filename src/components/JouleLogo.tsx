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
  const vitalId = `joule-vital-${uid}`;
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
        <radialGradient id={bgId} cx="0.22" cy="0.18" r="0.95">
          <stop offset="0%" stopColor="#172820" />
          <stop offset="55%" stopColor="#0E1713" />
          <stop offset="100%" stopColor="#090E0C" />
        </radialGradient>
        <linearGradient id={vitalId} x1="10" y1="54" x2="34" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#4ADE80" />
        </linearGradient>
        <linearGradient id={burnId} x1="38" y1="9" x2="55" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDBA74" />
          <stop offset="100%" stopColor="#F97316" />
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
            stroke="#263930"
            strokeWidth="1.5"
          />
        </>
      )}

      {/* Subtle equilibrium base ring */}
      <circle
        cx="32"
        cy="32"
        r="22.5"
        stroke="#1C2A23"
        strokeWidth="4.2"
      />

      {/* Vital intake emerald arc */}
      <path
        d="M 47.9 47.9 A 22.5 22.5 0 1 1 26.2 10.3"
        stroke={`url(#${vitalId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Helio active-burn ember arc */}
      <path
        d="M 37.8 10.3 A 22.5 22.5 0 0 1 53.7 37.8"
        stroke={`url(#${burnId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Geometric J monogram */}
      <path
        d="M 38 20.5 V 36.2 A 6.5 6.5 0 0 1 25 36.2"
        stroke="#F4F7F5"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Joule energy spark */}
      <path
        d="M 26.2 18.8 L 27.5 22 L 30.7 23.3 L 27.5 24.6 L 26.2 27.8 L 24.9 24.6 L 21.7 23.3 L 24.9 22 Z"
        fill="#4ADE80"
      />
    </svg>
  );
}
