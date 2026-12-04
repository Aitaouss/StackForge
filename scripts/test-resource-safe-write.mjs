import assert from "node:assert/strict";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import execa from "execa";
import { materializePlan } from "../dist/src/resource/plan.js";
import { withResourceLock } from "../dist/src/resource/safe-write.js";

const lock = ".stackforge-resource-lock";
const transaction = ".stackforge-resource-transaction";
const frontend = "apps/web/src/app/(dashboard)/dashboard/products/page.tsx";
const backend = "apps/api/src/products/products.service.ts";
const navigation = "apps/web/src/components/dashboard-header.tsx";
const manifest = "stackforge.json";
const originalNavigation = Buffer.from([0x00, 0xff, 0x0d, 0x0a]);
const originalManifest = Buffer.from('{\r\n    "schemaVersion": 2\r\n}\r\n');
const proposedManifest = '{"schemaVersion":2,"generatedResources":[]}\n';
const changes = [
  { path: backend, content: "backend" },
  { path: frontend, content: "frontend fixture" },
  { path: navigation, content: () => "new navigation" },
  { path: manifest, content: () => proposedManifest },
];

async function fixture(t) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "stackforge-safe-write-"));
  t.after(() => fs.remove(tmp));
  const root = await fs.realpath(tmp);
  await fs.outputFile(path.join(root, navigation), originalNavigation);
  await fs.chmod(path.join(root, navigation), 0o640);
  await fs.writeFile(path.join(root, manifest), originalManifest);
  await fs.writeFile(path.join(root, "unrelated.txt"), "developer-owned");
  return root;
}

async function assertClean(root) {
  assert.deepEqual((await fs.readdir(root)).sort(), ["apps", manifest, "unrelated.txt"]);
  assert.deepEqual(await fs.readdir(path.join(root, "apps")), ["web"]);
  assert.deepEqual(await fs.readdir(path.join(root, path.dirname(navigation))), [path.basename(navigation)]);
  assert.equal(await fs.readFile(path.join(root, "unrelated.txt"), "utf8"), "developer-owned");
}

async function assertRolledBack(root) {
  await assertClean(root);
  assert.deepEqual(await fs.readFile(path.join(root, navigation)), originalNavigation);
  assert.deepEqual(await fs.readFile(path.join(root, manifest)), originalManifest);
  assert.equal((await fs.stat(path.join(root, navigation))).mode & 0o777, 0o640);
}

const applyPlan = (root, plan, checkpoint) =>
  withResourceLock(root, (apply) => apply(plan, checkpoint));

test("applies a combined plan with permissions, manifest last, and artifact cleanup", async (t) => {
  const root = await fixture(t);
  const plan = await materializePlan(root, changes);
  const applied = [];
  await applyPlan(root, plan, (event, target) => {
    if (event === "after-write") applied.push(target);
  });
  assert.deepEqual(applied, changes.map((change) => change.path));
  assert.equal(await fs.readFile(path.join(root, backend), "utf8"), "backend");
  assert.equal(await fs.readFile(path.join(root, frontend), "utf8"), "frontend fixture");
  assert.equal(await fs.readFile(path.join(root, navigation), "utf8"), "new navigation");
  assert.equal(await fs.readFile(path.join(root, manifest), "utf8"), proposedManifest);
  assert.equal((await fs.stat(path.join(root, navigation))).mode & 0o777, 0o640);
  assert.ok(!(await fs.pathExists(path.join(root, lock))));
  assert.ok(!(await fs.pathExists(path.join(root, transaction))));
  assert.deepEqual(await fs.readdir(path.join(root, path.dirname(navigation))), [path.basename(navigation)]);
});

for (const target of [backend, frontend, navigation, manifest]) {
  test(`rolls back an injected failure after writing ${target}`, async (t) => {
    const root = await fixture(t);
    await assert.rejects(applyPlan(root, await materializePlan(root, changes), (event, filename) => {
      if (event === "after-write" && filename === target) throw new Error("injected write failure");
    }), /injected write failure/);
    await assertRolledBack(root);
  });
}

test("revalidates edited bytes after taking the lock", async (t) => {
  const root = await fixture(t);
  const plan = await materializePlan(root, changes);
  await fs.writeFile(path.join(root, navigation), "external edit");
  await assert.rejects(applyPlan(root, plan), /File changed since planning/);
  await assertClean(root);
  assert.equal(await fs.readFile(path.join(root, navigation), "utf8"), "external edit");
});

