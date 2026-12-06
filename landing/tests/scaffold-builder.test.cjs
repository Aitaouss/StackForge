const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const ts = require("typescript");
const dir = path.join(__dirname, "../src/lib");
const load = (name) => {
  const source = fs.readFileSync(path.join(dir, name + ".ts"), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: path => load(path.slice(2)) });
  return exports;
};
const cli = load("build-create-command");
const setup = load("build-scaffold-steps");
let tested = 0;
for (const runner of ["npx", "pnpm"])
for (const pinVersion of [false, true])
for (const preset of ["dashboard", "minimal", "api"])
for (const database of ["postgresql", "sqlite"])
for (const docker of [false, true])
for (const install of [false, true])
for (const skipPrompts of [false, true]) {
  const cwd = "./Bob's project $HOME";
  const options = { runner, pinVersion, projectName: " Example App ", skipPrompts, preset, database, docker, install, cwd };
  const command = cli.buildCreateCommand(options, "1.6.0");
  const args = execFileSync("/bin/sh", ["-c", "set -- " + command + "; printf '%s\\0' \"$@\"" ]).toString().split("\0").slice(0, -1);
  const expected = [
    ...runner === "npx" ? ["npx"] : ["pnpm", "dlx"],
    "create-stackforge-app@" + (pinVersion ? "1.6.0" : "latest"),
    "example-app",
  ];
  if (skipPrompts) {
    expected.push("-y");
    if (preset !== "dashboard") expected.push("-p", preset);
    if (database !== "postgresql") expected.push("-d", database);
    if (!docker) expected.push("--no-docker");
    if (!install) expected.push("--no-install");
    expected.push("-c", cwd);
  }
  assert.deepEqual(args, expected);
  const steps = setup.buildScaffoldSteps(options);
  assert.equal(steps.some(step => step.command === "pnpm install"), !skipPrompts || !install);
  assert.equal(steps.some(step => step.command === "docker compose up -d postgres"), skipPrompts && docker && database === "postgresql");
  assert.ok(steps.some(step => step.command === "pnpm run db:setup"));
  assert.ok(steps.some(step => step.command === "pnpm dev"));
  tested++;
}
assert.equal(tested, 192);
console.log("Verified " + tested + " builder combinations, POSIX argument escaping, and configuration-specific setup steps.");
