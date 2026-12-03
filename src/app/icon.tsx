import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** App icon: a rising bar chart with a rupee coin, on the brand violet. */
export default function Icon() {
  return new ImageResponse(<Mark size={512} />, size);
}

export function Mark({ size: s }: { size: number }) {
  const u = s / 512;
  const bar = (h: number, color: string) => <div style={{ display: "flex", width: 64 * u, height: h * u, borderRadius: 14 * u, background: color }} />;
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #7c3aed, #4c1d95)" }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 26 * u, height: 260 * u }}>
        {bar(110, "#c4b5fd")}
        {bar(170, "#ddd6fe")}
        {bar(250, "#ffffff")}
      </div>
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 92 * u,
          left: 96 * u,
          width: 120 * u,
          height: 120 * u,
          borderRadius: 60 * u,
          background: "#fbbf24",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 76 * u,
          fontWeight: 800,
          color: "#78350f",
        }}
      >
        ₹
      </div>
    </div>
  );
}
