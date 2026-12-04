import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import execa from 'execa';
import fs from 'fs-extra';

const repo = fileURLToPath(new URL('../', import.meta.url));
const baseline = await fs.readJson(path.join(repo, 'scripts/fixtures/resource-backend-v1.6.0.json'));
const fields = ['name:string:required', 'quantity:integer:required', 'score:number:required', 'price:decimal:required']
  .flatMap((field) => ['--field', field]);

async function scaffold(t, preset) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'stackforge-preflight-'));
  t.after(() => fs.remove(parent));
  await execa('node', [path.join(repo, 'bin/create-stackforge-app.js'), 'phase2-fixture',
    '-y', '--no-install', '--no-docker', '-d', 'sqlite', '-p', preset, '-c', parent]);
  return path.join(parent, 'phase2-fixture');
}

function resource(root, name = 'product', args = fields) {
  return execa('node', [path.join(repo, 'bin/stackforge.js'), 'g', 'resource', name, '-c', root, ...args],
    { reject: false });
}

async function snapshot(root) {
  const files = {};
  async function walk(relative) {
    const filename = path.join(root, relative);
    const stat = await fs.lstat(filename);
    if (stat.isDirectory()) {
      files[relative] = 'directory';
      for (const entry of (await fs.readdir(filename)).sort()) await walk(path.join(relative, entry));
    } else if (stat.isSymbolicLink()) {
      files[relative] = await fs.readlink(filename);
    } else {
      files[relative] = createHash('sha256').update(await fs.readFile(filename)).digest('hex');
    }
  }
  await walk('.');
  return files;
}

async function rejectsWithoutWriting(root, pattern, { name, args } = {}) {
  const before = await snapshot(root);
  const result = await resource(root, name, args);
  assert.equal(result.exitCode, 1, result.all ?? result.stderr);
  assert.match(result.stderr, pattern);
  assert.deepEqual(await snapshot(root), before);
}

test('backend-only dry run and write match the v1.6.0 reference', async (t) => {
  const root = await scaffold(t, 'dashboard');
  const help = await execa('node', [path.join(repo, 'bin/stackforge.js'), 'g', 'resource', '--help']);
  assert.match(help.stdout, /--with-ui[^;]*authenticated CRUD/);
  const before = await snapshot(root);
  const preview = await resource(root, 'product', [...fields, '--dry-run']);
  assert.equal(preview.exitCode, 0, preview.stderr);
  assert.deepEqual(preview.stdout.trim().split('\n'), baseline.plan.map(({ action, file }) => `ℹ ${action}  ${file}`));
  assert.deepEqual(await snapshot(root), before);
  const written = await resource(root);
  assert.equal(written.exitCode, 0, written.stderr);
  const after = await snapshot(root);
  const changedFiles = Object.keys(after).filter((file) => after[file] !== before[file] && after[file] !== 'directory');
  assert.deepEqual(changedFiles.sort(), Object.keys(baseline.files).sort());
  for (const [file, expected] of Object.entries(baseline.files)) {
    let contents = await fs.readFile(path.join(root, file), 'utf8');
    if (file === 'apps/api/prisma/schema.prisma') {
      // The new scaffold's starting User model has one additive column.
      assert.match(contents, /^  role      String   @default\("USER"\)$/m);
      contents = contents.replace('  role      String   @default("USER")\n', '');
    }
    if (file === 'stackforge.json') {
      const manifest = JSON.parse(contents);
      assert.match(manifest.generatedResources[0].addedAt, /^\d{4}-\d{2}-\d{2}$/);
      manifest.stackforgeVersion = '<version>';
      for (const entry of manifest.generatedResources) {
        entry.addedAt = '<date>';
        entry.stackforgeVersion = '<version>';
      }
      contents = JSON.stringify(manifest, null, 2) + '\n';
    }
    assert.equal(createHash('sha256').update(contents).digest('hex'), expected, file);
  }
  await rejectsWithoutWriting(root, /already registered/);
});

