# Phase 4 — Resource generator MVP

This is the **implementation spec** for the first shippable slice of Phase 4: **`stackforge generate resource`** (alias **`stackforge g resource`**).

**Audience:** maintainers implementing the CLI.  
**Related:** [phase-4-priority-1-explained.md](./phase-4-priority-1-explained.md) (user-facing examples) · [phase-4-build.md](./phase-4-build.md) · [file-ownership.md](./file-ownership.md)

**Status:** Shipped in **create-stackforge-app 1.5.0** (publish after CI green on `main`).

---

## Goal

From an **existing** StackForge project (created with **1.4.x+**, manifest **schema v2**), add a **new CRUD resource** in one command — the same cross-cutting wiring as **User**, without hand-copying `users/` → `posts/`.

**Canonical demo resource for CI and docs:** **`post`** (fields **`title`**, **`content`**).  
**`product`** remains a documentation example only until a later slice adds richer field types (price, stock, enums).

---

## Non-goals (MVP)

| Out of scope for MVP                                         | Later                                                                  |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Interactive field wizard                                     | Phase 4.1 full UX in [Phases-stack-forge.md](../Phases-stack-forge.md) |
| Web UI (pages, React Query hooks)                            | Slice 2; MVP is API + contracts + Prisma only                          |
| `stackforge add` modules                                     | Separate milestone after generator proves stable                       |
| Relations (`categoryId:relation<Category>`)                  | After scalar fields work                                               |
| Permissions beyond “same as User” (JWT on all routes)        | RBAC module later                                                      |
| `stackforge diff` / `upgrade`                                | Phase 5                                                                |
| Updating **create-stackforge-app** templates to include Post | Create still ships **User** only                                       |

---

## Command surface (MVP)

Run from **project root** (where `stackforge.json` lives):

```bash
pnpm exec stackforge generate resource <name>
pnpm exec stackforge g resource <name>          # alias
pnpm run generate -- resource <name>            # via root package script
```

Requires **`create-stackforge-app` ^1.5.0** as a project devDependency (included on new scaffolds).

### Required behavior

| Rule                  | Detail                                                                       |
| --------------------- | ---------------------------------------------------------------------------- |
| **Working directory** | Must contain `stackforge.json` with `schemaVersion: 2` and `apps.api`        |
| **Name**              | CLI arg: **singular**, lowercase, `[a-z][a-z0-9]*` (e.g. `post`, `product`) |
| **Plurals**           | Derive table/route/module folder: `post` → `posts`, `Post`, `/posts`         |
| **Collision**         | Fail if model or module already exists (e.g. `user`, `post` after first run) |
| **Reserved**          | Reject `user`, `auth`, and other built-in names (explicit list in code)      |

### Flags (MVP)

| Flag               | Purpose                                                             |
| ------------------ | ------------------------------------------------------------------- |
| `-c, --cwd <path>` | Project root (default: `process.cwd()`)                             |
| `--dry-run`        | Print planned **CREATE** / **MODIFY** paths; **no writes**          |
| `--field <def>`    | Repeatable; MVP supports **`name:string:required`** only (no optional fields) |

**MVP field definitions** (fixed set for v1 — expand later):

```text
--field "title:string:required"
--field "content:string:required"
```

If no `--field` flags: for **`post`** only, apply default fields **`title`**, **`content`** (both required strings). Other names require at least one `--field` or fail with a clear message.

**Example (CI / docs):**

```bash
cd my-saas-app
pnpm exec stackforge g resource post --dry-run
pnpm exec stackforge g resource post
pnpm --filter ./apps/api exec prisma migrate dev --name add_post
pnpm --filter ./apps/api run lint
pnpm --filter ./apps/api run typecheck
pnpm --filter ./apps/api run test
```

**Example (custom name + fields):**

```bash
pnpm exec stackforge g resource note \
  --field "title:string:required" \
  --field "body:string:required"
```

---

## Reference pattern: copy User, not invent layout

Generated apps already include **User**. The generator **mirrors** that layout.

