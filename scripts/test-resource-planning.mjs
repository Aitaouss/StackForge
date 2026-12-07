import assert from "node:assert/strict";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import execa from "execa";
import { planResourceGeneration } from "../dist/src/resource/generate.js";
import { patchNavigation } from "../dist/src/resource/navigation.js";
import { materializePlan, hash } from "../dist/src/resource/plan.js";
import { withResourceLock } from "../dist/src/resource/safe-write.js";

const headerPath = "apps/web/src/components/dashboard-header.tsx";
const options = { name: "product", fields: ["price:decimal:required"], dryRun: true };

async function scaffold(t, preset = "dashboard") {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), "stackforge-plan-"));
  t.after(() => fs.remove(parent));
  await execa("node", ["bin/create-stackforge-app.js", "plan-fixture",
    "-y", "--no-install", "--no-docker", "-d", "sqlite", "-p", preset, "-c", parent]);
  return fs.realpath(path.join(parent, "plan-fixture"));
}

for (const preset of ["dashboard", "minimal"]) {
  test(`${preset}: materializes backend and production frontend changes with the manifest last`, async (t) => {
    const cwd = await scaffold(t, preset);
    const manifestPath = path.join(cwd, "stackforge.json");
    const manifest = await fs.readJson(manifestPath);
    await fs.writeJson(manifestPath, { ...manifest, custom: { preserved: true } }, { spaces: 4 });
    const input = { ...options, cwd, withUi: true };
    const { plan } = await planResourceGeneration(input);
    const destinations = [
      'app/(dashboard)/dashboard/products/page.tsx',
      'components/resources/products/resource-crud.tsx',
      'components/resources/products/resource-form.tsx',
      'hooks/use-products.ts',
      'services/products.service.ts',
    ].map((relative) => 'apps/web/src/' + relative);
    for (const target of destinations) {
      const step = plan.changes.find((change) => change.path === target);
      assert.equal(step.action, "CREATE");
      assert.equal(step.proposedHash, hash(step.proposed));
      assert.ok(!(await fs.pathExists(path.join(cwd, target))));
    }
    const service = plan.changes.find((change) => change.path.endsWith('/services/products.service.ts')).proposed.toString();
    assert.match(service, /productWireRecordSchema/);
    assert.match(service, /from "@plan-fixture\/contracts"/);
    const schema = plan.changes.find((change) => change.path.endsWith("/schema.prisma"));
    assert.match(schema.proposed.toString(), /@@map\("products"\)/);
    assert.equal(schema.originalHash, hash(schema.original));
    const primitive = plan.changes.find((change) => change.path.endsWith("/table.tsx"));
    assert.equal(Boolean(primitive), preset === "minimal");
    if (primitive) assert.match(primitive.proposed.toString(), /TableHeader/);
    const nextManifest = plan.changes.at(-1);
    assert.equal(nextManifest.path, "stackforge.json");
    assert.deepEqual(nextManifest.original, await fs.readFile(manifestPath));
    const updated = JSON.parse(nextManifest.proposed);
    assert.equal(updated.schemaVersion, 2);
    assert.deepEqual(updated.custom, { preserved: true });
    assert.deepEqual(updated.generatedResources[0].ui, { path: "/dashboard/products" });

    const before = await fs.readFile(path.join(cwd, headerPath));
    const header = plan.changes.find((step) => step.path === headerPath);
    assert.deepEqual(header.original, before);
    assert.match(header.proposed.toString(), /NAV\.map\(/);
    assert.match(header.proposed.toString(), /NAV\.filter\(/);
    assert.match(header.proposed.toString(), /className="md:hidden"/);
    assert.match(header.proposed.toString(), /href="\/dashboard"/);

    // Exercise real production bytes without installing dependencies.
    if (preset === "minimal") {
      await withResourceLock(cwd, async (apply) => apply(plan));
      assert.match(await fs.readFile(path.join(cwd, destinations[0]), "utf8"), /<ResourceCrud/);
      assert.deepEqual(await fs.readJson(manifestPath), updated);
    }
  });
}

test("navigation preserves customized entries, unrelated edits, and sequential additions", async (t) => {
  const cwd = await scaffold(t);
  const stock = await fs.readFile(path.join(cwd, headerPath), "utf8");
  const custom = stock.replace("label: 'Overview'", "label: 'Custom overview'")
    .replace("] as const;", "  { href: '/dashboard/reports', label: 'Reports' },\n] as const;")
    .replace("Account menu", "Custom account menu");
  const first = patchNavigation(custom, "/dashboard/products", "Products");
  const second = patchNavigation(first, "/dashboard/orders", "Orders");
  for (const value of ["Custom overview", "Custom account menu", "Reports", "Products", "Orders"]) {
    assert.ok(second.includes(value));
  }
  assert.equal(second.match(/NAV\.filter/g).length, 1);
  assert.throws(() => patchNavigation(second, "/dashboard/orders", "Orders"), /already contains/);
  assert.throws(() => patchNavigation(custom.replace("NAV.map(", "custom.map("), "/dashboard/orders", "Orders"), /Cannot recognize/);
  assert.throws(() => patchNavigation(custom.replaceAll("<DropdownMenuSeparator />", ""), "/dashboard/orders", "Orders"), /Cannot recognize/);
  assert.throws(() => patchNavigation(custom + "\n" + stock, "/dashboard/orders", "Orders"), /Cannot recognize/);
});

test("planning rejects invalid paths, duplicate destinations, case collisions, and symlinks", async (t) => {
  const cwd = await scaffold(t);
  const create = (destination) => ({ path: destination, content: "generated" });
  for (const invalid of ["/tmp/outside", "../outside", "apps/../escape", "C:\\escape"]) {
    await assert.rejects(materializePlan(cwd, [create(invalid)]), /Unsafe project path/);
  }
  for (const [first, second] of [["same", "same"], ["New/a", "new/b"], ["one", "one/a"]]) {
    await assert.rejects(materializePlan(cwd, [create(first), create(second)]), /Duplicate or case-related/);
  }
  await assert.rejects(materializePlan(cwd, [create("STACKFORGE.JSON")]), /Case-related/);
  await assert.rejects(materializePlan(cwd, [create("stackforge.json")]), /Refusing to overwrite/);
  await assert.rejects(materializePlan(cwd, [create("stackforge.json/child")]), /Unsafe symlink or parent/);
  await fs.symlink(path.dirname(cwd), path.join(cwd, "escape"), "dir");
  await assert.rejects(materializePlan(cwd, [create("escape/child")]), /Unsafe symlink or parent/);
});

test("dry run rejects mapped tables, missing anchors, and contract export collisions", async (t) => {
  const cwd = await scaffold(t);
  const plan = () => planResourceGeneration({ ...options, cwd });
  const schema = path.join(cwd, "apps/api/prisma/schema.prisma");
  const original = await fs.readFile(schema);
  await fs.appendFile(schema, '\nmodel Legacy {\n  id String @id\n  @@map("products")\n}\n');
  await assert.rejects(plan, /Prisma table products already exists/);
  await fs.writeFile(schema, original);
  const barrel = path.join(cwd, "packages/contracts/src/index.ts");
  const index = await fs.readFile(barrel);
  await fs.appendFile(barrel, '\nexport { productSchema } from "./products.js";\n');
  await assert.rejects(plan, /contracts already export/);
  await fs.writeFile(barrel, index);
  const custom = path.join(cwd, "packages/contracts/src/custom.ts");
  await fs.writeFile(custom, "export const productWireRecordSchema = {};\nexport const productSchema = {};\n");
  await fs.appendFile(barrel, "\nexport * from './custom';\n");
  await assert.rejects(plan, /already export productSchema/);
  await fs.writeFile(barrel, index);

  const module = path.join(cwd, "apps/api/src/app.module.ts");
  const app = await fs.readFile(module, "utf8");
  await fs.writeFile(module, app.replace("    UsersModule,", "").replace("    AuthModule,", ""));
  const result = await execa("node", ["bin/stackforge.js", "g", "resource", "product",
    "--field", "price:decimal:required", "--dry-run", "-c", cwd], { reject: false });
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Could not patch app.module.ts/);
  assert.deepEqual(await fs.readFile(schema), original);
  await assert.rejects(fs.access(path.join(cwd, ".stackforge-resource-lock")));
});

test("App Router rejects dynamic, catch-all, and grouped route conflicts", async (t) => {
  const cwd = await scaffold(t);
  const app = path.join(cwd, "apps/web/src/app");
  for (const route of ["(legacy)/dashboard/(custom)/products", "dashboard/[slug]", "dashboard/[...parts]"]) {
    const target = path.join(app, route, "page.tsx");
    await fs.outputFile(target, "export default function Page() {}");
    await assert.rejects(planResourceGeneration({ ...options, cwd, withUi: true }), /Frontend route .* conflicts/);
    await fs.remove(target);
  }
});

test("production combined plan restores every original byte after faults across backend, UI and manifest", async (t) => {
  const cwd = await scaffold(t, "minimal");
  async function tree(directory = "") {
    const entries = [];
    for (const entry of await fs.readdir(path.join(cwd, directory), { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      entries.push(filename);
      if (entry.isDirectory()) entries.push(...await tree(filename));
      else entries.push(hash(await fs.readFile(path.join(cwd, filename))));
    }
    return entries;
  }

  const before = await tree();
  const { plan } = await planResourceGeneration({ ...options, cwd, withUi: true });
  for (const suffix of [
    'products.module.ts', 'packages/contracts/src/index.ts', 'products/page.tsx',
    'dashboard-header.tsx', 'stackforge.json',
  ]) {
    // Replan after restoration because safe replacement gives restored files new identities.
    const current = (await planResourceGeneration({ ...options, cwd, withUi: true })).plan;
    assert.deepEqual(current.changes.map(({ proposedHash }) => proposedHash), plan.changes.map(({ proposedHash }) => proposedHash));
    await assert.rejects(withResourceLock(cwd, (apply) => apply(current, (event, filename) => {
      if (event === 'after-write' && filename.endsWith(suffix)) throw new Error('production fixture fault');
    })), /production fixture fault/);
    assert.deepEqual(await tree(), before);
  }
});

test("rendered numeric conversion handles precision, empty values and numeric boundaries", async (t) => {
  const cwd = await scaffold(t);
  const { plan } = await planResourceGeneration({ ...options, cwd, withUi: true });
  const form = plan.changes.find(({ path }) => path.endsWith('/resource-form.tsx')).proposed.toString();
  const source = ts.createSourceFile('resource-form.tsx', form, ts.ScriptTarget.ES2020, true, ts.ScriptKind.TSX);
  const helpers = source.statements.filter((statement) =>
    (ts.isFunctionDeclaration(statement) && ['decimalSignature', 'convert'].includes(statement.name?.text)) ||
    (ts.isVariableStatement(statement) && statement.declarationList.declarations.some((item) => item.name.getText(source) === 'numeric')));
  assert.equal(helpers.length, 3);
  const script = ts.transpile(helpers.map((helper) => helper.getText(source)).join('\n') + '\nconvert;');
  const convert = runInNewContext(script);
  for (const [raw, type, expected] of [
    ['  keep spaces  ', 'string', '  keep spaces  '],
    ['0', 'int', 0], ['-2147483648', 'int', -2147483648], ['2147483647', 'int', 2147483647],
    ['-12.375', 'float', -12.375], ['0', 'float', 0],
    ['0.000', 'decimal', 0], ['-0.12500', 'decimal', -0.125], ['+0012.500e-1', 'decimal', 1.25],
    ['1e-25', 'decimal', 1e-25], ['9007199254740992', 'decimal', 9007199254740992],
  ]) assert.equal(convert(raw, type), expected);
  for (const [raw, type] of [
    ['', 'int'], ['1.5', 'int'], ['2147483648', 'int'], ['-2147483649', 'int'],
    ['1.00000000000000000001', 'int'], ['', 'float'], ['1e309', 'float'], ['Infinity', 'float'], ['NaN', 'float'],
    ['', 'decimal'], ['1.2.3', 'decimal'], ['1e-324', 'decimal'], ['9007199254740993', 'decimal'],
    ['0.123456789012345678901', 'decimal'], ['1e400', 'decimal'],
  ]) assert.throws(() => convert(raw, type));
});
