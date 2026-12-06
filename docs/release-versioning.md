# Release versioning (create-stackforge-app)

## Semver

| Change | Bump |
|--------|------|
| Template bugfix, docs, non-breaking CLI | **patch** (e.g. 1.0.10 → 1.0.11) |
| New generated files, new optional flags, Phase 1A–C trust work | **minor** (e.g. 1.0 → 1.1) |
| Breaking generated layout (`apps/` move), auth model change (cookie refresh) | **major** (e.g. 1.x → 2.0) |

## Before every npm publish

1. Check `pnpm run build` and `pnpm run smoke:resource` locally. Update
   [tested-stack.md](./tested-stack.md) if template dependencies changed.
2. Prepare the release notes and commit the package version on `main`.
3. Confirm [CLI CI](../.github/workflows/ci.yml) and
   [Landing CI](../.github/workflows/landing-ci.yml) passed for that exact SHA.
4. Once a maintainer authorizes the release tag, run the rehearsal below.

## Run a release rehearsal

In GitHub Actions, open **npm release rehearsal**, choose **Run workflow** from
`main`, and enter the existing stable tag (for example, `v1.7.1`). The tag must
resolve to a commit reachable from remote `main` with an exact match to the
package name, version and repository URL. A version already present on npm
or an inconclusive registry response stops the run.

Both workflow definitions at the tagged commit must match those at the
dispatch commit. The latest eligible run for each workflow must pass every
required job on the exact tagged SHA. Eligible runs are pushes to `main` and,
for Landing CI, manual runs on the exact SHA from `main` or the release tag.
Pull request results, earlier commits, skipped jobs and missing results do
not qualify. If path filtering suppressed Landing CI, dispatch **Landing CI**
on the release tag, wait for both jobs, then rerun the rehearsal. If CLI CI is
missing, prepare a release commit that triggers its existing push workflow,
such as the intended package version change, and obtain fresh approval for the
candidate tag. If a partial rerun lacks any required job in its latest
attempt, use **Re-run all jobs**.

Download the workflow's `npm-candidate-<run>-<attempt>` artifact after the
`verify` job succeeds. It contains one tarball and `release-evidence.json`
with the commit, tag, packed manifest, inventory, SHA-256 and npm SHA-512
integrity. The workflow checks the archive digest during transfer, verifies
the inner tarball and evidence against the build job's outputs, and runs
the following acceptance matrix against that same tarball:

| Lane | SQLite | PostgreSQL | Coverage |
| --- | --- | --- | --- |
| Dashboard | Yes | Yes | Packaged CLI entry points, fresh scaffold, dry run, duplicate protection, generated contracts, API and web builds, HTTP authorization, Chromium CRUD and administrator navigation |
| Minimal | Yes | Yes | Packaged CLI entry points, fresh scaffold, dry run, duplicate protection, generated contracts, API and web builds, Minimal HTTP endpoint surface, Chromium login and CRUD |
| API-only | Yes | Yes | Packaged CLI entry points, fresh scaffold, UI rejection, backend generation and duplicate protection, contracts, API build, HTTP authorization |
| Historical | Yes | Yes | Hash-pinned published v1.6.0 Dashboard and Minimal scaffolds, resource generation before remediation, selective Dashboard remediation and authorization regression |
| Docker | | Dashboard | Packaged scaffold, Docker build and startup, API health, web login page, and Prisma Studio |

Generating a resource in a historical project leaves its authorization
implementation intact. The separate remediation test applies the documented
selective changes before checking the corrected Dashboard API.

Each lane verifies the tarball and its evidence before and after testing.
The matrix runs at most five lanes concurrently. Its Ubuntu PostgreSQL
services are disposable, and only the four web lanes install pinned Chromium.
Chromium uses a temporary profile and separate loopback ports for each app.
It bypasses service workers and verifies that the request interceptor blocks
a synthetic external request. Screenshots, temporary workspaces and fixture databases
are excluded from artifact uploads. Check the lane's job log and
`[acceptance] PASS` line for diagnostics and elapsed test time.

The final job requires all nine named jobs and their acceptance steps to have
succeeded in the same workflow attempt. If a lane fails, is cancelled, or is
missing from a partial rerun, inspect the logs and rerun the full workflow.
The final job rechecks the bytes, tag, exact-commit CI and registry before
declaring success. Artifacts expire after 14 days. A rebuilt archive is a new
candidate.

The existing v1.7.0 tag is a negative rehearsal case. Its historical
manifest lacks the new repository metadata, it predates Landing CI, and its
version is already published. An end-to-end hosted success needs an approved
future release tag with an unpublished version and both successful CI runs.

## Future stage-only Trusted Publishing

The rehearsal uses GitHub read permissions and public npm reads. npm
staging and publication require a separate approved change.

After that approval, configure the npm project's trusted publisher for
`Aitaouss/StackForge`, `release-npm.yml`, and the protected GitHub environment
chosen for this purpose. Allow staging only. Keep direct publish and
dist-tag management disabled. Use a GitHub-hosted runner, Node 22.14.0 or
newer and npm 11.15.0 or newer. Grant OIDC only to the protected staging
job. Keep build and package testing in separate jobs with no OIDC access.
Recheck the tag, exact CI evidence, version availability, and artifact
digests immediately before handing the verified tarball to npm staging.

A maintainer should download the staged bytes, compare both hashes to the
release evidence, then approve the specific staged package using npm 2FA.
Verify the public version, intended dist-tag, downloaded bytes and
provenance afterward. Investigate ambiguous stage or publish results before
retrying, including checking for an already staged candidate.

See [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) and
[npm staged publishing](https://docs.npmjs.com/staged-publishing/).

## stackforge.json

Each generate writes `stackforgeVersion` matching the published CLI version at generate time.
