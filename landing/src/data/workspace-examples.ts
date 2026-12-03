import type { Preset } from "@/lib/build-create-command";

// Excerpts from v1.6.0 scaffolds generated with PostgreSQL and Docker enabled.
export type WorkspaceFile = { path: string; source: string; excerpt?: true };

export const LOGIN_SCHEMA = `export const loginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginInputSchema>;`;

export const PRISMA_MODEL = `model User {
  id        String   @id @default(uuid())
  name      String
  email     String   @unique
  password  String
  createdAt DateTime @default(now()) @map("created_at")

  @@map("users")
}`;

const sharedFiles: WorkspaceFile[] = [
  { path: "apps/api/src/auth/dto/login.dto.ts", source: `import { createZodDto } from 'nestjs-zod';
import { loginInputSchema } from '@workbench/contracts';

export class LoginDto extends createZodDto(loginInputSchema) {}` },
  { path: "apps/api/src/health/health.controller.ts", source: `import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthService } from './health.service';

@ApiTags('health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Health check' })
  check() {
    return this.healthService.check();
  }
}` },
  { path: "apps/api/prisma/schema.prisma", source: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(uuid())
  name      String
  email     String   @unique
  password  String
  createdAt DateTime @default(now()) @map("created_at")

  @@map("users")
}` },
  { path: "packages/contracts/src/index.ts", source: `export * from './auth';
export * from './users';
export * from './common';` },
  { path: "packages/contracts/src/auth.ts", excerpt: true, source: `export const loginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginInputSchema>;` },
  { path: "packages/typescript-config/base.json", source: `{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "strict": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "esModuleInterop": true,
    "resolveJsonModule": true
  }
}` },
  { path: "packages/eslint-config/index.js", source: `/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  env: {
    node: true,
    es2021: true,
  },
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
};` },
  { path: "packages/ui/src/index.ts", source: `/**
 * Shared UI package stub — add design-system exports here as the app grows.
 */
export {};` },
  { path: ".github/workflows/ci.yml", excerpt: true, source: `    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Install
        run: pnpm install --frozen-lockfile

      - name: Prisma generate
        working-directory: apps/api
        run: pnpm exec prisma generate

      - name: Apply migrations
        working-directory: apps/api
        run: pnpm run db:deploy

      - name: Lint API
        run: pnpm --filter ./apps/api run lint


      - name: Lint web
        run: pnpm --filter ./apps/web run lint


      - name: Typecheck API
        run: pnpm --filter ./apps/api run typecheck


      - name: Typecheck web
        run: pnpm --filter ./apps/web run typecheck


      - name: Test API
        run: pnpm --filter ./apps/api run test

      - name: E2E API
        run: pnpm --filter ./apps/api run test:e2e

      - name: Build
        run: pnpm run build` },
  { path: "docker-compose.yml", excerpt: true, source: `  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
      args:
        - NEXT_PUBLIC_API_URL=http://localhost:3001
        - NEXT_PUBLIC_SITE_URL=\${NEXT_PUBLIC_SITE_URL:-}
    container_name: workbench-web
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:3001
      PORT: 3002
    ports:
      - "\${WEB_PORT:-3002}:3002"
    depends_on:
      - api` },
  { path: "pnpm-workspace.yaml", source: `packages:
  - 'apps/*'
  - 'packages/*'

minimumReleaseAge: 0` },
];

const webFiles: WorkspaceFile[] = [
  { path: "apps/web/src/services/auth.service.ts", excerpt: true, source: `export const authService = {
  async register(data: RegisterInput) {
    const response = await api.post<RegisterResponse>('/auth/register', data);
    return response.data;
  },

  async login(data: LoginInput) {
    const response = await api.post<LoginResponse>('/auth/login', data);
    return response.data;
  },` },
  { path: "apps/web/src/lib/seo.ts", excerpt: true, source: `export function pageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: \`/\${string}\`;
}): Metadata {
  const url = siteUrl ? new URL(path, siteUrl) : undefined;
  const image = siteUrl ? new URL('/opengraph-image', siteUrl) : undefined;

  return {
    title: { absolute: title },
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      title,
      description,
      url,
      siteName,
      locale: 'en_US',
      type: 'website',
      images: image ? [{ url: image, width: 1200, height: 630, alt: siteName }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description, images: image ? [image] : undefined },
  };
}` },
];

const dashboardFiles: WorkspaceFile[] = [
  { path: "apps/web/src/app/(dashboard)/dashboard/page.tsx", excerpt: true, source: `export default function DashboardPage() {
  const { user: currentUser, isLoading: authLoading } = useAuth();
  const deleteUser = useDeleteUserMutation();
  const [panel, setPanel] = useState<PanelState>({ mode: 'closed' });
  const {
    data: users = [],
    isLoading: loading,
    isError,
  } = useUsersQuery(!authLoading);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('createdAt');
  const [sortAsc, setSortAsc] = useState(false);
` },
  { path: "apps/web/src/app/(dashboard)/dashboard/profile/page.tsx", excerpt: true, source: `'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth, type AuthUser } from '@/contexts/auth-context';
import { useUpdateProfileMutation } from '@/hooks/use-profile-mutations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function ProfileForm({ user }: { user: AuthUser }) {
  const updateProfile = useUpdateProfileMutation();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile.mutate({ name, email });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">` },
];

