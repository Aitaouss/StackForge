const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const fixture = require("./published-cli-fixture.json");

const registry = "https://registry.npmjs.org/";
const name = "create-stackforge-app";
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "stackforge-parity-"));

try {
  const packed = JSON.parse(execFileSync("npm", [
    "pack", `${name}@${fixture.version}`, "--json", "--ignore-scripts", `--registry=${registry}`,
  ], { cwd: temporary, encoding: "utf8" }));
  assert.equal(packed.length, 1);
  assert.equal(packed[0].name, name);
  assert.equal(packed[0].version, fixture.version);
  const tarball = path.join(temporary, packed[0].filename);
  const bytes = fs.readFileSync(tarball);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), fixture.sha256);
  assert.equal("sha512-" + createHash("sha512").update(bytes).digest("base64"), fixture.integrity);

  execFileSync("npm", [
    "install", tarball, "--ignore-scripts", "--no-audit", "--no-fund", `--registry=${registry}`,
  ], { cwd: temporary, stdio: "inherit" });

  execFileSync(process.execPath, [
    "--test", "--test-name-pattern=published CLI parity", path.join(__dirname, "resource-builder.test.cjs"),
  ], {
    env: {
      ...process.env,
      STACKFORGE_REQUIRE_PUBLISHED_PARITY: "1",
      STACKFORGE_V170_INSTALL: temporary,
      STACKFORGE_V170_TARBALL: tarball,
    },
    stdio: "inherit",
  });
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
