<a name="stackforge"></a>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="landing/public/brand/wordmark-dark.png">
  <img src="landing/public/brand/wordmark-light.png" alt="StackForge logo" width="300">
</picture>

### Ship full-stack apps in seconds, not weekends.

An opinionated CLI for generating typed, production-ready pnpm monorepos with Next.js, NestJS, Prisma, shared Zod contracts, authentication, Docker, testing, and CI already connected.

[![npm version](https://img.shields.io/npm/v/create-stackforge-app?style=flat-square&color=10b981)](https://www.npmjs.com/package/create-stackforge-app)
[![npm downloads](https://img.shields.io/npm/dm/create-stackforge-app?style=flat-square&color=06b6d4)](https://www.npmjs.com/package/create-stackforge-app)
[![CI](https://img.shields.io/github/actions/workflow/status/Aitaouss/StackForge/ci.yml?branch=main&style=flat-square&label=build)](https://github.com/Aitaouss/StackForge/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4%2B-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-f3f4f6?style=flat-square)](#license)

[Website](https://stack-forge.aitaouss.me/) · [Quick start](#quick-start) · [Features](#feature-highlights) · [Documentation](https://stack-forge.aitaouss.me/docs) · [npm](https://www.npmjs.com/package/create-stackforge-app)

<br />

[![StackForge homepage and Command Builder showing scaffold options, a generated command, and setup steps](docs/images/stackforge-command-builder.png)](https://stack-forge.aitaouss.me/build)

<sub>Click the preview to open the Command Builder.</sub>

</div>

## Overview

StackForge removes the repetitive work between an idea and a dependable full-stack foundation. A single command creates a structured monorepo with a web app, API, database layer, shared validation contracts, JWT authentication, development tooling, and optional container orchestration.

Use it for SaaS products, dashboards, internal tools, APIs, and prototypes.

> [!IMPORTANT]
> This branch documents planned v1.7.0 behavior. If your existing application has user-management routes, follow the [security remediation guide](docs/security-remediation.md). Updating the CLI alone leaves generated application code unchanged.

## Feature highlights

| | Capability | What you get |
| :--: | --- | --- |
| ⚡ | **Fast scaffolding** | Interactive prompts or fully non-interactive project creation. |
| 🧱 | **Monorepo architecture** | `apps/web`, `apps/api`, and reusable packages managed with pnpm workspaces. |
| 🔐 | **Authentication included** | Registration and login, with self-service profile and ADMIN-only account management on supported presets. |
| 🔄 | **End-to-end contracts** | Shared Zod schemas and TypeScript types across the web and API layers. |
| 🗃️ | **Database choice** | Prisma with PostgreSQL for production or SQLite for a lightweight local setup. |
| 🧩 | **Project presets** | Start with `minimal`, `api`, or the full `dashboard` experience. |
| 🛠️ | **Resource generation** | Generate Prisma models, NestJS CRUD and shared Zod contracts. Add a dashboard UI with `--with-ui`. |
| 🩺 | **Built-in diagnostics** | Inspect project metadata and validate Node, pnpm, environment, paths, and Docker health. |
| 🐳 | **Container-ready** | Optional Dockerfiles and Compose services for the app stack and Prisma Studio. |
| ✅ | **Quality foundations** | Type checking, linting, Jest tests, API e2e tests, and generated GitHub Actions CI. |

## Technology

| Layer | Technology |
| --- | --- |
| **Web** | Next.js 16, React 19, TypeScript, Tailwind CSS, shadcn/ui |
| **Data fetching** | TanStack Query, Axios |
| **API** | NestJS 10, Swagger, class-validator, Helmet, Pino |
| **Contracts** | Zod schemas and shared TypeScript types |
| **Authentication** | Passport, JWT, bcryptjs |
| **Database** | Prisma ORM with PostgreSQL or SQLite |
| **Workspace** | pnpm workspaces with shared UI, ESLint, and TypeScript packages |
| **Testing** | Jest, Supertest, generated unit and e2e foundations |
| **DevOps** | Docker, Docker Compose, GitHub Actions |

## Quick start

### Interactive

Run the CLI and choose your project settings:

```bash
npx create-stackforge-app@latest
```

StackForge prompts for unset project settings such as the project name, description, database, Docker support, and dependency installation. Select a preset with `--preset`.

### Non-interactive

Create a dashboard project with the defaults—PostgreSQL, Docker, and automatic install:

```bash
npx create-stackforge-app@latest my-app -y
```

Create a lightweight local project instead:

```bash
npx create-stackforge-app@latest my-app -y \
  --preset minimal \
  --database sqlite \
  --no-docker
```

### CLI options

| Option | Description | Default |
| --- | --- | --- |
| `[project-name]` | Directory and package name for the generated project | `my-fullstack-app` |
| `-p, --preset <preset>` | `minimal`, `api`, or `dashboard` | `dashboard` |
| `-d, --database <type>` | `postgresql` or `sqlite` | `postgresql` |
| `--docker` / `--no-docker` | Include or omit Docker support | enabled |
| `--install` / `--no-install` | Install or skip dependencies | enabled |
| `-y, --yes` | Skip prompts and accept defaults | disabled |
| `-c, --cwd <path>` | Create the project in a different working directory | current directory |

## Using a generated project

Move into the project and start its development environment:

```bash
cd my-app
pnpm run db:setup
pnpm dev
```

The dashboard preset exposes these local services:

| Service | URL |
| --- | --- |
| Web application | `http://localhost:3002` |
| REST API | `http://localhost:3001` |
| Swagger API docs | `http://localhost:3001/docs` |
| Prisma Studio | `http://localhost:5555` with PostgreSQL + Docker |

When Docker is enabled, the entire stack can be started with:

```bash
docker compose up --build -d
```

> [!TIP]
> Enable Corepack if it is installed, or install pnpm 9 directly before installing dependencies.

## Featured functionality

### Generate a CRUD resource

Use a candidate CLI in a Dashboard or Minimal workspace:

```bash
pnpm exec stackforge g resource product \
  --field name:string:required \
  --field quantity:int:required \
  --field score:float:required \
  --field price:decimal:required \
  --with-ui
```

Append `--dry-run` for a complete validated file plan. Omit `--with-ui` for backend-only generation, including on the API-only preset. UI generation adds `/dashboard/products`, shared Zod wire contracts, query hooks and navigation. Generation uses a project lock and recovery journal. Run the printed migration, contracts build and development commands afterward. [Resource guide, field types and compatibility](docs/resource-generation.md)

### Set up user-management access

New Dashboard and API-only scaffolds require ADMIN for `/users`. Public registration creates a USER. Apply migrations first, then use the local command with your API package name:

```bash
pnpm --filter @my-app/api admin:create
```

Generic resource records are shared among authenticated users. [Authorization and administrator setup](docs/authorization.md) · [Changelog](CHANGELOG.md)

### Diagnose project health

```bash
pnpm run doctor
pnpm run info
```

`doctor` checks the runtime, package manager, manifest, app paths, environment variables, JWT configuration, and Docker availability. `info` prints the scaffold version, preset, database, features, and core dependency versions for easier support.

### Choose the right preset

| Preset | Best for | Includes |
| --- | --- | --- |
| `minimal` | Lean products and custom interfaces | Web, API, auth, contracts, and core UI |
| `api` | Headless services and external clients | API, auth, Prisma, contracts and ADMIN-only account management; no web app |
| `dashboard` | SaaS apps and internal tools | Full stack plus user administration, profile, and settings pages |

## Generated project structure

```text
my-app/
├── apps/
│   ├── api/                    # NestJS API, Prisma, auth, health, tests
│   └── web/                    # Next.js App Router application
├── packages/
│   ├── contracts/              # Shared Zod schemas and API types
│   ├── eslint-config/          # Shared linting configuration
│   ├── typescript-config/      # Shared TypeScript configuration
│   └── ui/                     # Shared UI package
├── .github/workflows/ci.yml    # Generated CI pipeline
├── .stackforge/                # StackForge project metadata
├── docker-compose.yml          # Optional local stack orchestration
├── pnpm-workspace.yaml
├── stackforge.json             # Project manifest and feature source of truth
└── package.json                # Root workspace scripts
```

## Local development

To work on the StackForge CLI itself:

```bash
git clone https://github.com/Aitaouss/StackForge.git
cd StackForge
corepack enable
pnpm install
pnpm run build
node ./bin/create-stackforge-app.js
```

The CLI package declares Node.js 18 or newer and pnpm 9. Use Node.js 22 for the generated web apps and the integration suites. To test a local scaffold without installing its dependencies automatically:

```bash
node ./bin/create-stackforge-app.js demo-app -y \
  --database sqlite \
  --no-docker \
  --no-install
```

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm run build` | Compile the TypeScript CLI into `dist/`. |
| `pnpm run watch` | Recompile continuously while developing. |
| `pnpm run clean` | Remove compiled build output. |
| `pnpm run smoke` | Build and smoke-test SQLite and PostgreSQL generation. |
| `pnpm run smoke:sqlite` | Validate a generated SQLite application. |
| `pnpm run smoke:postgresql` | Validate a generated PostgreSQL application. |
| `pnpm run smoke:docker` | Validate generated Docker configuration. |
| `pnpm run smoke:presets` | Generate and validate every supported preset. |
| `pnpm run smoke:resource` | Validate the CRUD resource generator. |

## Repository structure

```text
StackForge/
├── bin/                         # Executable CLI entry points
├── src/
│   ├── commands/                # create, doctor, info, and generate commands
│   ├── generators/              # Project and package generators
│   ├── prompts/                 # Interactive project configuration
│   ├── resource/                # CRUD resource planning and code generation
│   └── utils/                   # Validation, logging, files, and version helpers
├── templates/
│   ├── api/                     # NestJS and Prisma templates
│   ├── web/                     # Next.js and shadcn/ui templates
│   ├── packages/                # Shared workspace package templates
│   └── shared/                  # Root config, CI, Docker, and documentation
├── scripts/                     # End-to-end smoke tests
├── landing/                     # StackForge documentation and marketing site
└── docs/                        # Architecture notes and implementation guides
```

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run the build and the smoke test most relevant to your change.

- [Open an issue](https://github.com/Aitaouss/StackForge/issues/new)
- [View open issues](https://github.com/Aitaouss/StackForge/issues)
- [Read the contribution guide](https://stack-forge.aitaouss.me/contributing)

## Contact

<div align="center">

[![GitHub](https://img.shields.io/badge/GitHub-Aitaouss-181717?style=for-the-badge&logo=github)](https://github.com/Aitaouss)
[![Repository](https://img.shields.io/badge/Repository-StackForge-10b981?style=for-the-badge&logo=github)](https://github.com/Aitaouss/StackForge)
[![npm](https://img.shields.io/badge/npm-create--stackforge--app-CB3837?style=for-the-badge&logo=npm)](https://www.npmjs.com/package/create-stackforge-app)
[![Website](https://img.shields.io/badge/Website-StackForge-06b6d4?style=for-the-badge&logo=vercel)](https://stack-forge.aitaouss.me/)

</div>

## License

Distributed under the MIT License.

<div align="center">

Built with care by the StackForge team.

[Back to top](#stackforge)

</div>
