const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { after, test } = require("node:test");

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "stackforge-engine-"));
after(() => fs.rmSync(temporary, { recursive: true, force: true }));
const lib = path.join(__dirname, "../src/lib");
execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--module", "commonjs",
  "--target", "ES2022", "--strict", "--skipLibCheck", "--outDir", temporary,
  path.join(lib, "build-resource-command.ts"), path.join(lib, "build-resource-steps.ts")]);
const { buildResourceCommand, pluralizeResource } = require(path.join(temporary, "build-resource-command.js"));
const { buildResourceSteps } = require(path.join(temporary, "build-resource-steps.js"));
const field = (id, name = id, type = "string") => ({ id, name, type });
const config = overrides => ({
  preset: "dashboard", resourceName: "product", fields: [field("name")],
  withUi: false, dryRun: false, cwd: "", ...overrides,
});
function valid(overrides) {
  const result = buildResourceCommand(config(overrides));
  assert.equal(result.valid, true, JSON.stringify(result));
  return result;
}
function invalid(overrides, input) {
  const result = buildResourceCommand(config(overrides));
  assert.equal(result.valid, false);
  assert.equal("command" in result, false);
  assert.ok(result.errors.some(error => error.input === input));
  return result.errors;
}

test("resource syntax rejects invalid names without normalization", () => {
  for (const resourceName of ["", " Product ", "Product", " product", "product ", "9product", "a-b", "a_b", "é", "product\n"]) {
    invalid({ resourceName }, "resourceName");
  }
  assert.equal(valid({ resourceName: "a9" }).plural, "a9s");
});

test("all reserved resources and stock plural rules", () => {
  for (const resourceName of ["auth", "user", "users", "health", "prisma", "common", "config", "app"]) {
    assert.match(invalid({ resourceName }, "resourceName")[0].message, /reserved/);
  }
  for (const [singular, plural] of Object.entries({
    bus: "buses", category: "categories", toy: "toys", y: "ys", gy: "gies",
    box: "boxs", person: "persons", class: "classes", day: "days",
  })) assert.equal(pluralizeResource(singular), plural);
  // The v1.7.0 reserve list has no valid singular whose plural alone is reserved.
});

test("field syntax, reserved fields and canonical types", () => {
  for (const name of ["", "_name", "9name", "my-name", "Name", " name ", "name\n", "id", "createdAt", "updatedAt"]) {
    invalid({ fields: [field("row", name)] }, "fieldName");
  }
  for (const type of ["integer", "number", "STRING", "bool", "enum", "nullable"]) {
    invalid({ fields: [field("row", "name", type)] }, "fieldType");
  }
  const types = ["string", "int", "float", "decimal"];
  assert.deepEqual(valid({ fields: types.map((type, i) => field(String(i), "field_" + i, type)) }).effectiveFields.map(x => x.type), types);
});

test("every duplicate row is identified across reorder and removal", () => {
  const rows = [field("r1", "name"), field("r2", "other"), field("r3", "name", "int"), field("r4", "name")];
  for (const entries of [rows, [...rows].reverse(), rows.slice(0, 3)]) {
    const duplicates = invalid({ fields: entries }, "fieldName");
    assert.deepEqual(duplicates.map(x => x.rowId), entries.filter(x => x.name === "name").map(x => x.id));
  }
  assert.deepEqual(valid({ fields: rows.slice(0, 2) }).effectiveFields.map(x => x.name), ["name", "other"]);
});

test("post defaults omit fields and explicit fields replace defaults", () => {
  const post = valid({ resourceName: "post", fields: [] });
  assert.equal(post.command, "pnpm exec stackforge g resource post");
  assert.deepEqual(post.effectiveFields, [
    { name: "title", type: "string", required: true },
    { name: "content", type: "string", required: true },
  ]);
  const explicit = valid({ resourceName: "post" });
  assert.deepEqual(explicit.effectiveFields.map(x => x.name), ["name"]);
  invalid({ fields: [] }, "fields");
});

