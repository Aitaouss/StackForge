#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import execa from "execa";
import fs from "fs-extra";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { installSmokeCli, linkLocalCreateStackforgeApp } from "./smoke-link-local-cli.mjs";

import { availablePort, productFields, verifyResourceHttp, writeWireFixture } from "./smoke-resource-http.mjs";

const provider = process.argv[2] ?? "sqlite";
const preset = process.argv[3] ?? "dashboard";
if (!["dashboard", "minimal", "api"].includes(preset)) throw new Error("Use the dashboard, minimal, or api preset.");
const postgresUrl = process.env.STACKFORGE_SMOKE_DATABASE_URL;
if (provider !== "sqlite" && (provider !== "postgresql" || !postgresUrl)) {
  throw new Error("Use sqlite, or pass postgresql with STACKFORGE_SMOKE_DATABASE_URL for a disposable test database.");
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const tmpRoot = await fs.mkdtemp(
  path.join(os.tmpdir(), "stackforge-resource-smoke-"),
);
const appName = "smoke-resource-post";
const appDir = path.join(tmpRoot, appName);

function stackforge(args, cwd, { inherit = true } = {}) {
  return execa("pnpm", ["exec", "stackforge", ...args], {
    cwd,
    stdio: inherit ? "inherit" : "pipe",
    reject: false,
  });
}

async function readTrackedModifySnapshots(root) {
  const relPaths = [
    "apps/api/prisma/schema.prisma",
    "apps/api/src/app.module.ts",
    "packages/contracts/src/index.ts",
    "stackforge.json",
  ];
  const out = {};
  for (const rel of relPaths) {
    const absolute = path.join(root, rel);
    out[rel] = await fs.readFile(absolute, "utf-8");
  }
  return out;
}

async function assertSnapshotsUnchanged(root, before) {
  for (const [rel, content] of Object.entries(before)) {
    const after = await fs.readFile(path.join(root, rel), "utf-8");
    if (after !== content) {
      throw new Error(`Dry-run modified ${rel}`);
    }
  }
}

console.log(`\n[smoke:resource] temp dir: ${tmpRoot}\n`);

try {
  const candidate = process.env.STACKFORGE_CANDIDATE_TARBALL;
  const cliRoot = candidate ? await installSmokeCli(candidate, path.join(tmpRoot, "candidate")) : repoRoot;
  const scaffoldBin = path.join(cliRoot, "bin/create-stackforge-app.js");
  const withUi = Boolean(candidate) && preset !== "api";
  await execa(
    "node",
    [
      scaffoldBin,
      appName,
      "-y",
      "--no-install",
      "--no-docker",
      "--preset",
      preset,
      "--database",
      provider,
      "--cwd",
      tmpRoot,
    ],
    { cwd: repoRoot, stdio: "inherit" },
  );

  const apiDir = path.join(appDir, "apps", "api");
  if (provider === "postgresql") {
    const url = new URL(postgresUrl);
    url.searchParams.set("schema", `resource_smoke_${randomUUID().replaceAll("-", "_")}`);
    const envPath = path.join(apiDir, ".env");
    const env = await fs.readFile(envPath, "utf-8");
    await fs.writeFile(envPath, env.replace(/^DATABASE_URL=.*$/m, () => `DATABASE_URL=${JSON.stringify(url.href)}`));
  }

  if (candidate) {
    const pkgPath = path.join(appDir, "package.json");
    const pkg = await fs.readJson(pkgPath);
    pkg.devDependencies["create-stackforge-app"] = "file:" + path.resolve(candidate);
    await fs.writeJson(pkgPath, pkg, { spaces: 2 });
  } else {
    await linkLocalCreateStackforgeApp(appDir, repoRoot);
  }

  console.log("[smoke:resource] pnpm install…");
  await execa("pnpm", ["install"], { cwd: appDir, stdio: "inherit" });
  if (candidate) {
    const version = (await fs.readJson(path.join(cliRoot, "package.json"))).version;
    for (const bin of ["create-stackforge-app", "stackforge"]) {
      const result = await execa("pnpm", ["exec", bin, "--version"], { cwd: appDir });
      assert.equal(result.stdout, version);
    }
  }

  if (process.env.STACKFORGE_AUTHORIZATION_SMOKE === "1") {
    const migration = path.join(apiDir, "prisma/migrations/20250320000000_user_roles");
    const parked = path.join(tmpRoot, "role-migration");
    await fs.move(migration, parked);
    try {
      await execa("pnpm", ["exec", "prisma", "migrate", "deploy"], { cwd: apiDir, stdio: "inherit" });
      await execa("pnpm", ["exec", "prisma", "db", "execute", "--stdin", "--schema", "prisma/schema.prisma"], {
        cwd: apiDir,
        input: "INSERT INTO users (id, email, name, password) VALUES ('migration-fixture', 'preexisting@example.test', 'Preexisting fixture', 'preexisting-fixture-hash');",
      });
    } finally {
      await fs.move(parked, migration);
    }
  }

  if (preset === "api") {
    const before = await readTrackedModifySnapshots(appDir);
    const ui = await stackforge(["g", "resource", "post", "--with-ui"], appDir, { inherit: false });
    if (ui.exitCode === 0 || !ui.stderr.includes("Omit --with-ui")) throw new Error("Expected API-only UI rejection");
    await assertSnapshotsUnchanged(appDir, before);
  }
  console.log("[smoke:resource] initial db:setup…");
  await execa("pnpm", ["run", "db:setup"], { cwd: appDir, stdio: "inherit" });

  console.log("[smoke:resource] reserved field id must be rejected…");
  const reservedField = await stackforge(
    ["g", "resource", "item", "--field", "id:string:required"],
    appDir,
    { inherit: false },
  );
  if (reservedField.exitCode === 0) {
    throw new Error("expected --field id:string:required to fail");
  }

  console.log("[smoke:resource] int/float field dry-run…");
  const numericDryRun = await stackforge(
    [
      "g",
      "resource",
      "media",
      "--dry-run",
      "--field",
      "medianame:string:required",
      "--field",
      "impressions:int:required",
      "--field",
      "score:float:required",
    ],
    appDir,
  );
  if (numericDryRun.exitCode !== 0) {
    throw new Error("numeric field dry-run failed");
  }

  const beforeDryRun = await readTrackedModifySnapshots(appDir);

  console.log("[smoke:resource] pnpm exec stackforge g resource post --dry-run…");
  const dryRun = await stackforge(
    ["g", "resource", "post", "--dry-run"],
    appDir,
  );
  if (dryRun.exitCode !== 0) {
    throw new Error(`dry-run failed: ${dryRun.stderr ?? dryRun.stdout}`);
  }
  await assertSnapshotsUnchanged(appDir, beforeDryRun);

  console.log("[smoke:resource] contracts collision guard…");
  const decoyContracts = path.join(
    appDir,
    "packages",
    "contracts",
    "src",
    "notes.ts",
  );
  await fs.writeFile(decoyContracts, "// decoy\n", "utf-8");
  const collision = await stackforge(
    ["g", "resource", "note", "--field", "title:string:required"],
    appDir,
    { inherit: false },
  );
  if (collision.exitCode === 0) {
    throw new Error("expected collision when contracts file exists");
  }
  const decoyAfter = await fs.readFile(decoyContracts, "utf-8");
  if (decoyAfter !== "// decoy\n") {
    throw new Error("generator overwrote decoy contracts file");
  }
  await fs.remove(decoyContracts);

  console.log("[smoke:resource] pnpm exec stackforge g resource post…");
  const genPost = await stackforge(["g", "resource", "post"], appDir);
  if (genPost.exitCode !== 0) {
    throw new Error("post generation failed");
  }

  console.log("[smoke:resource] duplicate post generation must fail…");
  const dup = await stackforge(["g", "resource", "post"], appDir, {
    inherit: false,
  });
  if (dup.exitCode === 0) {
    throw new Error("duplicate post generation should fail");
  }

  console.log("[smoke:resource] custom resource note with explicit field…");
  const genNote = await stackforge(
    [
      "g",
      "resource",
      "note",
      "--field",
      "title:string:required",
    ],
    appDir,
  );
  if (genNote.exitCode !== 0) {
    throw new Error("note generation failed");
  }

  const productArgs = ["g", "resource", "product", ...productFields.flatMap((field) => ["--field", field]),
    ...(withUi ? ["--with-ui"] : [])];
  if (candidate) {
    const before = await readTrackedModifySnapshots(appDir);
    const preview = await stackforge([...productArgs, "--dry-run"], appDir, { inherit: false });
    assert.equal(preview.exitCode, 0, preview.stderr);
    if (withUi) assert.match(preview.stdout, /dashboard\/products\/page\.tsx/);
    await assertSnapshotsUnchanged(appDir, before);
  }
  const product = await stackforge(productArgs, appDir);
  if (product.exitCode !== 0) throw new Error("product generation failed");
  if (!withUi) await writeWireFixture(appDir, cliRoot);
  if (candidate) {
    const before = await readTrackedModifySnapshots(appDir);
    const duplicate = await stackforge(productArgs, appDir, { inherit: false });
    assert.equal(duplicate.exitCode, 1);
    assert.match(duplicate.stderr, /already registered|already export/);
    await assertSnapshotsUnchanged(appDir, before);
  }
  if (withUi) {
    for (const [name, fields] of [
      ["category", ["label:string:required"]],
      ["inventory", ["available:integer:required", "cost:decimal:required"]],
    ]) {
      const result = await stackforge(["g", "resource", name, ...fields.flatMap(field => ["--field", field]), "--with-ui"], appDir);
      assert.equal(result.exitCode, 0);
    }
  }

  console.log("[smoke:resource] prisma generate + migrate after generator…");
  await execa("pnpm", ["exec", "prisma", "generate"], {
    cwd: apiDir,
    stdio: "inherit",
  });
  await execa("pnpm", ["exec", "prisma", "migrate", "dev", "--name", "add_post"], {
    cwd: apiDir,
    stdio: "inherit",
  });
  await execa("pnpm", ["exec", "prisma", "migrate", "dev", "--name", "add_note"], {
    cwd: apiDir,
    stdio: "inherit",
  });

  console.log("[smoke:resource] contracts build…");
  await execa("pnpm", ["--filter", "./packages/contracts", "run", "build"], {
    cwd: appDir,
    stdio: "inherit",
  });

  console.log("[smoke:resource] API lint + typecheck + test…");
  await execa("pnpm", ["--filter", "./apps/api", "run", "lint"], {
    cwd: appDir,
    stdio: "inherit",
  });
  await execa("pnpm", ["--filter", "./apps/api", "run", "typecheck"], {
    cwd: appDir,
    stdio: "inherit",
  });
  const postSpec = path.join(
    appDir,
    "apps",
    "api",
    "src",
    "posts",
    "posts.service.spec.ts",
  );
  if (!(await fs.pathExists(postSpec))) {
    throw new Error("missing generated posts.service.spec.ts");
  }

  await execa("pnpm", ["--filter", "./apps/api", "run", "test"], {
    cwd: appDir,
    stdio: "inherit",
  });
  await execa(
    "pnpm",
    [
      "--filter",
      "./apps/api",
      "exec",
      "jest",
      "src/posts/posts.service.spec.ts",
      "--runInBand",
    ],
    { cwd: appDir, stdio: "inherit" },
  );

  const manifest = await fs.readJson(path.join(appDir, "stackforge.json"));
  if (!manifest.generatedResources?.some((r) => r.name === "post")) {
    throw new Error("stackforge.json missing generatedResources post entry");
  }
  if (!manifest.generatedResources?.some((r) => r.name === "note")) {
    throw new Error("stackforge.json missing generatedResources note entry");
  }

  await execa("pnpm", ["run", "build"], { cwd: apiDir, stdio: "inherit" });
  await verifyResourceHttp(appDir, apiDir, provider, preset);
  if (withUi) {
    const webDir = path.join(appDir, "apps/web");
    const apiPort = await availablePort();
    let webPort;
    do {
      webPort = await availablePort();
    } while (webPort === apiPort);
    const apiOrigin = `http://127.0.0.1:${apiPort}`;
    const webOrigin = `http://127.0.0.1:${webPort}`;
    for (const step of ["lint", "typecheck", "build"]) {
      await execa("pnpm", ["run", step], {
        cwd: webDir, stdio: "inherit",
        env: { NEXT_PUBLIC_API_URL: apiOrigin },
      });
    }
    const browser = path.join(__dirname, "smoke-resource-browser.mjs");
    const runBrowser = admin => execa(process.execPath, [browser, appDir], {
      stdio: "inherit",
      env: {
        STACKFORGE_BROWSER_ADMIN: admin ? "1" : "0",
        STACKFORGE_SCREENSHOTS: path.join(tmpRoot, "screenshots"),
        STACKFORGE_BROWSER_API_ORIGIN: apiOrigin,
        STACKFORGE_BROWSER_WEB_ORIGIN: webOrigin,
      },
    });
    await runBrowser(false);
    if (preset === "dashboard") await runBrowser(true);
    console.log("[smoke:resource] Chromium PASS", provider, preset);
  }

  console.log("\n[smoke:resource] PASS\n");
} catch (err) {
  console.error("\n[smoke:resource] FAIL");
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await fs.remove(tmpRoot).catch(() => {});
}
