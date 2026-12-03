import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "StackForge — create-stackforge-app";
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
        <div
          style={{
            fontSize: 28,
            fontWeight: 600,
            color: "#6ee7b7",
            marginBottom: 16,
          }}
        >
          create-stackforge-app
        </div>
        <div style={{ fontSize: 56, fontWeight: 700, lineHeight: 1.15, maxWidth: 900 }}>
          Ship full-stack monorepos with shared contracts
        </div>
        <div style={{ fontSize: 26, marginTop: 28, color: "#a1a1aa", maxWidth: 820 }}>
          Next.js · NestJS · Prisma · Zod contracts · Docker · presets · CI
        </div>
      </div>
    ),
    { ...size },
  );
}
