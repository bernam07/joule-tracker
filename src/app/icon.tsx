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
          background: "radial-gradient(circle at 22% 18%, #182C22 0%, #0D1612 58%, #080C0A 100%)",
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
          <circle cx="32" cy="32" r="22.5" stroke="#1C2A23" strokeWidth="4.2" />
          <path
            d="M 47.9 47.9 A 22.5 22.5 0 1 1 26.2 10.3"
            stroke="#22C55E"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M 37.8 10.3 A 22.5 22.5 0 0 1 53.7 37.8"
            stroke="#FB923C"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M 38 20.5 V 36.2 A 6.5 6.5 0 0 1 25 36.2"
            stroke="#F4F7F5"
            strokeWidth="4.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 26.2 18.8 L 27.5 22 L 30.7 23.3 L 27.5 24.6 L 26.2 27.8 L 24.9 24.6 L 21.7 23.3 L 24.9 22 Z"
            fill="#4ADE80"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}
