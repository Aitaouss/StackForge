import type { Metadata } from "next";

export const siteName = "StackForge";
export const siteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "https://stack-forge.aitaouss.me/",
);

export const publicPages = {
  "/": {
    title: "StackForge CLI | Next.js & NestJS App Generator",
    description:
      "Generate a Next.js and NestJS monorepo with one StackForge CLI command. Get Prisma, JWT authentication, shared Zod contracts, GitHub Actions CI, and optional Docker.",
  },
  "/docs": {
    title: "Documentation — StackForge",
    description:
      "How to use create-stackforge-app: CLI flags, generated project structure, pnpm, Docker, and troubleshooting.",
  },
  "/build": {
    title: "Build your command — StackForge",
    description:
      "Configure create-stackforge-app options and copy a ready-to-run npx or pnpm dlx command for your stack.",
  },
  "/contributing": {
    title: "Contributing — StackForge",
    description: "How to develop the create-stackforge-app CLI and the StackForge landing site.",
  },
} as const;

export function pageMetadata(path: keyof typeof publicPages): Metadata {
  const { title, description } = publicPages[path];
  const url = new URL(path, siteUrl);
  const image = new URL("/opengraph-image", siteUrl);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName,
      locale: "en_US",
      type: "website",
      images: [{ url: image, width: 1200, height: 630, alt: "StackForge — create-stackforge-app" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
