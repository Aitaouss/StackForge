export type DocSection = {
  id: string;
  title: string;
  paragraphs?: string[];
  commands?: string[];
  list?: string[];
  table?: { flag: string; description: string }[];
};

export const documentationSections: DocSection[] = [
  {
    id: "introduction",
    title: "Introduction",
    paragraphs: [
      "create-stackforge-app scaffolds a production-ready pnpm monorepo: apps/web (Next.js 16 App Router), apps/api (NestJS), packages/contracts (shared Zod types), other shared packages, Prisma, PostgreSQL or SQLite, Tailwind + shadcn/ui, JWT auth, optional Docker, and generated CI.",
      "Generated projects include pnpm scripts for stackforge doctor and info (via create-stackforge-app as a dev dependency). Run create with npx—no global install. Node.js 18+.",
    ],
  },
  {
    id: "quick-start",
    title: "Quick start",
    paragraphs: ["Interactive scaffolding:"],
    commands: ["npx create-stackforge-app@latest"],
    list: [
      "Project name and description",
      "Database: PostgreSQL or SQLite",
      "Docker support (yes/no)",
      "Automatic dependency installation with pnpm (yes/no)",
      "Default preset is dashboard (full stack); use --preset for minimal or api",
    ],
  },
  {
    id: "non-interactive",
    title: "Non-interactive mode",
    paragraphs: [
      "Use -y/--yes for defaults (PostgreSQL, Docker, auto-install, preset dashboard), or pass individual flags:",
    ],
    commands: [
      "npx create-stackforge-app@latest my-app -y",
      "npx create-stackforge-app@latest my-api -y --preset api",
      "npx create-stackforge-app@latest my-app -y --database sqlite --no-docker --no-install",
    ],
  },
  {
    id: "cli-flags",
    title: "CLI flags",
    table: [
      { flag: "-p, --preset <name>", description: "dashboard (default), minimal, or api" },
      { flag: "-d, --database <type>", description: "Database: postgresql or sqlite" },
      { flag: "--docker / --no-docker", description: "Generate or skip Docker support" },
      { flag: "--install / --no-install", description: "Install dependencies automatically or skip" },
      { flag: "-y, --yes", description: "Skip all prompts and use defaults" },
      { flag: "-c, --cwd <path>", description: "Working directory for the new project" },
    ],
  },
  {
    id: "presets",
    title: "Presets",
    paragraphs: [
      "Presets control how much is generated. Invalid preset names fail the CLI (no silent fallback).",
    ],
    list: [
      "dashboard — apps/web + apps/api with user admin, profile, settings (default)",
      "minimal — apps/web + apps/api with auth and a simple dashboard (no user CRUD UI)",
      "api — apps/api only (no Next.js app); full REST API including users module",
    ],
    commands: [
      "npx create-stackforge-app@latest my-app -y --preset minimal",
      "npx create-stackforge-app@latest my-api -y --preset api",
    ],
  },
  {
    id: "stackforge-cli",
    title: "stackforge doctor & info",
    paragraphs: [
      "From the root of a generated project. Plain npx stackforge does not work—there is no npm package named stackforge; use the scripts below (or the fallback for older scaffolds).",
    ],
    commands: ["pnpm run doctor", "pnpm run info"],
    list: [
      "doctor — Node, pnpm, manifest, apps paths, DATABASE_URL, JWT_SECRET, Docker",
      "info — StackForge version, preset, stack versions from package.json files",
    ],
  },
  {
    id: "generated-structure",
    title: "Generated project structure",
    commands: [
      `my-app/
├── apps/
│   ├── api/          # NestJS
│   └── web/          # Next.js (omitted for --preset api)
├── packages/
│   ├── contracts/    # Zod schemas + shared API types
│   ├── typescript-config/
│   ├── eslint-config/
│   └── ui/           # shared stub
├── stackforge.json   # schema v2
├── docker-compose.yml
├── AGENTS.md
└── pnpm-workspace.yaml`,
    ],
    list: [
      "packages/contracts — shared Zod schemas; Nest DTOs and web types stay aligned",
      "JWT auth: register, login, /auth/me (dashboard & minimal include web auth UI)",
      "Prisma schema and migrations under apps/api",
      "Optional Prisma Studio in Docker (PostgreSQL, http://127.0.0.1:5555)",
      "Projects from 1.2.x used frontend/ and backend/ (manifest v1) — see repo docs/MIGRATION-monorepo.md",
    ],
  },
  {
    id: "requirements",
    title: "Requirements",
    paragraphs: [
      "The CLI supports Node.js 18+. Generated Next.js 16 apps require Node.js 20.9 or later. The generated Dockerfiles and CI use Node.js 22. Enable pnpm through Corepack if it is available on your system.",
    ],
    commands: ["corepack enable", "corepack prepare pnpm@9 --activate"],
  },
  {
    id: "run-local",
    title: "Run locally",
    paragraphs: [
      "pnpm install generates the Prisma client automatically. For PostgreSQL with generated Docker support, start Postgres before db:setup; skip that command for SQLite or an existing PostgreSQL server.",
      "Run pnpm dev from the project root so packages/contracts is built and watched alongside the apps.",
    ],
    commands: [
      "cd my-app && pnpm install",
      "cd my-app && docker compose up -d postgres   # PostgreSQL + generated Docker only",
      "cd my-app && pnpm run db:setup   # prisma generate + migrate (first time)",
      "cd my-app && pnpm dev",
      "cd my-app && pnpm run doctor",
    ],
  },
  {
    id: "run-docker",
    title: "Run the full Docker stack",
    paragraphs: [
      "Use this path only when Docker support was generated. Compose waits for PostgreSQL and the API container applies existing migrations before startup.",
    ],
    commands: ["cd my-app && pnpm install", "cd my-app && docker compose up --build -d"],
  },
  {
    id: "seo-launch",
    title: "Launch your app with SEO",
    paragraphs: [
      "This setup is for apps generated with the dashboard or minimal preset. You can skip it while developing locally.",
      "Before building for production, set NEXT_PUBLIC_SITE_URL to the public address of your app. Use the environment settings on your hosting platform, or apps/web/.env.local if you build locally. For Docker Compose, use the generated project's root .env file.",
      "Without this setting, the generated app asks search engines to skip indexing. Sign-in, registration, and dashboard pages stay excluded from indexing.",
    ],
    commands: ["NEXT_PUBLIC_SITE_URL=https://app.example.com"],
    list: [
      "Replace https://app.example.com with your own public address, including https://, then build and deploy.",
      "Open /sitemap.xml on your deployed app and check that it lists URLs on your domain. Add any new public pages to publicPaths in apps/web/src/lib/seo.ts.",
      "Verify your site in Google Search Console and submit the sitemap URL. Use URL Inspection to check whether Google has indexed your homepage.",
    ],
  },
  {
    id: "troubleshooting",
    title: "Troubleshooting",
    list: [
      "pnpm: command not found → run corepack enable and corepack prepare pnpm@9 --activate",
      "Directory already exists and is not empty → choose another project name or clear the folder",
      "Invalid --database → use postgresql or sqlite only",
      "Invalid --preset → use dashboard, minimal, or api only",
      "npx stackforge doctor fails → use pnpm run doctor from the project root, or npx --package=create-stackforge-app@latest stackforge doctor on older scaffolds",
      "API TypeScript errors about prisma.user → ensure the database is running, then run pnpm run db:setup",
    ],
  },
];
