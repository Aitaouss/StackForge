# Generate a full-stack resource

Run the candidate CLI from the root of a compatible StackForge project. This guide describes the planned v1.7.0 behavior.

```bash
pnpm exec stackforge g resource product \
  --field name:string:required \
  --field quantity:int:required \
  --field score:float:required \
  --field price:decimal:required \
  --with-ui
```

Append `--dry-run` to print the validated `CREATE` and `MODIFY` plan without writing files. Omit `--with-ui` for backend-only generation. With the default workspace paths, the full-stack command prints these steps after generation:

```bash
pnpm --filter './apps/api' exec prisma migrate dev --name add_product
pnpm --filter ./packages/contracts run build
pnpm dev
```

The first command uses the API directory recorded in your workspace. In production, review the migration generated in development and deploy it through your normal migration process. Resource generation itself writes project files and leaves database migrations and records untouched.

## What the command adds

| Layer | Result for `product` |
| --- | --- |
| Prisma | A `Product` model mapped to `products` in `apps/api/prisma/schema.prisma` |
| NestJS | A module, controller, service, create and update DTOs, and a service test under `apps/api/src/products/`, plus API module registration |
| Shared contracts | Zod request schemas and public types in `packages/contracts/src/products.ts`, exported from the package index. With UI, the module also exports `productWireRecordSchema` and its inferred type. |
| UI route | `/dashboard/products`, implemented at `apps/web/src/app/(dashboard)/dashboard/products/page.tsx` |
| UI components | `apps/web/src/components/resources/products/resource-crud.tsx` and `resource-form.tsx` |
| UI data | `apps/web/src/services/products.service.ts` and `apps/web/src/hooks/use-products.ts` using the existing Axios client and TanStack Query provider |
| Navigation | A resource link in the workspace navigation on desktop and mobile. Historical scaffolds keep their original header and mobile account menu. Missing stock Table and Skeleton components are added where required. |
| Manifest | A schema-v2 resource entry in `stackforge.json` with the resource name, plural, generation date and CLI version. With UI, it includes `ui.path`. |

The generated API exposes authenticated `GET /products`, `POST /products`, and `GET`, `PATCH`, and `DELETE` on `/products/:id`. Both USER and ADMIN accounts can access the same generic resource records. See [authorization and administrator setup](authorization.md).

## Fields and validation

Repeat `--field name:type:required` for each field. Field names start with a lowercase letter and may contain lowercase letters, digits and underscores. Names must be unique. The generator provides a UUID `id` and UTC ISO timestamps `createdAt` and `updatedAt`. These fields are reserved and excluded from generated create and update forms.

| Type | Create and update behavior |
| --- | --- |
| `string` | Non-empty text. The form preserves input without trimming it. |
| `int` or `integer` | Whole number. The form checks Prisma’s signed 32-bit range. |
| `float` or `number` | Numeric field. The form rejects empty or non-finite values. |
| `decimal` | The API accepts numeric input and returns the stored decimal as a string. The with-UI wire schema validates the string representation. |

Create DTOs require declared fields. Update DTOs accept partial input, and the generated form sends changed fields only and skips empty updates. The built-in `post` example defaults to required `title` and `content` when no fields are supplied. Optional and nullable declarations, booleans, custom date fields, enums and relationships are outside this generator’s supported field set.

Use a singular resource name beginning with a lowercase letter and containing lowercase letters and digits, such as `product`. The pluralizer adds `s` by default, adds `es` after a final `s`, and changes a consonant followed by `y` to `ies`. Reserved module names include `auth`, `user`, `users`, `health`, `prisma`, `common`, `config` and `app`. The planner rejects collisions with existing files, exports, routes, and Prisma models or mapped tables.

### Decimal precision

The form retains decimal text until submission. It accepts decimal and scientific notation and compares normalized digits and exponent with the JavaScript number’s round-trip representation. It rejects lossy conversions and omits unchanged decimals from PATCH requests, including values too precise to convert safely. Numeric inputs still have JavaScript precision limits, and database storage can introduce further rounding.

In the test fixtures, SQLite stored the directly seeded value `9007199254740993.123456789` as `9007199254740994`. PostgreSQL retained the same seed exactly with the generated `numeric(65,30)` column. PostgreSQL retained `1e-30`, rounded `1e-31` to zero, and serialized the largest tested value in scientific notation. The tests confirmed that an unrelated update preserved the actual stored value. These checks cover selected values and do not imply arbitrary-precision API writes.

## Compatibility

| Configuration | Backend-only | `--with-ui` | Verification |
| --- | --- | --- | --- |
| Dashboard with SQLite or PostgreSQL | Yes | Yes | API, builds and Chromium CRUD verified |
| Minimal with SQLite or PostgreSQL | Yes | Yes | API, builds and Chromium CRUD verified |
| API-only with SQLite or PostgreSQL | Yes | Rejected | Backend HTTP smoke verified on both providers |
| Scaffolds with or without Docker files | Yes | For Dashboard and Minimal | Generation verified with both scaffold configurations. The resource generator itself does not invoke Docker. |
| Compatible published v1.6.0 Dashboard and Minimal projects | Yes | Yes | Packaged CLI verified against genuine fixtures, including browser workflows. Review [existing-project security remediation](security-remediation.md) separately. |

### Customize resource navigation

In new web scaffolds, edit `apps/web/src/lib/resource-navigation.json` to change a generated resource's display label or icon. Keep each route unique and retain its generated `href`.

```json
[
  { "href": "/dashboard/projects", "label": "Projects", "icon": "folder" }
]
```

Built-in icon keys are `boxes`, `calendar`, `clipboard`, `folder`, and `package`. Missing or unknown keys use the generic Boxes icon. To add an icon, add a named Lucide import and a key in the static map in `apps/web/src/lib/dashboard-navigation.ts`. Later resource generations preserve existing registry entries and append new resources with the generic icon.

Previously generated resources are left as generated. The CLI does not retrofit their UI, and it does not update existing application templates when installed. Customized web projects must pass preflight for routes, shared contracts, auth and API providers, UI primitives, and recognizable navigation anchors.

## Safe writes and recovery

Generation renders a complete plan before writing. Real writes use a project lock and private recovery journal, and the manifest is applied last. A dry run neither creates nor clears recovery state. After an interrupted write, verify that no StackForge writer is active before moving a stale `.stackforge-resource-lock/` aside. Keep `.stackforge-resource-transaction/` intact and rerun the generation command. If recovery reports ambiguity, preserve the journal and review the named files.

This mechanism coordinates StackForge writers. Files can still be edited by external processes, and a crash can require manual review. There is no whole-project atomicity or power-loss guarantee.
