# Changelog

## v1.7.0 (release candidate, unpublished)

### Added

- Optional `--with-ui` generation for Dashboard and Minimal resources, including authenticated CRUD screens, TanStack Query hooks, and shared wire contracts.
- Database-backed USER and ADMIN roles, with a local `admin:create` command for Dashboard and API-only scaffolds.
- Materialized generation plans, project locking, and an interruption recovery journal.

### Changed

- Management APIs now require ADMIN. Login, session retrieval and profile update response contracts include the account role.
- Dry runs validate rendered changes and destination conflicts without writing the project tree. Full-stack generation prints API and dashboard routes, followed by the migration, contracts build and development commands.

### Fixed

- Ordinary authenticated users could list, create, read, update, and delete other accounts, including replacing another account’s password. Management operations now require authorization against the current database role.
- A late resource response from a superseded session could clear credentials after a newer sign-in. The generated resource client now discards stale responses.
- Generated frontend resource services validate UUID wire identifiers before constructing detail requests.

### Security

- Updating the CLI alone does not patch existing generated applications. Operators should follow the [existing-project remediation guide](docs/security-remediation.md).

### Compatibility

- Backend-only generation remains available across all presets. API-only projects reject `--with-ui`.
- Generic resource generation was verified with genuine v1.6.0 Dashboard and Minimal projects. New role and authorization templates apply to new scaffolds.
- SQLite and PostgreSQL remain supported. Decimal reads retain string values. Numeric writes are limited by JavaScript conversion and provider storage behavior.
