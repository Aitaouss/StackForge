import type { Metadata } from "next";

export const siteName = "StackForge";
export const socialImageAlt = "StackForge — Scaffold once. Generate forever. Next.js + NestJS. Full-stack CRUD generation.";
export const siteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "https://stack-forge.aitaouss.me/",
);

export const publicPages = {
  "/": {
    title: "StackForge — Next.js & NestJS Full-Stack Generator",
    description:
      "Scaffold type-safe Next.js and NestJS monorepos. Generate Prisma models, CRUD APIs, Zod contracts and dashboard interfaces with one CLI.",
  },
  "/docs": {
    title: "StackForge Docs — Scaffolding, CRUD & CLI Reference",
    description:
      "Learn to scaffold projects and generate full-stack CRUD with StackForge CLI commands. Set up SQLite or PostgreSQL, authorization, and administrator accounts.",
  },
  "/build": {
    title: "Build your command — StackForge",
    description:
      "Configure create-stackforge-app options and copy a ready-to-run npx or pnpm dlx command for your stack.",
  },
  "/build/resource": {
    title: "Resource Builder — StackForge",
    description: "Build StackForge CLI commands for Prisma models, NestJS CRUD APIs, Zod contracts and optional dashboard interfaces. Configure your resource visually.",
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
      images: [{ url: image, width: 1200, height: 630, alt: socialImageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image, alt: socialImageAlt }],
    },
  };
}
