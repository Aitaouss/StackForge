// Run with pnpm on PATH. Both tarballs and every database must be test-only.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import execa from 'execa';

const [current, historical, provider = 'sqlite'] = process.argv.slice(2);
assert.ok(current && historical && ['sqlite', 'postgresql'].includes(provider),
  'Usage: node scripts/smoke-resource-package.mjs CURRENT_TARBALL V1.6.0_TARBALL [sqlite|postgresql]');
const base = await fs.mkdtemp(path.join(os.tmpdir(), 'stackforge-package-smoke-'));
const resolve = (filename) => path.resolve(filename);
const run = (file, args, cwd = base) => execa(file, args, { cwd, stdio: 'inherit' });
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function snapshot(root) {
  const files = {};
  async function collect(directory = '') {
    for (const entry of await fs.readdir(path.join(root, directory), { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const relative = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        files[relative] = 'directory';
        await collect(relative);
      } else files[relative] = hash(await fs.readFile(path.join(root, relative)));
    }
  }
  await collect();
  return files;
}

try {
  const packaged = (await execa('tar', ['-tzf', resolve(current)])).stdout.split('\n');
  assert.ok(packaged.every((name) => /^package\/(?:bin\/|dist\/|templates\/|README\.md$|CHANGELOG\.md$|docs\/|package\.json$|LICENSE)/.test(name)));
  assert.ok(packaged.every((name) => !/(?:\.stackforge-resource-|\.DS_Store|\.tsbuildinfo|\/\.env(?:\.local)?$)/.test(name)));
  for (const required of [
    'bin/create-stackforge-app.js', 'bin/stackforge.js', 'dist/src/resource/safe-write.js',
    'dist/src/resource/generate.js', 'templates/api/prisma/schema.prisma.ejs',
    ...['page.tsx', 'resource-crud.tsx', 'resource-form.tsx', 'service.ts', 'hooks.ts']
      .map((file) => `templates/resource/web/${file}.ejs`),
    'templates/web/src/components/ui/table.tsx.ejs', 'templates/web/src/components/ui/skeleton.tsx.ejs',
  ]) assert.ok(packaged.includes('package/' + required), required);
  const packedMetadata = JSON.parse((await execa('tar', ['-xOf', resolve(current), 'package/package.json'])).stdout);
  console.log(`Verified ${packaged.length} package entries`);

  const fresh = historical === 'fresh';
  const pinned = path.join(base, 'pinned');
  await fs.mkdir(pinned);
  await run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', resolve(fresh ? current : historical)], pinned);
  const historicalBin = path.join(pinned, 'node_modules/create-stackforge-app/bin/create-stackforge-app.js');
  if (!fresh) assert.equal(JSON.parse(await fs.readFile(path.join(pinned, 'node_modules/create-stackforge-app/package.json'))).version, '1.6.0');
  for (const preset of ['dashboard', 'minimal']) {
    const name = `${fresh ? 'fresh' : 'historical'}-${preset}`;
    await run('node', [historicalBin, name, '-y', '--no-install', '-p', preset, '-d', provider,
      preset === 'dashboard' ? '--docker' : '--no-docker', '-c', base]);
    const app = path.join(base, name);
    const packagePath = path.join(app, 'package.json');
    const pkg = JSON.parse(await fs.readFile(packagePath));
    pkg.devDependencies['create-stackforge-app'] = 'file:' + resolve(current);
    await fs.writeFile(packagePath, JSON.stringify(pkg, null, 2));
    if (provider === 'postgresql') {
      assert.ok(process.env.STACKFORGE_SMOKE_DATABASE_URL, 'Provide an isolated PostgreSQL test instance.');
      const url = new URL(process.env.STACKFORGE_SMOKE_DATABASE_URL);
      url.searchParams.set('schema', 'resource_smoke_' + randomUUID().replaceAll('-', '_'));
      const filename = path.join(app, 'apps/api/.env');
      const env = await fs.readFile(filename, 'utf8');
      await fs.writeFile(filename, env.replace(/^DATABASE_URL=.*$/m, () => 'DATABASE_URL=' + JSON.stringify(url.href)));
    }

    await run('pnpm', ['install', '--ignore-scripts'], app);
    for (const bin of ['stackforge', 'create-stackforge-app']) {
      assert.equal((await execa('pnpm', ['exec', bin, '--version'], { cwd: app })).stdout.trim(), packedMetadata.version);
    }
    assert.match((await execa('pnpm', ['exec', 'stackforge', 'g', 'resource', '--help'], { cwd: app })).stdout, /--with-ui/);
    const command = (resource, fields) => ['exec', 'stackforge', 'g', 'resource', resource, '--with-ui',
      ...fields.flatMap((field) => ['--field', field + ':required'])];
    const product = command('product', ['name:string', 'quantity:integer', 'score:number', 'price:decimal']);
    const before = await snapshot(app);
    const preview = await execa('pnpm', [...product, '--dry-run'], { cwd: app });
    assert.match(preview.stdout, /dashboard\/products\/page.tsx/);
    assert.deepEqual(await snapshot(app), before);
    await run('pnpm', product, app);
    const productService = path.join(app, 'apps/web/src/services/products.service.ts');
    const service = await fs.readFile(productService);
    await run('pnpm', command('category', ['label:string']), app);
    await run('pnpm', command('inventory', ['available:int', 'cost:decimal']), app);
    assert.deepEqual(await fs.readFile(productService), service);
    const after = await snapshot(app);
    const duplicate = await execa('pnpm', product, { cwd: app, reject: false });
    assert.equal(duplicate.exitCode, 1);
    assert.match(duplicate.stderr, /already registered|already export/);
    assert.deepEqual(await snapshot(app), after);
    const manifest = JSON.parse(await fs.readFile(path.join(app, 'stackforge.json')));
    assert.equal(manifest.schemaVersion, 2);
    assert.equal(manifest.stackforgeVersion, fresh ? packedMetadata.version : '1.6.0');
    assert.ok(manifest.generatedResources.every((resource) => resource.stackforgeVersion === packedMetadata.version));
    assert.deepEqual(manifest.generatedResources.map((record) => record.ui.path),
      ['/dashboard/products', '/dashboard/categories', '/dashboard/inventories']);
    await run('pnpm', ['--filter', './apps/api', 'exec', 'prisma', 'migrate', 'dev', '--name', 'phase5_resources'], app);
    await run('pnpm', ['--filter', './packages/contracts', 'run', 'build'], app);
    await run('pnpm', ['run', 'lint'], app);
    await run('pnpm', ['run', 'typecheck'], app);
    await run('pnpm', ['run', 'build'], app);
    await run('pnpm', ['run', 'test'], app);
    if (fresh) await run('pnpm', ['--filter', './apps/api', 'run', 'test:e2e'], app);
    await run(process.execPath, [new URL('./smoke-resource-browser.mjs', import.meta.url).pathname, app]);
    if (fresh && preset === 'dashboard') {
      await execa(process.execPath, [new URL('./smoke-resource-browser.mjs', import.meta.url).pathname, app], {
        cwd: base, stdio: 'inherit', env: { STACKFORGE_BROWSER_ADMIN: '1' },
      });
    }
    console.log(`Packaged CLI and browser passed for ${preset} with ${provider}`);
  }
} finally {
  await fs.rm(base, { recursive: true, force: true });
}
