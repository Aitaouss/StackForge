import fs from 'fs-extra';
import path from 'path';
import type { StackforgeManifestV2 } from '../manifest.js';
import { patchNavigation, registerResourceNavigation } from './navigation.js';
import { inspectPath, pathParts } from './paths.js';
import { getTemplatePath } from '../utils/file.js';

const requiredFiles = [
  'app/layout.tsx',
  'app/(dashboard)/layout.tsx',
  'app/(dashboard)/dashboard/page.tsx',
  'proxy.ts',
  'services/api.ts',
  'components/providers.tsx',
  'components/query-provider.tsx',
  'contexts/auth-context.tsx',
  'components/ui/button.tsx',
  'components/ui/card.tsx',
  'components/ui/input.tsx',
  'components/ui/label.tsx',
  'components/ui/sonner.tsx',
];

function fail(message: string): never {
  throw new Error(`--with-ui: ${message}`);
}

function isInside(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

async function requirePath(root: string, target: string, directory = false): Promise<string> {
  const real = await fs.realpath(target).catch(() => fail(`Missing ${path.relative(root, target)}.`));
  if (!isInside(root, real)) fail(`Path resolves outside the expected root: ${target}.`);
  const stat = await fs.stat(real);
  if (directory ? !stat.isDirectory() : !stat.isFile()) fail(`Unexpected file type: ${target}.`);
  return real;
}

async function assertRouteAvailable(app: string, target: string[]): Promise<void> {
  async function visit(dir: string, remaining: string[], catchAll = false): Promise<void> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const filename = path.join(dir, entry.name);
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
      if (entry.isSymbolicLink()) fail(`Cannot verify symlinked route: ${path.relative(app, filename)}.`);
      if (/^(page|route)\.(tsx?|jsx?|mdx)$/.test(entry.name) && (!remaining.length || catchAll)) {
        fail(`Frontend route /${target.join('/')} conflicts with ${path.relative(app, filename)}.`);
      }
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('@') || /^\([^/]+\)$/.test(entry.name)) {
        await visit(filename, remaining, catchAll);
      } else if (entry.name.startsWith('(')) {
        fail(`Cannot verify intercepted route: ${path.relative(app, filename)}.`);
      } else if (catchAll || /^\[\[\.\.\..+\]\]$/.test(entry.name) || (remaining.length && /^\[\.\.\..+\]$/.test(entry.name))) {
        await visit(filename, [], true);
      } else if (remaining.length && (entry.name.toLowerCase() === remaining[0] || /^\[.+\]$/.test(entry.name))) {
        await visit(filename, remaining.slice(1));
      }
    }
  }
  await visit(app, target);
}

