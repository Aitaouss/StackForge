export const STACK_GROUPS = [
  { name: "Frontend", tools: [
    { name: "Next.js", slug: "nextdotjs" },
    { name: "React", slug: "react" },
    { name: "Tailwind CSS", slug: "tailwindcss" },
    { name: "shadcn/ui", slug: "shadcnui" },
  ] },
  { name: "Backend & contracts", tools: [
    { name: "NestJS", slug: "nestjs" },
    { name: "Node.js", slug: "nodedotjs" },
    { name: "TypeScript", slug: "typescript" },
    { name: "Zod", slug: "zod" },
  ] },
  { name: "Data", tools: [
    { name: "Prisma", slug: "prisma" },
    { name: "PostgreSQL", slug: "postgresql" },
    { name: "SQLite", slug: "sqlite" },
  ] },
  { name: "Infrastructure & tooling", tools: [
    { name: "Docker", slug: "docker" },
    { name: "pnpm", slug: "pnpm" },
    { name: "Jest", slug: "jest" },
    { name: "ESLint", slug: "eslint" },
    { name: "GitHub Actions", slug: "githubactions" },
  ] },
] as const;

export const PRESET_DETAILS = {
  dashboard: { name: "Dashboard", description: "Next.js and NestJS with authentication UI, ADMIN-only user administration, and profile and settings pages." },
  minimal: { name: "Minimal", description: "Next.js and NestJS with sign-in, registration, and a simple dashboard." },
  api: { name: "API only", description: "NestJS with REST authentication and ADMIN-only user management, with no Next.js frontend." },
} as const;
