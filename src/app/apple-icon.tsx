import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#132019",
        }}
      >
        <div
          style={{
            width: 116,
            height: 116,
            borderRadius: 58,
            border: "12px solid #22C55E",
            borderRightColor: "#EA580C",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              fontSize: 62,
              fontWeight: 800,
              color: "#F7F8F5",
              letterSpacing: "-0.06em",
            }}
          >
            J
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
