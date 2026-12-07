# Remediate previously generated user-management APIs

**Updating `create-stackforge-app` does not patch generated source code or deployed applications.** Apply the database, API and dashboard changes to each affected application. The planned v1.7.0 templates are the reference implementation.

## 1. Identify and contain affected deployments

Check the deployed NestJS modules for a `/users` controller. Review the guards applied to each management endpoint. An application is affected if these routes accept ordinary authenticated accounts without an independent authorization check. Account for any prefix, such as `/api/users`, in the deployed router. Older Dashboard and API-only presets are candidates for review. Check what was deployed, especially if your project has been customized.

At the gateway or ingress, temporarily block the management paths for all methods, including the collection root and item paths. Ensure clients cannot reach an unprotected API instance directly. Where an ingress restriction cannot be enforced, disable the users module and its dashboard links in a staging-tested deployment. Keep routes such as `/auth/me` and `/auth/password` separate from this restriction. Keep the management restriction in place through verification.

## 2. Back up and prepare a reference scaffold

Make a restorable backup of the database and application source before patching. For SQLite, quiesce writers and use a SQLite backup operation that includes committed data in WAL mode. For PostgreSQL, use your database provider’s backup workflow or a verified `pg_dump` and test restore. Create a staging copy from the backup and use a staging database with separate credentials.

Generate a disposable reference app from the corrected candidate with the **same project name, preset, and database provider**. Generate it into a separate directory, skip package installation during scaffold creation, and keep the affected project’s `.env`, database configuration, migration history, manifest and unrelated source. Compare the reference to your checkout and merge only the authorization changes. A copy of an entire scaffold would overwrite project-specific code and configuration.

## 3. Add the role column and apply the migration

In `apps/api/prisma/schema.prisma`, add the following field to the existing `User` model and preserve the existing model’s mapping and other fields.

```prisma
role String @default("USER")
```

The reference uses the following additive SQL on both SQLite and PostgreSQL. Confirm the actual table name and whether a role column already exists. If your model or migration history has diverged, adapt and review the SQL rather than applying it verbatim.

```sql
ALTER TABLE "users"
  ADD COLUMN "role" TEXT NOT NULL DEFAULT 'USER'
  CHECK ("role" IN ('USER', 'ADMIN'));
```

For an unmodified history, add the reference migration `apps/api/prisma/migrations/20250320000000_user_roles/migration.sql`. If that directory name is already used or sorts before later project migrations, give the new migration a unique timestamp after existing migrations. Keep previously applied migrations and the provider’s lock file unchanged. Existing accounts should retain their IDs, emails, and password hashes and read as USER after the migration.

With `DATABASE_URL` pointing to **staging**, run these commands from the workspace root. Replace `@my-app/api` with the API package name in `apps/api/package.json`.

```bash
pnpm --filter @my-app/api run db:deploy
pnpm --filter @my-app/api run db:generate
```

On SQLite, confirm you are targeting the database file resolved by the Prisma schema. On PostgreSQL, confirm the intended database and schema, and schedule the table change using your usual migration procedure. Do not reset the database or rewrite its migration history.

## 4. Merge the API, contracts and dashboard changes

Use these reference files as the merge checklist. In a stock fixture, the checked-in verification harness used the same-preset reference files listed below. For a customized app, preserve custom fields, handlers, route prefixes, and account policies that do not conflict with the fix.

