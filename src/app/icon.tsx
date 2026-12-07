import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background:
            "radial-gradient(circle at 24% 18%, #1E222B 0%, #121419 58%, #0B0C0E 100%)",
          borderRadius: 118,
        }}
      >
        <svg
          width="424"
          height="424"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="32" cy="32" r="22.5" stroke="#1E222A" strokeWidth="4.2" />
          <path
            d="M 47.9 47.9 A 22.5 22.5 0 1 1 26.2 10.3"
            stroke="#38BDF8"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M 37.8 10.3 A 22.5 22.5 0 0 1 53.7 37.8"
            stroke="#F59E0B"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M 38 20.5 V 36.2 A 6.5 6.5 0 0 1 25 36.2"
            stroke="#F3F4F6"
            strokeWidth="4.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 26.2 18.8 L 27.5 22 L 30.7 23.3 L 27.5 24.6 L 26.2 27.8 L 24.9 24.6 L 21.7 23.3 L 24.9 22 Z"
            fill="#F59E0B"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}
