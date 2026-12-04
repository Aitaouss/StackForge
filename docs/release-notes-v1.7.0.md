# StackForge v1.7.0 release notes draft

**Status:** Planned release. For owner review before publication.

Generate an authenticated CRUD screen with `stackforge g resource <name> --with-ui` in Dashboard and Minimal. The generator adds the Prisma model, NestJS module, shared Zod contracts, frontend route and navigation in one validated plan. Use `--dry-run` to preview changes. Backend-only resource generation remains available across all presets.

New Dashboard and API-only scaffolds require ADMIN for account-management endpoints. Public registration creates a USER, and administrators are created from an interactive local command. Login and session responses now include the current account role.

**Existing deployments require a source and database update.** A CLI upgrade alone does not repair generated applications. Use the [remediation guide](security-remediation.md) before exposing affected management routes.

See the [changelog](../CHANGELOG.md), [resource guide](resource-generation.md), and [administrator setup](authorization.md).