| User (create template)              | New resource (`post`)             |
| ----------------------------------- | --------------------------------- |
| `model User` in `schema.prisma`     | `model Post` appended             |
| `apps/api/src/users/`               | `apps/api/src/posts/`             |
| DTOs from contracts / nestjs-zod    | Same for `posts`                  |
| `packages/contracts/src/users.ts`   | `packages/contracts/src/posts.ts` |
| `UsersModule` in `app.module.ts`    | `PostsModule` registered          |
| JWT `@UseGuards(AuthGuard)` on CRUD | Same default in MVP               |

Implementation approach:

1. **Generator templates** under repo `templates/generators/resource/` (or programmatic file writers), **not** changes to default create templates.
2. Read **manifest** (`stackforge.json`) for `apps.api`, preset, features.
3. Write files; patch existing files (`schema.prisma`, `app.module.ts`, `contracts/src/index.ts`, `stackforge.json`).

---

## Files: CREATE / MODIFY (`post` example)

Paths assume default layout `apps/api`, `packages/contracts`.

### CREATE

```text
apps/api/src/posts/
├── posts.module.ts
├── posts.controller.ts
├── posts.service.ts
└── dto/
    ├── create-post.dto.ts
    └── update-post.dto.ts

packages/contracts/src/posts.ts

apps/api/prisma/migrations/<timestamp>_add_post/migration.sql   # or prompt migrate dev
```

(Exact migration strategy: MVP may append model and run **`prisma migrate dev --name add_post`** via docs/smoke, or ship SQL stub — pick one in implementation PR and document in [tested-stack.md](./tested-stack.md).)

### MODIFY

```text
apps/api/prisma/schema.prisma              # append model Post
apps/api/src/app.module.ts                 # import PostsModule
packages/contracts/src/index.ts            # export posts
stackforge.json                            # register resource (see below)
```

### `--dry-run` output (example)

```text
CREATE  apps/api/src/posts/posts.module.ts
CREATE  apps/api/src/posts/posts.controller.ts
CREATE  apps/api/src/posts/posts.service.ts
CREATE  apps/api/src/posts/dto/create-post.dto.ts
CREATE  apps/api/src/posts/dto/update-post.dto.ts
CREATE  packages/contracts/src/posts.ts
MODIFY  apps/api/prisma/schema.prisma
MODIFY  apps/api/src/app.module.ts
MODIFY  packages/contracts/src/index.ts
MODIFY  stackforge.json
```

No `MODIFY` on `users/` or auth — **user-owned vs managed** rules in [file-ownership.md](./file-ownership.md).

---

## Prisma model (MVP default for `post`)

```prisma
model Post {
  id        String   @id @default(uuid())
  title     String
  content   String
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("posts")
}
```

Align naming with existing `User` (`@@map`, `@map("created_at")`).

---

## Contracts (MVP)

`packages/contracts/src/posts.ts` — same shapes as users, adapted fields:

- `postSchema` / `Post` type (include `createdAt`, optional `updatedAt` as ISO strings if matching User pattern)
- `createPostInputSchema`, `updatePostInputSchema`
- Export from `index.ts`

Nest DTOs use **nestjs-zod** like existing User DTOs.

---

## API (MVP)

- Base path: **`/posts`**
- Operations: **list, get by id, create, update, delete** (parity with users controller scope)
- **Auth:** `AuthGuard` + `@ApiBearerAuth()` on all routes (same as users)
- **Swagger:** `@ApiTags('posts')`

No admin-only nuance in MVP unless User already distinguishes admin routes — match users policy.

---

## Manifest extension (MVP)

Append to `stackforge.json` (exact schema TBD in PR; example):

```json
{
  "generatedResources": [
    {
      "name": "post",
      "plural": "posts",
      "addedAt": "2026-09-22",
      "stackforgeVersion": "1.5.0"
    }
  ]
}
```

Used later for **diff/upgrade** and collision detection. MVP must at least **detect duplicate `post`**.

---

## CLI wiring (repo)

Extend `src/stackforge.ts`:

```text
stackforge
├── doctor          # exists
├── info            # exists
└── generate (g)
    └── resource <name>
```