test("exclusive creation preserves an intervening file and reports ambiguous recovery", async (t) => {
  const root = await fixture(t);
  const plan = await materializePlan(root, changes);
  await assert.rejects(applyPlan(root, plan, async (event, target) => {
    if (event === "before-exclusive-create" && target === frontend) {
      await fs.writeFile(path.join(root, frontend), "developer file", { flag: "wx" });
    }
  }), /EEXIST.*Recovery needs manual review/);
  assert.equal(await fs.readFile(path.join(root, frontend), "utf8"), "developer file");
  assert.ok(!(await fs.pathExists(path.join(root, backend))));
  await assert.rejects(withResourceLock(root, () => assert.fail("recovery must block")), /Recovery needs manual review/);
});

test("preserves externally modified generated bytes and unrelated files in owned directories", async (t) => {
  const root = await fixture(t);
  const external = path.join(path.dirname(backend), "developer.ts");
  await assert.rejects(applyPlan(root, await materializePlan(root, changes), async (event, target) => {
    if (event === "after-write" && target === backend) {
      await fs.writeFile(path.join(root, backend), "external edit");
      await fs.writeFile(path.join(root, external), "keep me");
      throw new Error("interrupt");
    }
  }), /external or ambiguous changes/);
  assert.equal(await fs.readFile(path.join(root, backend), "utf8"), "external edit");
  assert.equal(await fs.readFile(path.join(root, external), "utf8"), "keep me");
  assert.ok(await fs.pathExists(path.join(root, transaction, "journal.json")));
});

test("concurrent writers fail while a lock is active", async (t) => {
  const root = await fixture(t);
  let acquired;
  let release;
  const entered = new Promise((resolve) => { acquired = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  const first = withResourceLock(root, async () => {
    acquired();
    await held;
  });
  try {
    await entered;
    await assert.rejects(withResourceLock(root, () => assert.fail("acquired twice")), /possibly active/);
  } finally {
    release();
    await first;
  }
  await assertRolledBack(root);
});

const child = `
const { materializePlan } = require("./dist/src/resource/plan.js");
const { withResourceLock } = require("./dist/src/resource/safe-write.js");
const [root, interrupt, target, replacement] = process.argv.slice(1);
(async () => {
  const plan = await materializePlan(root, [
    { path: "generated/new.ts", content: "generated" },
    { path: "stackforge.json", content: () => replacement },
  ]);
  await withResourceLock(root, (apply) => apply(plan, (event, filename) => {
    if (event === interrupt && filename === target) process.exit(73);
  }));
})().catch((error) => { console.error(error); process.exit(1); });
`;

for (const [event, target] of [
  ["write-intent", "generated/new.ts"],
  ["after-write", "generated/new.ts"],
  ["after-write", manifest],
  ["committed", ""],
]) {
  test(`recovers subprocess interruption at ${event} ${target || "(final cleanup)"}`, async (t) => {
    const root = await fixture(t);
    const result = await execa("node", ["-e", child, root, event, target, proposedManifest], { reject: false });
    assert.equal(result.exitCode, 73, result.stderr);
    const journalPath = path.join(root, transaction, "journal.json");
    assert.equal((await fs.stat(journalPath)).mode & 0o777, 0o600);
    const journal = await fs.readJson(journalPath);
    assert.equal(journal.version, 1);
    assert.equal(journal.operations.at(-1).path, manifest);
    assert.deepEqual(Buffer.from(journal.operations.at(-1).original, "base64"), originalManifest);
    await assert.rejects(withResourceLock(root, () => assert.fail("stale lock removed automatically")), /apparently stale/);
    await fs.rename(path.join(root, lock), path.join(root, "reviewed-stale-lock"));
    await withResourceLock(root, async () => {});
    await fs.remove(path.join(root, "reviewed-stale-lock"));
    if (event === "committed") {
      assert.equal(await fs.readFile(path.join(root, manifest), "utf8"), proposedManifest);
      assert.equal(await fs.readFile(path.join(root, "generated/new.ts"), "utf8"), "generated");
      assert.ok(!(await fs.pathExists(path.join(root, transaction))));
    } else {
      await assertRolledBack(root);
    }
  });
}
