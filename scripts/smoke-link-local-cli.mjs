import execa from "execa";
import fs from "fs-extra";
import path from "path";

const VENDOR_DIR = "stackforge-cli-pack";

export async function installSmokeCli(tarball, directory) {
  await fs.ensureDir(directory);
  await execa("npm", [
    "install", "--ignore-scripts", "--no-audit", "--no-fund",
    "--registry=https://registry.npmjs.org/", path.resolve(tarball),
  ], { cwd: directory });
  return path.join(directory, "node_modules/create-stackforge-app");
}

/**
 * Install the repo CLI from a packed .tgz under packages/ so host smokes and Docker
 * builds (frozen lockfile) both resolve create-stackforge-app before npm publish.
 */
export async function linkLocalCreateStackforgeApp(appDir, repoRoot, candidate) {
  const tarballName = candidate
    ? path.basename(candidate)
    : `create-stackforge-app-${(await fs.readJson(path.join(repoRoot, "package.json"))).version}.tgz`;
  const vendorDir = path.join(appDir, "packages", VENDOR_DIR);
  await fs.emptyDir(vendorDir);

  const tarballPath = path.join(vendorDir, tarballName);
  if (candidate) {
    await fs.copyFile(candidate, tarballPath);
  } else {
    await execa("npm", ["pack", "--pack-destination", vendorDir], {
      cwd: repoRoot,
      stdio: "pipe",
    });
  }
  if (!(await fs.pathExists(tarballPath))) {
    throw new Error(
      `Expected packed CLI at packages/${VENDOR_DIR}/${tarballName} after npm pack`,
    );
  }

  await fs.writeJson(
    path.join(vendorDir, "package.json"),
    {
      name: "@internal/stackforge-cli-pack",
      version: "0.0.0",
      private: true,
    },
    { spaces: 2 },
  );

  const pkgPath = path.join(appDir, "package.json");
  const pkg = await fs.readJson(pkgPath);
  pkg.devDependencies ??= {};
  pkg.devDependencies["create-stackforge-app"] =
    `file:packages/${VENDOR_DIR}/${tarballName}`;
  await fs.writeJson(pkgPath, pkg, { spaces: 2 });
}
