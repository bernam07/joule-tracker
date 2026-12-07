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
          background: "#132019",
          borderRadius: 112,
        }}
      >
        <div
          style={{
            width: 310,
            height: 310,
            borderRadius: 155,
            border: "28px solid #22C55E",
            borderRightColor: "#EA580C",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              fontSize: 164,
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
