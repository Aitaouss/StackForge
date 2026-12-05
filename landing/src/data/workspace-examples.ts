import type { Preset } from "@/lib/build-create-command";

// Excerpts from v1.7.0 scaffolds generated with PostgreSQL and Docker enabled.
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
  role      String   @default("USER")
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
  role      String   @default("USER")
  password  String
  createdAt DateTime @default(now()) @map("created_at")

  @@map("users")
}` },
  { path: "packages/contracts/src/index.ts", source: `export * from './auth';
export * from './users';
export * from './common';` },
  { path: "packages/contracts/src/auth.ts", excerpt: true, source: `export const userRoleSchema = z.enum(['USER', 'ADMIN']);
export type UserRole = z.infer<typeof userRoleSchema>;
export const authUserSchema = userPublicSchema.extend({ role: userRoleSchema });

export type AuthUser = z.infer<typeof authUserSchema>;

export const loginInputSchema = z.object({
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
          Manage your account and access your workspace resources.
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
  { path: "apps/web/src/app/(dashboard)/dashboard/users/page.tsx", excerpt: true, source: `export default function UsersPage() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <p role="status" className="px-4 py-8">Checking access…</p>;
  if (user?.role !== 'ADMIN') return <AccessDenied />;
  return <UserManagement key={user.id} currentUserId={user.id} />;
}

function UserManagement({ currentUserId }: { currentUserId: string }) {
  const deleteUser = useDeleteUserMutation();
  const [panel, setPanel] = useState<PanelState>({ mode: 'closed' });
  const {
    data: users = [],` },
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
          Manage your account and access your workspace resources.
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
  "stackforgeVersion": "1.7.0",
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
    { path: "README.md", excerpt: true, source: `# workbench

A full-stack application generated by create-stackforge-app.

**Preset:** \`dashboard\`

## Stack

- **Web:** [Next.js](https://nextjs.org/) (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- **API:** [NestJS](https://nestjs.com/) + TypeScript + Prisma + JWT
- **Database:** PostgreSQL
- **Contracts:** shared Zod schemas and types (\`packages/contracts\`)
- **HTTP Client:** Axios
- **Package Manager:** pnpm (workspace monorepo)
- **Containerization:** Docker Compose` },
    { path: "package.json", excerpt: true, source: `{
  "name": "workbench",
  "version": "1.0.0",
  "description": "A full-stack application generated by create-stackforge-app.",
  "private": true,
  "packageManager": "pnpm@9.0.0",
  "scripts": {
    "postinstall": "pnpm --filter ./apps/api exec prisma generate",
    "predev": "pnpm --filter ./packages/contracts run build && pnpm --filter ./apps/api exec prisma generate",` },
    { path: "apps/api/src/auth/roles.guard.ts", source: `import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@workbench/contracts';

const ROLE = Symbol('required-role');
export const RequireRole = (role: UserRole) => SetMetadata(ROLE, role);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const role = this.reflector.getAllAndOverride<UserRole>(ROLE, [
      context.getHandler(),
      context.getClass(),
    ]);
    const { user } = context.switchToHttp().getRequest<{ user?: { role: UserRole } }>();
    return role !== undefined && user?.role === role;
  }
}` },
    { path: "apps/api/src/users/users.controller.ts", excerpt: true, source: `@ApiTags('users')
@Controller('users')
@RequireRole('ADMIN')
@UseGuards(AuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {` },
    { path: "AGENTS.md", excerpt: true, source: `# workbench — agent guide

Generated by **create-stackforge-app** v1.7.0 (preset: **dashboard**).

## Architecture

| App | Path |
|-----|------|
| Web (Next.js) | \`apps/web\` |
| API (NestJS) | \`apps/api\` |

Shared packages live under \`packages/\` (\`contracts\`, \`eslint-config\`, \`typescript-config\`, \`ui\` stub).

Project metadata: \`stackforge.json\` (schemaVersion **2**).` },
  ],
  minimal: [
    { path: "apps/api/src/auth/dto/login.dto.ts", source: `import { createZodDto } from 'nestjs-zod';
import { loginInputSchema } from '@workbench-minimal/contracts';

export class LoginDto extends createZodDto(loginInputSchema) {}` },
    { path: "docker-compose.yml", source: `services:

  postgres:
    image: postgres:16-alpine
    container_name: workbench-minimal-postgres
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: app
    ports:
      - "\${POSTGRES_PORT:-5433}:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d app"]
      interval: 5s
      timeout: 5s
      retries: 5


  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    container_name: workbench-minimal-api
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/app?sslmode=disable
      JWT_SECRET: e4f9b8770f2cf0b2d2228aadc0f770dd8ed45e29257aba2a74809e711ff70936
      PORT: 3001
      FRONTEND_URL: \${FRONTEND_URL:-http://localhost:3002}
    ports:
      - "\${API_PORT:-3001}:3001"

    depends_on:
      postgres:
        condition: service_healthy

    command: >
      sh -c "pnpm --filter ./apps/api run db:deploy && pnpm --filter ./apps/api run start:prod"


  prisma-studio:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
      target: studio
    container_name: workbench-minimal-prisma-studio
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/app?sslmode=disable
      PGSSLMODE: disable
    ports:
      - "127.0.0.1:\${PRISMA_STUDIO_PORT:-5555}:5555"
    depends_on:
      postgres:
        condition: service_healthy



  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
      args:
        - NEXT_PUBLIC_API_URL=http://localhost:3001
        - NEXT_PUBLIC_SITE_URL=\${NEXT_PUBLIC_SITE_URL:-}
    container_name: workbench-minimal-web
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:3001
      PORT: 3002
    ports:
      - "\${WEB_PORT:-3002}:3002"
    depends_on:
      - api



volumes:
  postgres_data:` },
    { path: "stackforge.json", source: `{
  "schemaVersion": 2,
  "stackforgeVersion": "1.7.0",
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
    { path: "README.md", excerpt: true, source: `# workbench-minimal

A full-stack application generated by create-stackforge-app.

**Preset:** \`minimal\`

## Stack

- **Web:** [Next.js](https://nextjs.org/) (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- **API:** [NestJS](https://nestjs.com/) + TypeScript + Prisma + JWT
- **Database:** PostgreSQL
- **Contracts:** shared Zod schemas and types (\`packages/contracts\`)
- **HTTP Client:** Axios
- **Package Manager:** pnpm (workspace monorepo)
- **Containerization:** Docker Compose` },
    { path: "package.json", excerpt: true, source: `{
  "name": "workbench-minimal",
  "version": "1.0.0",
  "description": "A full-stack application generated by create-stackforge-app.",
  "private": true,
  "packageManager": "pnpm@9.0.0",
  "scripts": {
    "postinstall": "pnpm --filter ./apps/api exec prisma generate",
    "predev": "pnpm --filter ./packages/contracts run build && pnpm --filter ./apps/api exec prisma generate",` },
    { path: "AGENTS.md", excerpt: true, source: `# workbench-minimal — agent guide

Generated by **create-stackforge-app** v1.7.0 (preset: **minimal**).

## Architecture

| App | Path |
|-----|------|
| Web (Next.js) | \`apps/web\` |
| API (NestJS) | \`apps/api\` |

Shared packages live under \`packages/\` (\`contracts\`, \`eslint-config\`, \`typescript-config\`, \`ui\` stub).

Project metadata: \`stackforge.json\` (schemaVersion **2**).` },
  ],
  api: [
    { path: "apps/api/src/auth/dto/login.dto.ts", source: `import { createZodDto } from 'nestjs-zod';
import { loginInputSchema } from '@workbench-api/contracts';

export class LoginDto extends createZodDto(loginInputSchema) {}` },
    { path: "stackforge.json", source: `{
  "schemaVersion": 2,
  "stackforgeVersion": "1.7.0",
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
    { path: "README.md", excerpt: true, source: `# workbench-api

A full-stack application generated by create-stackforge-app.

**Preset:** \`api\`

## Stack

- **API:** [NestJS](https://nestjs.com/) + TypeScript + Prisma + JWT
- **Database:** PostgreSQL
- **Contracts:** shared Zod schemas and types (\`packages/contracts\`)
- **HTTP Client:** Axios
- **Package Manager:** pnpm (workspace monorepo)
- **Containerization:** Docker Compose
` },
    { path: "package.json", excerpt: true, source: `{
  "name": "workbench-api",
  "version": "1.0.0",
  "description": "A full-stack application generated by create-stackforge-app.",
  "private": true,
  "packageManager": "pnpm@9.0.0",
  "scripts": {
    "postinstall": "pnpm --filter ./apps/api exec prisma generate",
    "predev": "pnpm --filter ./packages/contracts run build && pnpm --filter ./apps/api exec prisma generate",` },
    { path: "apps/api/src/auth/roles.guard.ts", source: `import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@workbench-api/contracts';

const ROLE = Symbol('required-role');
export const RequireRole = (role: UserRole) => SetMetadata(ROLE, role);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const role = this.reflector.getAllAndOverride<UserRole>(ROLE, [
      context.getHandler(),
      context.getClass(),
    ]);
    const { user } = context.switchToHttp().getRequest<{ user?: { role: UserRole } }>();
    return role !== undefined && user?.role === role;
  }
}` },
    { path: "apps/api/src/users/users.controller.ts", excerpt: true, source: `@ApiTags('users')
@Controller('users')
@RequireRole('ADMIN')
@UseGuards(AuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {` },
    { path: "AGENTS.md", excerpt: true, source: `# workbench-api — agent guide

Generated by **create-stackforge-app** v1.7.0 (preset: **api**).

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
    ...sharedFiles.filter((file) => !presetFiles[preset].some(({ path }) => path === file.path)),
    ...(preset === "api" ? [] : webFiles.filter((file) => !presetFiles[preset].some(({ path }) => path === file.path))),
    ...(preset === "dashboard" ? dashboardFiles : preset === "minimal" ? minimalFiles : []),
  ];
}

export const PRODUCT_MODEL = `model Product {
  id        String   @id @default(uuid())
  name     String
  price     Decimal
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("products")
}`;
export const PRODUCT_CONTRACT = `export const createProductInputSchema = z.object({
  name: z.string().min(1),
  price: z.number(),
});`;