for (const preset of ['dashboard', 'minimal']) {
  test(`${preset}: --with-ui verifies the scaffold without writing`, async (t) => {
    const root = await scaffold(t, preset);
    assert.equal(await fs.pathExists(path.join(root, 'apps/web/src/components/ui/table.tsx')), preset === 'dashboard');
    const args = [...fields, '--with-ui'];
    const before = await snapshot(root);
    const preview = await resource(root, 'product', [...args, '--dry-run']);
    assert.equal(preview.exitCode, 0, preview.stderr);
    for (const destination of [
      'app/(dashboard)/dashboard/products/page.tsx',
      'components/resources/products/resource-crud.tsx',
      'components/resources/products/resource-form.tsx',
      'hooks/use-products.ts',
      'services/products.service.ts',
      'components/dashboard-header.tsx',
    ]) assert.ok(preview.stdout.includes(destination), destination);
    assert.ok(preview.stdout.includes('MODIFY  stackforge.json'));
    assert.equal(preview.stdout.includes('CREATE  apps/web/src/components/ui/table.tsx'), preset === 'minimal');
    assert.deepEqual(await snapshot(root), before);
    const primitive = path.join(root, 'apps/web/src/components/ui/table.tsx');
    const originalPrimitive = await fs.pathExists(primitive) ? await fs.readFile(primitive) : null;
    await fs.outputFile(primitive, 'export const Incompatible = null;');
    await rejectsWithoutWriting(root, /Incompatible UI primitive table.tsx/, { args });
    if (originalPrimitive) await fs.writeFile(primitive, originalPrimitive);
    else await fs.remove(primitive);
    for (const relative of ['services/products.service.ts', 'hooks/use-products.ts']) {
      const collision = path.join(root, 'apps/web/src', relative);
      await fs.outputFile(collision, '// owner file');
      await rejectsWithoutWriting(root, /Refusing to overwrite existing file/, { args });
      await fs.remove(collision);
    }

    const app = path.join(root, 'apps/web/src/app');
    const conflict = path.join(app, '(custom)/dashboard/(nested)/products/page.tsx');
    await fs.outputFile(conflict, 'export default function ProductPage() {}');
    await rejectsWithoutWriting(root, /Frontend route .* conflicts/, { args });
    await fs.remove(path.join(app, '(custom)'));

    const index = path.join(root, 'packages/contracts/src/index.ts');
    const originalIndex = await fs.readFile(index, 'utf8');
    await fs.appendFile(index, "\nexport * from './products';\n");
    await rejectsWithoutWriting(root, /contracts already export/, { args });
    await fs.writeFile(index, originalIndex);

    const nav = path.join(root, 'apps/web/src/components/dashboard-header.tsx');
    const header = await fs.readFile(nav, 'utf8');
    await fs.writeFile(nav, header.replace('NAV.map(', 'getNavigation().map('));
    await rejectsWithoutWriting(root, /Cannot recognize dashboard navigation/, { args });
    await fs.writeFile(nav, header.replace("{ href: '/dashboard', label: 'Overview' },",
      "{ href: '/dashboard', label: 'Overview' },\n  { href: '/dashboard/products', label: 'Products' },"));
    await rejectsWithoutWriting(root, /navigation already contains/, { args });

    const apiClient = path.join(root, 'apps/web/src/services/api.ts');
    await fs.remove(apiClient);
    await rejectsWithoutWriting(root, /Missing services[/\\]api\.ts/, { args });
    const backend = await resource(root);
    assert.equal(backend.exitCode, 0, backend.stderr);
  });
}

test('API-only rejects --with-ui and still supports backend generation', async (t) => {
  const root = await scaffold(t, 'api');
  await rejectsWithoutWriting(root, /Omit --with-ui/, { args: [...fields, '--with-ui'] });
  const backend = await resource(root);
  assert.equal(backend.exitCode, 0, backend.stderr);
  assert.equal(await fs.pathExists(path.join(root, 'apps/web')), false);
});

test('--with-ui rejects unsupported manifests and escaping web paths without writing', async (t) => {
  const root = await scaffold(t, 'dashboard');
  const manifestPath = path.join(root, 'stackforge.json');
  const manifest = await fs.readJson(manifestPath);
  const args = [...fields, '--with-ui'];
  await fs.writeJson(manifestPath, { ...manifest, schemaVersion: 1 });
  await rejectsWithoutWriting(root, /schemaVersion|schema v2|schema-v2/i, { args });
  await fs.writeJson(manifestPath, { ...manifest, docker: 'false' });
  await rejectsWithoutWriting(root, /valid schema-v2 manifest/, { args });
  await fs.writeJson(manifestPath, { ...manifest, apps: { ...manifest.apps, web: '../outside' } });
  await rejectsWithoutWriting(root, /apps.web must stay inside the project/, { args });
});

test('resource names, field definitions, and Prisma model collisions are rejected', async (t) => {
  const root = await scaffold(t, 'dashboard');
  await rejectsWithoutWriting(root, /reserved/, { name: 'user' });
  await rejectsWithoutWriting(root, /Invalid resource name/, { name: '../product' });
  await rejectsWithoutWriting(root, /Duplicate field/, { args: ['--field', 'name:string:required', '--field', 'name:int:required'] });
  await rejectsWithoutWriting(root, /reserved/, { args: ['--field', 'id:string:required'] });
  for (const field of ['name:boolean:required', 'name:string:optional', 'createdAt:string:required', 'updatedAt:string:required']) {
    await rejectsWithoutWriting(root, /Invalid --field/, { args: ['--field', field] });
  }
  await fs.appendFile(path.join(root, 'apps/api/prisma/schema.prisma'), '\nmodel Product {\n  id String @id\n}\n');
  await rejectsWithoutWriting(root, /Prisma model Product already exists/);
});
