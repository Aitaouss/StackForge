import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { socialImageAlt } from "@/lib/seo";

export const alt = socialImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const wordmark = await readFile(join(process.cwd(), "public", "brand", "wordmark-dark.png"));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "#09090b",
          color: "#fafafa",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        {/* ImageResponse renders the supplied wordmark into the social image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/png;base64,${wordmark.toString("base64")}`}
          width={336}
          height={87.5}
          alt=""
          style={{ marginLeft: -20, marginBottom: 20 }}
        />
        <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -3 }}>
          <div>Scaffold once.</div>
          <div style={{ color: "#10B981" }}>Generate forever.</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 34, fontSize: 28, color: "#a1a1aa" }}>
          <div>Next.js + NestJS</div>
          <div>Full-stack CRUD generation</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