- Reuse manifest helpers from `src/manifest.ts`.
- Generator entry: e.g. `src/generators/resource/` or `src/commands/generate-resource.ts`.
- **Do not** register `generate` on `create-stackforge-app` bin — only **`stackforge`** inside generated projects (and maintainer dev: `node bin/stackforge.js` from repo when testing against temp app).

---

## Smoke test (required before release)

Add script e.g. `scripts/smoke-generate-resource.mjs`:

1. `node bin/create-stackforge-app.js smoke-post -y --database sqlite --no-docker --cwd $TMP`
2. `pnpm install` in generated app
3. `pnpm run db:setup`
4. `pnpm exec stackforge g resource post` in generated app (CI links local `create-stackforge-app` before install)
5. `pnpm --filter ./apps/api exec prisma migrate dev --name add_post`
6. `pnpm --filter ./apps/api run lint && typecheck && test`
7. Optional: hit `GET /posts` in e2e with auth token

Wire into CI on same job as existing sqlite smoke (or follow-up job).

---

## Release checklist

- [ ] MVP merged to `main`
- [ ] [tested-stack.md](./tested-stack.md) — generator row for **1.5.0**
- [ ] [phase-4-priority-1-explained.md](./phase-4-priority-1-explained.md) — note **`post`** is CI canonical; **`product`** example unchanged
- [ ] Generated app **devDependency** `create-stackforge-app` range includes version with generator (or document `npx stackforge` via package bin after publish)
- [ ] Landing/docs: document **`g resource`** only after smoke green
- [ ] Tag + npm **1.5.0** (minor — new command)

---

## Implementation task order (suggested PRs)

| PR    | Content                                                                                 |
| ----- | --------------------------------------------------------------------------------------- |
| **1** | CLI skeleton: `g resource`, `--dry-run`, `--cwd`, name validation, dry-run printer only |
| **2** | Prisma + contracts + Nest module generation for default **`post`**                      |
| **3** | `--field` parsing (string + required); generic resource names                           |
| **4** | `stackforge.json` registration + collision checks                                       |
| **5** | Smoke script + CI                                                                       |
| **6** | Docs + version bump **1.5.0**                                                           |

Single large PR is acceptable if review prefers one vertical slice.

---

## Open decisions (resolve in PR 1)

1. **Migration:** generator runs `migrate dev` vs only edits schema and leaves migrate to user — prefer **schema + manual/db:setup in smoke** for CI simplicity.
2. **Bin in generated apps:** today `stackforge` comes from `create-stackforge-app` devDependency — generator ships in same package; bump **`^1.5.0`** in template when releasing.
3. **E2E:** extend existing e2e with authenticated `POST /posts` or unit-only for MVP.

Default recommendations: **schema only + smoke runs db:setup**; **unit + existing e2e pattern**; **post-only defaults without --field**.

---

## See also

- [ADR-001-api-contracts.md](./ADR-001-api-contracts.md)
- [Phases-stack-forge.md §4.1](../Phases-stack-forge.md)
- Templates reference: `templates/api/src/users/`, `templates/packages/contracts/src/users.ts.ejs`

## Frontend CRUD Phase 2

`stackforge g resource product --field name:string:required --with-ui` runs
read-only compatibility checks for schema-v2 Dashboard and Minimal projects.
A compatible project still exits with an explicit UI-unavailable error in this
phase. API-only projects are rejected. Omitting the flag keeps backend generation
and dry runs unchanged.

The opt-in contract renderer defines `productWireRecordSchema` and its inferred
`ProductWireRecord` type. Resource responses carry Prisma Decimal values as
strings and timestamps as UTC ISO strings. Requests still accept JavaScript
numbers for decimal fields, and legacy backend schemas keep their existing
exports and behavior. A wire schema validates and retains the decimal text,
including scientific notation.

Numeric write precision is limited by JavaScript's IEEE 754 number
representation before Prisma or the database sees the value. SQLite's DECIMAL
column has NUMERIC affinity and can store numeric values as integers or
binary floating-point values. PostgreSQL's generated numeric column applies the
Prisma migration's precision and scale, so it can round to the stored scale or
reject overflow. The HTTP smoke uses exactly representable fractions to test the
wire format independently of provider rounding. Future frontend forms should
reject lossy conversion of typed decimal text before sending a numeric request.