test("preset compatibility, mode and expected stock routes and layers", () => {
  for (const preset of ["dashboard", "minimal", "api"]) {
    const preview = valid({ preset });
    assert.equal(preview.mode, "backend");
    assert.equal(preview.expected.dashboardRoute, undefined);
    assert.equal(preview.expected.contracts.includesUiWireSchema, false);
  }
  for (const preset of ["dashboard", "minimal"]) {
    const preview = valid({ preset, resourceName: "category", withUi: true });
    assert.equal(preview.mode, "full-stack");
    assert.equal(preview.expected.dashboardRoute, "/dashboard/categories");
    assert.deepEqual(preview.expected.prisma, { model: "Category", table: "categories" });
    assert.deepEqual(preview.expected.contracts, { path: "packages/contracts/src/categories.ts", includesUiWireSchema: true });
    assert.deepEqual(preview.expected.api.map(x => x.method + " " + x.path), [
      "GET /categories", "POST /categories", "GET /categories/:id", "PATCH /categories/:id", "DELETE /categories/:id",
    ]);
  }
  invalid({ preset: "api", withUi: true }, "withUi");
  invalid({ preset: "custom" }, "preset");
});

test("command serialization is deterministic and follows flag order", () => {
  const options = { fields: [field("x", "price", "decimal"), field("y", "name")], withUi: true, dryRun: true, cwd: "./workspace" };
  const preview = valid(options);
  assert.equal(preview.dryRun, true);
  assert.equal(preview.command, [
    "pnpm exec stackforge g resource product",
    "  --field price:decimal:required", "  --field name:string:required",
    "  --with-ui", "  --dry-run", "  --cwd=./workspace",
  ].join(" \\" + "\n"));
  assert.equal(valid({ ...options, preset: "minimal" }).command, preview.command);
  assert.doesNotMatch(valid({ cwd: "" }).command, /--cwd/);
  for (const cwd of ["x\0", "x\n", "x\u007f", "x\u0085", "x\t", "x\r"]) invalid({ cwd }, "cwd");
});

test("POSIX command passes exact argv with no interpolation", () => {
  fs.writeFileSync(path.join(temporary, "capture.cjs"), "process.stdout.write(JSON.stringify(process.argv.slice(2)));");
  for (const cwd of ["", "-x", "./relative", "/absolute path", "a'b", "café 雪", "  ", "~/app", "$HOME/app", "a; : $(printf changed) # & | `echo changed` *"]) {
    const preview = valid({ cwd, withUi: true, dryRun: true });
    const command = 'pnpm() { "$NODE_EXECUTABLE" "$CAPTURE_SCRIPT" "$@"; }\n' + preview.command;
    const actual = JSON.parse(execFileSync("/bin/sh", ["-c", command], {
      env: { ...process.env, NODE_EXECUTABLE: process.execPath, CAPTURE_SCRIPT: path.join(temporary, "capture.cjs") },
    }));
    assert.deepEqual(actual, ["exec", "stackforge", "g", "resource", "product",
      "--field", "name:string:required", "--with-ui", "--dry-run", ...(cwd ? ["--cwd=" + cwd] : [])]);
  }
});

test("write and dry-run guidance distinguish migration timing and cwd", () => {
  const steps = buildResourceSteps(valid());
  assert.deepEqual(steps.map(x => x.command), [
    "pnpm --filter './apps/api' exec prisma migrate dev --name add_product",
    "pnpm --filter ./packages/contracts run build", "pnpm dev",
  ]);
  assert.match(steps[0].description, /customized workspace/);
  for (const cwd of ["-leading", "-", "spaces and 'apostrophes", "雪", "$HOME", "~"]) {
    const workspace = fs.mkdirSync(path.join(temporary, cwd), { recursive: true });
    const enter = buildResourceSteps(valid({ cwd }))[0].command;
    const actual = execFileSync("/bin/sh", ["-c", enter + " && pwd -P"], { cwd: temporary }).toString().trimEnd();
    assert.equal(actual, fs.realpathSync(workspace));
  }
  const absolute = path.join(temporary, "-leading");
  assert.equal(buildResourceSteps(valid({ cwd: absolute }))[0].command, "cd " + absolute);
  const dry = buildResourceSteps(valid({ dryRun: true, cwd: "-leading" }));
  assert.ok(dry.every(x => x.command === undefined));
  assert.match(dry[1].description, /without --dry-run/);
});

const cliInstall = process.env.STACKFORGE_V170_INSTALL;
const tarball = process.env.STACKFORGE_V170_TARBALL;

