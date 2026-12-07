// Verify the documented selective merge in a stock published v1.6.0 Dashboard.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import execa from 'execa';
import { productFields, verifyResourceHttp } from './smoke-resource-http.mjs';
import { installSmokeCli } from './smoke-link-local-cli.mjs';

const [tarball, provider = 'sqlite'] = process.argv.slice(2);
assert.ok(tarball && ['sqlite', 'postgresql'].includes(provider), 'Pass the published v1.6.0 tarball and database provider.');
const databaseUrl = process.env.STACKFORGE_SMOKE_DATABASE_URL;
assert.ok(provider === 'sqlite' || databaseUrl, 'Provide a disposable PostgreSQL test database.');
const repo = fileURLToPath(new URL('..', import.meta.url));
const base = await fs.mkdtemp(path.join(os.tmpdir(), 'stackforge-remediation-'));
const workspace = 'remediation-fixture';
const app = path.join(base, 'old', workspace);
const reference = path.join(base, 'reference', workspace);
const api = path.join(app, 'apps/api');
const run = (command, args, cwd = app) => execa(command, args, { cwd, stdio: 'inherit' });

try {
  const published = await installSmokeCli(tarball, path.join(base, 'pinned'));
  const pkg = JSON.parse(await fs.readFile(path.join(published, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '1.6.0');
  const candidate = process.env.STACKFORGE_CANDIDATE_TARBALL;
  const cliRoot = candidate ? await installSmokeCli(candidate, path.join(base, 'candidate')) : repo;
  for (const [destination, bin] of [
    ['old', path.join(published, 'bin/create-stackforge-app.js')],
    ['reference', path.join(cliRoot, 'bin/create-stackforge-app.js')],
  ]) {
    const target = path.join(base, destination);
    await fs.mkdir(target);
    await run('node', [bin, workspace, '-y', '--no-install', '--no-docker', '-p', 'dashboard', '-d', provider, '-c', target], base);
  }
  if (candidate) {
    const minimal = path.join(base, 'legacy-minimal');
    await run('node', [path.join(published, 'bin/create-stackforge-app.js'), 'legacy-minimal',
      '-y', '--no-install', '--no-docker', '-p', 'minimal', '-d', provider, '-c', base], base);
    for (const [preset, directory] of [['dashboard', app], ['minimal', minimal]]) {
      const args = [path.join(cliRoot, 'bin/stackforge.js'), 'g', 'resource', 'compatibility',
        '--field', 'name:string:required', '--with-ui'];
      const auth = path.join(directory, 'apps/api/src/auth/auth.service.ts');
      const manifest = path.join(directory, 'stackforge.json');
      const originalAuth = await fs.readFile(auth);
      const originalManifest = await fs.readFile(manifest);
      const preview = await execa(process.execPath, [...args, '--dry-run'], { cwd: directory });
      assert.match(preview.stdout, /dashboard\/compatibilities\/page\.tsx/);
      assert.deepEqual(await fs.readFile(manifest), originalManifest);
      await run(process.execPath, args, directory);
      await fs.access(path.join(directory, 'apps/web/src/app/(dashboard)/dashboard/compatibilities/page.tsx'));
      const metadata = JSON.parse(await fs.readFile(manifest, 'utf8'));
      assert.equal(metadata.stackforgeVersion, '1.6.0');
      assert.deepEqual(await fs.readFile(auth), originalAuth);
      console.log('[compatibility] PASS published v1.6.0', preset, provider);
    }
  }

  if (provider === 'postgresql') {
    const url = new URL(databaseUrl);
    url.searchParams.set('schema', 'remediation_' + randomUUID().replaceAll('-', '_'));
    const envPath = path.join(api, '.env');
    const env = await fs.readFile(envPath, 'utf8');
    await fs.writeFile(envPath, env.replace(/^DATABASE_URL=.*$/m, () => 'DATABASE_URL=' + JSON.stringify(url.href)));
  }
  const configuredEnv = await fs.readFile(path.join(api, '.env'));
  const migrationBefore = await fs.readFile(path.join(api, 'prisma/migrations/20250319000000_init/migration.sql'));
  await run('pnpm', ['install', '--ignore-scripts']);
  await run('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], api);
  await execa('pnpm', ['exec', 'prisma', 'db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'], {
    cwd: api,
    input: "INSERT INTO users (id, email, name, password) VALUES ('migration-fixture', 'preexisting@example.test', 'Preserved legacy user', 'preexisting-fixture-hash');",
  });

  // The legacy UI merge uses the published scaffold with the original header and dependencies.
  const uiReference = path.join(base, 'legacy-ui-reference');
  await fs.mkdir(uiReference);
  await run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund',
    '--registry=https://registry.npmjs.org/', 'create-stackforge-app@1.7.0'], uiReference);
  await run('node', [path.join(uiReference, 'node_modules/create-stackforge-app/bin/create-stackforge-app.js'),
    workspace, '-y', '--no-install', '--no-docker', '-p', 'dashboard', '-d', provider, '-c', uiReference], base);

  const backendFiles = [
    'apps/api/src/auth/auth.service.ts', 'apps/api/src/auth/jwt.strategy.ts', 'apps/api/src/auth/roles.guard.ts',
    'apps/api/src/users/users.controller.ts', 'apps/api/src/users/users.module.ts', 'apps/api/scripts/create-admin.cjs',
    'apps/api/test/app.e2e-spec.ts', 'apps/api/prisma/migrations/20250320000000_user_roles/migration.sql',
    'packages/contracts/src/auth.ts',
  ];
  const legacyUiFiles = [
    'apps/web/src/app/(dashboard)/dashboard/page.tsx', 'apps/web/src/app/(dashboard)/dashboard/users/page.tsx',
    'apps/web/src/components/dashboard-header.tsx', 'apps/web/src/hooks/use-users.ts', 'apps/web/src/lib/query-keys.ts',
  ];
  for (const [source, files] of [[reference, backendFiles], [path.join(uiReference, workspace), legacyUiFiles]]) {
    for (const file of files) {
      await fs.mkdir(path.dirname(path.join(app, file)), { recursive: true });
      await fs.copyFile(path.join(source, file), path.join(app, file));
    }
  }
  const schemaPath = path.join(api, 'prisma/schema.prisma');
  const schema = await fs.readFile(schemaPath, 'utf8');
  assert.match(schema, /^  password  String$/m);
  await fs.writeFile(schemaPath, schema.replace(/^  password  String$/m, '  role      String   @default("USER")\n$&'));
  const apiPackage = path.join(api, 'package.json');
  const currentApi = JSON.parse(await fs.readFile(apiPackage, 'utf8'));
  const referenceApi = JSON.parse(await fs.readFile(path.join(reference, 'apps/api/package.json'), 'utf8'));
  currentApi.scripts['admin:create'] = referenceApi.scripts['admin:create'];
  await fs.writeFile(apiPackage, JSON.stringify(currentApi, null, 2) + '\n');
  if (candidate) {
    const workspacePackage = path.join(app, 'package.json');
    const workspaceManifest = JSON.parse(await fs.readFile(workspacePackage, 'utf8'));
    workspaceManifest.devDependencies['create-stackforge-app'] = 'file:' + path.resolve(candidate);
    await fs.writeFile(workspacePackage, JSON.stringify(workspaceManifest, null, 2) + '\n');
    await run('pnpm', ['install', '--ignore-scripts']);
  }
  assert.deepEqual(await fs.readFile(path.join(api, '.env')), configuredEnv);
  assert.deepEqual(await fs.readFile(path.join(api, 'prisma/migrations/20250319000000_init/migration.sql')), migrationBefore);

  await run('pnpm', ['--filter', currentApi.name, 'run', 'db:deploy']);
  await run('pnpm', ['--filter', currentApi.name, 'run', 'db:generate']);
  await run('node', [path.join(cliRoot, 'bin/stackforge.js'), 'g', 'resource', 'product',
    ...productFields.flatMap((field) => ['--field', field]), '--with-ui']);
  await run('pnpm', ['exec', 'prisma', 'migrate', 'dev', '--name', 'verify_remediated_resource'], api);
  for (const script of ['build', 'lint', 'typecheck']) await run('pnpm', ['run', script]);
  await run('pnpm', ['--filter', currentApi.name, 'run', 'test:e2e']);
  process.env.STACKFORGE_AUTHORIZATION_SMOKE = '1';
  await verifyResourceHttp(app, api, provider, 'dashboard');
  console.log('[remediation] PASS published v1.6.0 Dashboard', provider);
} finally {
  await fs.rm(base, { recursive: true, force: true });
}