const minimalFiles: WorkspaceFile[] = [
  { path: "apps/web/src/app/(dashboard)/dashboard/page.tsx", source: `'use client';


import { useAuth } from '@/contexts/auth-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
        <p className="text-sm text-muted-foreground">
          Your StackForge minimal app is ready — extend it with{' '}
          <code className="rounded bg-muted px-1">stackforge add</code> in a future release.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Signed in as</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="font-medium">{user?.name ?? '—'}</p>
          <p className="text-sm text-muted-foreground">{user?.email ?? '—'}</p>
        </CardContent>
      </Card>
    </div>
  );
}` },
];

const presetFiles: Record<Preset, WorkspaceFile[]> = {
  dashboard: [
    { path: "stackforge.json", source: `{
  "schemaVersion": 2,
  "stackforgeVersion": "1.6.0",
  "preset": "dashboard",
  "database": "postgresql",
  "docker": true,
  "apps": {
    "web": "apps/web",
    "api": "apps/api"
  },
  "orm": "prisma",
  "features": {
    "userAdmin": true,
    "profile": true,
    "web": true
  }
}` },
    { path: "AGENTS.md", excerpt: true, source: `# workbench — agent guide

Generated by **create-stackforge-app** v1.6.0 (preset: **dashboard**).

## Architecture

| App | Path |
|-----|------|
| Web (Next.js) | \`apps/web\` |
| API (NestJS) | \`apps/api\` |

Shared packages live under \`packages/\` (\`contracts\`, \`eslint-config\`, \`typescript-config\`, \`ui\` stub).

Project metadata: \`stackforge.json\` (schemaVersion **2**).` },
  ],
  minimal: [
    { path: "stackforge.json", source: `{
  "schemaVersion": 2,
  "stackforgeVersion": "1.6.0",
  "preset": "minimal",
  "database": "postgresql",
  "docker": true,
  "apps": {
    "web": "apps/web",
    "api": "apps/api"
  },
  "orm": "prisma",
  "features": {
    "userAdmin": false,
    "profile": false,
    "web": true
  }
}` },
    { path: "AGENTS.md", excerpt: true, source: `# workbench-minimal — agent guide

Generated by **create-stackforge-app** v1.6.0 (preset: **minimal**).

## Architecture

| App | Path |
|-----|------|
| Web (Next.js) | \`apps/web\` |
| API (NestJS) | \`apps/api\` |

Shared packages live under \`packages/\` (\`contracts\`, \`eslint-config\`, \`typescript-config\`, \`ui\` stub).

Project metadata: \`stackforge.json\` (schemaVersion **2**).` },
  ],
  api: [
    { path: "stackforge.json", source: `{
  "schemaVersion": 2,
  "stackforgeVersion": "1.6.0",
  "preset": "api",
  "database": "postgresql",
  "docker": true,
  "apps": {
    "web": null,
    "api": "apps/api"
  },
  "orm": "prisma",
  "features": {
    "userAdmin": true,
    "profile": true,
    "web": false
  }
}` },
    { path: "AGENTS.md", excerpt: true, source: `# workbench-api — agent guide

Generated by **create-stackforge-app** v1.6.0 (preset: **api**).

## Architecture

| App | Path |
|-----|------|
| Web (Next.js) | \`(not included — API preset)\` |
| API (NestJS) | \`apps/api\` |

Shared packages live under \`packages/\` (\`contracts\`, \`eslint-config\`, \`typescript-config\`, \`ui\` stub).

Project metadata: \`stackforge.json\` (schemaVersion **2**).` },
    { path: "docker-compose.yml", excerpt: true, source: `  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    container_name: workbench-api-api` },
    { path: ".github/workflows/ci.yml", excerpt: true, source: `    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Install
        run: pnpm install --frozen-lockfile

      - name: Prisma generate
        working-directory: apps/api
        run: pnpm exec prisma generate

      - name: Apply migrations
        working-directory: apps/api
        run: pnpm run db:deploy

      - name: Lint API
        run: pnpm --filter ./apps/api run lint



      - name: Typecheck API
        run: pnpm --filter ./apps/api run typecheck



      - name: Test API
        run: pnpm --filter ./apps/api run test

      - name: E2E API
        run: pnpm --filter ./apps/api run test:e2e

      - name: Build
        run: pnpm run build` },
  ],
};

export function workspaceFiles(preset: Preset): WorkspaceFile[] {
  return [
    ...presetFiles[preset],
    ...sharedFiles.filter((file) => preset !== "api" || !["docker-compose.yml", ".github/workflows/ci.yml"].includes(file.path)),
    ...(preset === "api" ? [] : webFiles),
    ...(preset === "dashboard" ? dashboardFiles : preset === "minimal" ? minimalFiles : []),
  ];
}