const fixture = require("./published-cli-fixture.json");
if (process.env.STACKFORGE_REQUIRE_PUBLISHED_PARITY === "1") {
  assert.ok(cliInstall && tarball, "Published parity requires STACKFORGE_V170_INSTALL and STACKFORGE_V170_TARBALL");
}

test("published CLI parity and read-only dry runs across all presets", {
  skip: !cliInstall || !tarball ? "Set STACKFORGE_V170_INSTALL and STACKFORGE_V170_TARBALL to the verified npm install and tarball" : false,
}, async () => {
  const sha = createHash("sha256").update(fs.readFileSync(tarball)).digest("hex");
  assert.equal(sha, fixture.sha256);
  const packageDir = path.join(cliInstall, "node_modules/create-stackforge-app");
  const cli = path.join(packageDir, "bin/stackforge.js");
  const create = path.join(packageDir, "bin/create-stackforge-app.js");
  for (const file of ["bin/stackforge.js", "bin/create-stackforge-app.js", "dist/src/resource/generate.js",
    "dist/src/resource/fields.js", "dist/src/resource/naming.js"]) {
    assert.deepEqual(fs.readFileSync(path.join(packageDir, file)), execFileSync("tar", ["-xOf", tarball, "package/" + file]));
  }
  assert.equal(execFileSync(process.execPath, [cli, "--version"]).toString().trim(), fixture.version);
  const { parseFieldDefinition } = await import(pathToFileURL(path.join(packageDir, "dist/src/resource/fields.js")).href);
  for (const [alias, canonical] of [["integer", "int"], ["number", "float"]]) {
    assert.deepEqual(parseFieldDefinition("value:" + alias + ":required"), { name: "value", type: canonical, required: true });
  }

  function snapshot(dir) {
    return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).map(entry => {
      const filename = path.join(entry.parentPath ?? entry.path, entry.name);
      return [path.relative(dir, filename), entry.isDirectory() ? "directory" : createHash("sha256").update(fs.readFileSync(filename)).digest("hex")];
    }).sort();
  }

  let invocations = 0;
  for (const preset of ["dashboard", "minimal", "api"]) {
    const name = "fixture-" + preset;
    execFileSync(process.execPath, [create, name, "-y", "--no-install", "--no-docker", "--preset", preset,
      "--database", "sqlite", "--cwd", temporary], { stdio: "pipe" });
    const workspace = path.join(temporary, name);
    const before = snapshot(workspace);
    const dryRun = args => {
      invocations++;
      const result = spawnSync(process.execPath, [cli, "g", "resource", ...args, "--dry-run", "--cwd=" + workspace], { encoding: "utf8" });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      return result;
    };
    const candidates = [
      ["post", [], []],
      ["product", [field("qty", "quantity", "int"), field("score", "score", "float"), field("price", "price", "decimal"), field("name")], []],
      ["category", [field("name")], ["--with-ui"]],
      ["toy", [field("name")], []],
      ["bus", [field("name")], []],
      ["Book", [field("name")], []],
      ["user", [field("name")], []],
      ["book", [field("id")], []],
      ["book", [field("a", "name"), field("b", "name")], []],
      ["book", [], []],
    ];
    for (const [resourceName, fields, flags] of candidates) {
      const preview = buildResourceCommand(config({ preset, resourceName, fields, withUi: flags.includes("--with-ui"), dryRun: true }));
      const actual = dryRun([resourceName, ...fields.flatMap(x => ["--field", x.name + ":" + x.type + ":required"]), ...flags]);
      assert.equal(actual.status === 0, preview.valid, preset + "/" + resourceName + ": " + actual.stderr);
      if (preview.valid) {
        assert.ok(actual.stdout.includes(preview.expected.contracts.path));
        if (preview.expected.dashboardRoute) assert.ok(actual.stdout.includes(preview.expected.dashboardRoute + "/page.tsx"));
      }
    }
    for (const [alias, canonical] of [["integer", "int"], ["number", "float"]]) {
      const alternate = dryRun(["sample", "--field", "value:" + alias + ":required"]);
      const stock = dryRun(["sample", "--field", "value:" + canonical + ":required"]);
      assert.equal(alternate.status, 0);
      assert.equal(alternate.stdout, stock.stdout);
    }
    assert.deepEqual(snapshot(workspace), before);
  }
  assert.equal(invocations, 42);
  console.log(`Verified ${invocations} published CLI dry-run parity cases.`);
});