Run `npm run build`, then `node --test scripts/test-resource-preflight.mjs` and
`node scripts/smoke-generate-resource.mjs sqlite` with pnpm available on PATH.
Run the same resource smoke with `postgresql` and
`STACKFORGE_SMOKE_DATABASE_URL` pointing at a disposable test database with
permissions to create schemas and Prisma shadow databases. Each run chooses its
own schema. The smoke checks real authenticated CRUD and validation responses.

Phase 2 preflight recognizes scaffold integration points and rejects ambiguous
navigation and route structures. Before any frontend writes, the combined
planner needs to verify the exact destinations, symlink and case-equivalent
paths, component exports, navigation patches and shared symbol collisions.
Locking, journaling and recovery belong to the safe-write phase.

## Frontend CRUD Phase 3

Backend dry runs now render and validate the same file changes used for a real
generation. Each operation has a project-relative path, proposed bytes and a
SHA-256 hash. Edits also retain exact original bytes, their hash, permission
bits, and file identity. Dry runs leave the project tree untouched, including
any existing lock or journal. They keep the familiar CREATE and MODIFY output.

The combined planner checks authenticated dashboard routes, resource components,
hooks and service destinations. It can render missing Table and Skeleton
templates and patch the stock dashboard header in memory. The desktop nav uses
the existing list, and the account dropdown exposes resource links on mobile.
The CLI still stops for `--with-ui` in this phase. Combined writes and the
optional schema-v2 `ui.path` field are exercised with isolated test renderers.

Resource writes use these private project paths:

- `.stackforge-resource-lock/` coordinates StackForge writers. An existing lock
  always blocks writes. Its status is advisory because processes can reuse
  PIDs and hostnames can overlap.
- `.stackforge-resource-transaction/` contains a versioned journal and staged
  files. Original source bytes and hashes are local and private. The writer
  records intent before a target change and writes `stackforge.json` last.
  On caught failure or a later write attempt after interruption, it checks
  hashes and file identity before removing generated files or restoring edits.
  A committed journal permits cleanup while retaining the generated resource.

If a lock remains after interruption, first verify that no StackForge writer is
active on any host using the workspace. Move the lock directory aside and leave
the transaction journal in place, then rerun the original command. If recovery
reports an ambiguous state, preserve the journal and review the named files
before retrying. An interruption during final cleanup can leave a committed
resource in place, so the rerun may report that the resource already exists.
Keep lock, journal and temporary paths out of version control.

The writer coordinates cooperating StackForge processes. It checks canonical
paths, file states and ownership before applying or undoing changes. A process
that can swap files or parents between a check and an operation can still race
those checks. A crash between directory creation and recorded identity can
require manual review. Recovery targets ordinary process interruption on a
local filesystem with hard links and atomic same-directory rename. Power-loss
durability, cross-device writes, and atomic visibility of the full file set are
outside these guarantees. Edits preserve bytes and regular permission bits.

The PostgreSQL resource HTTP smoke remains a release gate. Phase 3 local
verification found no PostgreSQL service and Docker was stopped. The CI
PostgreSQL smoke configuration remains available for verification.

## Frontend CRUD Phase 4

Generate a resource with an authenticated dashboard UI in a Dashboard or Minimal
project:

```sh
pnpm exec stackforge g resource product \
  --field name:string:required \
  --field quantity:int:required \
  --field score:float:required \
  --field price:decimal:required \
  --with-ui
```

Add `--dry-run` to preview the backend and frontend files, navigation, any
missing Table or Skeleton primitives, and the manifest. The CLI prints migration,
contracts build, and development commands after generation. Run those commands
from your project root. Generating files leaves your database untouched.

The generated screen uses the project's authenticated dashboard, Axios client,
TanStack Query provider, theme, and existing components. Query keys include the
current user ID. The backend access policy allows authenticated users to share
the same records. Resources generated previously as backend-only stay that way.