export async function preflightResourceUi(
  projectRoot: string,
  manifest: StackforgeManifestV2,
  plural: string,
) {
  if (manifest.schemaVersion !== 2) fail('Expected a StackForge schema-v2 manifest.');
  if (manifest.preset === 'api') {
    fail('This project has no supported web app. Omit --with-ui or use a Dashboard or Minimal project.');
  }
  if (manifest.preset !== 'dashboard' && manifest.preset !== 'minimal') {
    fail('Use a Dashboard or Minimal project.');
  }

  const root = await fs.realpath(projectRoot);
  if (
    typeof manifest.stackforgeVersion !== 'string' || !manifest.stackforgeVersion.trim() ||
    (manifest.database !== 'postgresql' && manifest.database !== 'sqlite') ||
    typeof manifest.docker !== 'boolean' ||
    typeof manifest.apps?.api !== 'string' || !manifest.apps.api.trim()
  ) {
    fail('Expected a valid schema-v2 manifest with version, database, Docker, and API settings.');
  }
  if (typeof manifest.apps.web !== 'string' || !manifest.apps.web.trim() || path.isAbsolute(manifest.apps.web)) {
    fail('Expected a project-relative apps.web path.');
  }
  const webPath = path.resolve(root, manifest.apps.web);
  if (webPath === root || !isInside(root, webPath)) fail('apps.web must stay inside the project.');
  pathParts(manifest.apps.web);
  if (!(await inspectPath(root, manifest.apps.web))?.isDirectory()) fail('Missing web application directory.');
  const web = await requirePath(root, webPath, true);
  const src = await requirePath(web, path.join(web, 'src'), true);
  const contractsPath = await requirePath(root, path.join(root, 'packages/contracts/package.json'));
  const { name: contractsName } = await fs.readJson(contractsPath);
  const { dependencies } = await fs.readJson(await requirePath(web, path.join(web, 'package.json')));
  if (
    typeof contractsName !== 'string' ||
    ![contractsName, 'next', 'axios', '@tanstack/react-query', 'sonner'].every((name) => dependencies?.[name])
  ) {
    fail('Expected Next.js, Axios, TanStack Query, Sonner, and the shared contracts dependency.');
  }

  for (const file of requiredFiles) await requirePath(src, path.join(src, file));

  const anchors = [
    ['app/layout.tsx', ['<Providers>']],
    ['proxy.ts', ['/dashboard/:path*']],
    ['services/api.ts', ['axios.create(', 'Authorization', 'export default api']],
    ['components/providers.tsx', ['<QueryProvider>', '<AuthProvider>', '<Toaster']],
    ['components/query-provider.tsx', ['QueryClientProvider']],
    ['contexts/auth-context.tsx', ['export function useAuth', 'logout']],
  ] as const;
  for (const [file, expected] of anchors) {
    const source = await fs.readFile(path.join(src, file), 'utf8');
    if (!expected.every((anchor) => source.includes(anchor))) fail(`Cannot recognize the scaffold integration in ${file}.`);
  }

  const uiRoot = await requirePath(src, path.join(src, 'components/ui'), true);
  for (const filename of ['table.tsx', 'skeleton.tsx']) {
    const target = path.join(uiRoot, filename);
    const existing = await fs.lstat(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (existing) {
      const source = await fs.readFile(await requirePath(uiRoot, target), 'utf8');
      const required = filename === 'table.tsx'
        ? ['Table', 'TableBody', 'TableCell', 'TableHead', 'TableHeader', 'TableRow']
        : ['Skeleton'];
      const exported = [...source.matchAll(/\bexport\s*\{([^}]*)\}|\bexport\s+(?:function|const)\s+(\w+)/g)]
        .flatMap((match) => match[2] ? [match[2]] : match[1].split(',').map((name) => name.trim().split(/\s+as\s+/).pop()));
      if (!required.every((name) => exported.includes(name))) fail(`Incompatible UI primitive ${filename}: missing required exports.`);
    } else if (!(await fs.pathExists(getTemplatePath('web', 'src', 'components', 'ui', `${filename}.ejs`)))) {
      fail(`Cannot supply missing UI primitive ${filename} from the bundled templates.`);
    }
  }

  const index = await requirePath(root, path.join(root, 'packages/contracts/src/index.ts'));
  const exports = await fs.readFile(index, 'utf8');
  const exportPath = new RegExp(`\\bfrom\\s*['"]\\./${plural}(?:\\.[cm]?[jt]s)?['"]`);
  if (exportPath.test(exports)) fail(`Shared contracts already export from ./${plural}.`);

  const layout = await fs.readFile(path.join(src, 'app/(dashboard)/layout.tsx'), 'utf8');
  const usesRegistry = layout.includes('<DashboardShell');
  if (!usesRegistry && !layout.includes('<DashboardHeader')) {
    fail('Cannot recognize the scaffold integration in app/(dashboard)/layout.tsx.');
  }
  if (usesRegistry) {
    await requirePath(src, path.join(src, 'components/dashboard-shell.tsx'));
    await requirePath(src, path.join(src, 'lib/dashboard-navigation.ts'));
  }
  const navigationFile = usesRegistry ? 'lib/resource-navigation.json' : 'components/dashboard-header.tsx';
  const navigation = await requirePath(src, path.join(src, navigationFile));
  const updateNavigation = usesRegistry ? registerResourceNavigation : patchNavigation;
  updateNavigation(await fs.readFile(navigation, 'utf8'), `/dashboard/${plural}`, plural);
  await assertRouteAvailable(await requirePath(src, path.join(src, 'app'), true), ['dashboard', plural]);
  return { src: path.relative(root, src).split(path.sep).join('/'), contractsName, navigationFile, updateNavigation };
}