| Component | Changes to merge |
| --- | --- |
| Database-backed identity | `apps/api/src/auth/jwt.strategy.ts` and `auth.service.ts`. Load role on each authenticated request, grant administrator privileges only for exact ADMIN, return role in login/session/profile responses, and keep public registration USER. Leave the JWT signature and expiry checks enabled. |
| Management guard | Add `apps/api/src/auth/roles.guard.ts`, register it in `apps/api/src/users/users.module.ts`, and apply the authentication and role guards to **all** existing management methods in `users.controller.ts`. Preserve rejection of administrator self-deletion. |
| Input safety | Keep registration, profile, password and management DTOs free of role-assignment fields. Ensure management-created accounts default to USER. |
| Response contracts | Merge `packages/contracts/src/auth.ts` and rebuild the contracts package. Include validated USER or ADMIN in login, session retrieval and profile responses. |
| Local provisioning | Add `apps/api/scripts/create-admin.cjs` and merge only the `admin:create` script into the API’s `package.json`. Point its contracts build filter at the project’s existing contracts package. |
| Dashboard only | Use the published v1.7.0 Dashboard as the reference for this legacy UI merge. Merge `apps/web/src/app/(dashboard)/dashboard/page.tsx` and `dashboard/users/page.tsx`, `apps/web/src/components/dashboard-header.tsx`, `apps/web/src/hooks/use-users.ts`, and `apps/web/src/lib/query-keys.ts`. Gate management rendering and navigation on ADMIN after hydration, key management queries by user identity, and handle HTTP 403 without signing out. Preserve existing resource links. |
| Tests | Merge the corresponding authorization checks into `apps/api/test/app.e2e-spec.ts` and add HTTP assertions for custom routes. |

API-only projects skip the Dashboard row. If you added management routes to Minimal or an older custom scaffold, audit and protect those routes even if the original preset omitted them.

## 5. Provision, verify and deploy

From an interactive terminal connected to staging, run the following command. Use a new administrator email.

```bash
pnpm --filter @my-app/api admin:create
pnpm --filter ./packages/contracts run build
pnpm run lint
pnpm run typecheck
pnpm run build
pnpm --filter @my-app/api run test:e2e
```

Start the corrected API and test through HTTP with disposable regular and administrator sessions. Check every management method with no credentials, invalid credentials and valid USER credentials, and require 401, 401 and 403 respectively. Confirm rejected writes leave account data unchanged. Check that ADMIN can perform permitted management operations and receives 400 for self-deletion. Verify that own-profile and own-password operations still work where present and that a database role change takes effect on an existing token. For Dashboard, verify desktop and mobile links and direct management-route access for both roles.

Apply the reviewed migration to the intended database after taking a verified backup. Build and redeploy the corresponding API and web changes, then provision the production administrator through the local command. Verify through the deployment’s actual routing layer while management routes remain restricted. Remove the temporary restriction only after authorization checks pass. If deployment fails, keep management routes restricted while rolling forward or restoring.

## If unauthorized account changes may have occurred

Preserve access logs and database backups. Review accounts for unexpected creation, deletion, changed emails, or credential changes. Review privileged accounts and any external integrations that consume the user data. Reset affected credentials through a trusted recovery process and notify the responsible operator according to your incident process.

Changing a password does not automatically revoke prior JWTs in the stock implementation. The JWT strategy looks up the current account and role but does not track password changes or per-session revocation. Deleting an account causes its tokens to fail the lookup. If existing tokens must be invalidated, coordinate a JWT signing secret rotation across API instances and require users to sign in again. That rotation affects every session using the previous key.

See [verified affected versions](security-version-evidence.md) for the artifact and HTTP evidence.

## Reproduce the verification

From a StackForge source checkout, run the following checks with Node.js 22,
pnpm, Python 3, and the genuine published v1.6.0 tarball. Set
`STACKFORGE_SMOKE_DATABASE_URL` to a disposable PostgreSQL test instance before
the PostgreSQL run.

```bash
npm run build
node scripts/smoke-historical-remediation.mjs /path/to/create-stackforge-app-1.6.0.tgz sqlite
node scripts/smoke-historical-remediation.mjs /path/to/create-stackforge-app-1.6.0.tgz postgresql
```

The harness was verified on stock v1.6.0 Dashboard scaffolds. It seeds an
account before applying the role migration, preserves the configured database
and original migration, builds the merged app, provisions a new local
administrator, and runs the authorization matrix against the real API.
Older scaffold layouts and customized projects need a project-specific merge
and staging verification.