The form preserves string input exactly. Numeric controls retain editable text
until submission. Int fields must be whole signed 32-bit values. Float fields
must convert to finite JavaScript numbers. Decimal fields accept standard
decimal and scientific notation. The form compares normalized significant
digits and base-10 exponent before and after conversion to the JavaScript
number's shortest decimal representation. It treats equivalent spellings,
trailing zeroes, and signed zero as the same value and rejects overflow,
underflow to zero, and changes that lose significant digits. Decimal reads stay
strings, and an unchanged decimal is omitted from PATCH even when its value
exceeds the precision of a JavaScript number. The database can still round
numeric writes according to provider storage rules.

The PostgreSQL resource HTTP smoke remains a release gate. Phase 4 verified
SQLite locally. PostgreSQL had no configured local endpoint and Docker was
stopped.

## Phase 5 integration commands

Use Node 22 or newer for the browser harness, pnpm, and an installed Chromium
or Chrome binary. Ports 3001 and 3002 must be free. The package harness creates
temporary projects from the published v1.6.0 package, installs the candidate
tarball into each project, and starts their built frontend and API. It uses
fresh disposable databases and does not start Docker. Screenshots go to
`STACKFORGE_SCREENSHOTS` or the temporary directory's
`stackforge-resource-screenshots` folder.

```sh
npm run build
node --test scripts/test-resource-preflight.mjs scripts/test-resource-planning.mjs scripts/test-resource-safe-write.mjs
node scripts/smoke-generate-resource.mjs sqlite dashboard
node scripts/smoke-generate-resource.mjs sqlite minimal
mkdir -p /tmp/stackforge-candidate /tmp/stackforge-published
npm pack --ignore-scripts --pack-destination /tmp/stackforge-candidate
npm pack create-stackforge-app@1.6.0 --ignore-scripts --pack-destination /tmp/stackforge-published
CHROME_BIN="/path/to/chromium" node scripts/smoke-resource-package.mjs \
  /tmp/stackforge-candidate/create-stackforge-app-1.6.0.tgz \
  /tmp/stackforge-published/create-stackforge-app-1.6.0.tgz sqlite
```

For PostgreSQL, configure `STACKFORGE_SMOKE_DATABASE_URL` for a **disposable test
database** that permits schema and shadow database creation. Run both HTTP
commands above with `postgresql` in place of `sqlite`, and likewise pass
`postgresql` to the package harness. These tests use isolated schemas and may
leave test schemas in the disposable database. Actual PostgreSQL HTTP and
browser checks must pass before release.

The HTTP smoke seeds a decimal through Prisma, reads the persisted result over
HTTP, then proves an unrelated numeric PATCH retains that value. SQLite may
round the stored seed. The PostgreSQL smoke expects the chosen seed to round-trip
exactly. The browser suite separately substitutes a high-precision detail
response to prove the user's unrelated edit leaves the decimal key out of the
real PATCH. Each check addresses a different part of the decimal lifecycle.

Resources share records across authenticated users. The frontend uses user-scoped
query keys and rejects a response associated with superseded browser credentials.
A stale resource 401 is handled by the active resource session, which protects
a newer login from the scaffold's global 401 cleanup. Database writes still
follow the existing authenticated API policy.

### PostgreSQL fixtures and browser coverage

Set `STACKFORGE_HTTP_FIXTURES` to a separate output path for each HTTP smoke
run to retain observed resource request and response bodies. The fixture export
omits authentication endpoints and request headers.

On PostgreSQL, the packaged browser test seeds a high-precision decimal through
Prisma and checks the actual API value, displayed value, and edit input. It then
checks that the browser omits the unchanged decimal from a real PATCH and that
the stored value survives. The HTTP smoke also checks the PostgreSQL scale
boundary and the scientific-notation wire representation at maximum precision.
The SQLite browser run uses a controlled detail response for the high-precision
form check because SQLite may round the seed.

The browser harness checks a wrong-password attempt before the first successful
login, including the protected-route redirect and the API's unauthenticated
response. Firefox and Safari need compatible browser automation to run a
separate matrix.
