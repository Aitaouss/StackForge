import fs from 'fs-extra';
import path from 'path';
import type { StackforgeManifestV2 } from '../manifest.js';
import { getStackforgeVersion } from '../utils/stackforge-version.js';
import { info, success } from '../utils/logger.js';
import { patchContractsBarrel } from './codegen/contracts-barrel.js';
import { renderContractsFile } from './codegen/contracts.js';
import { renderPrismaModelBlock } from './codegen/prisma.js';
import {
  renderController,
  renderCreateDto,
  renderModule,
  renderService,
  renderServiceSpec,
  renderUpdateDto,
} from './codegen/nest.js';
import { resolveFields } from './fields.js';
import { resourceNaming, validateResourceName } from './naming.js';
import { hash, materializePlan, relativePath, validateCreate, validateDestinations } from './plan.js';
import type { FileChange, ReadPrecondition } from './plan.js';
import { frontendChanges } from './frontend-plan.js';
import { inspectPath, pathParts, readProjectFile } from './paths.js';
import { withResourceLock } from './safe-write.js';
import { preflightResourceUi } from './preflight-ui.js';
import type { GeneratedResourceRecord, GenerateResourceContext } from './types.js';

function patchAppModule(content: string, ctx: GenerateResourceContext): string {
  const { naming } = ctx;
  const importLine = `import { ${naming.pascal}Module } from './${naming.plural}/${naming.plural}.module';`;
  if (new RegExp(`\\b${naming.pascal}Module\\b`).test(content)) {
    throw new Error(`API module ${naming.pascal}Module already referenced in app.module.ts.`);
  }

  const authImport = /^import \{ AuthModule \} from '\.\/auth\/auth\.module';$/gm;
  const imports = [...content.matchAll(/^[ \t]*imports:\s*\[/gm)];
  const moduleStart = content.indexOf('@Module({');
  const anchor = imports[0]?.index ?? -1;
  const end = content.indexOf('\n  ],', anchor);
  if ([...content.matchAll(authImport)].length !== 1 || imports.length !== 1 ||
      moduleStart < 0 || anchor < moduleStart || end < anchor) {
    throw new Error('Could not patch app.module.ts: expected a unique AuthModule import and Nest imports array.');
  }
  const block = content.slice(anchor, end);
  const registration = /^    UsersModule,$/m.test(block) ? /^    UsersModule,$/gm : /^    AuthModule,$/gm;
  if ([...block.matchAll(registration)].length !== 1) {
    throw new Error('Could not patch app.module.ts: expected unique UsersModule or AuthModule registration.');
  }
  const patched = block.replace(registration, (line) => `${line}\n    ${naming.pascal}Module,`);
  const next = (content.slice(0, anchor) + patched + content.slice(end))
    .replace(authImport, (line) => `${line}\n${importLine}`);
  return next;
}

function patchManifest(
  raw: Record<string, unknown>,
  naming: ReturnType<typeof resourceNaming>,
  ui?: { path: string },
): Record<string, unknown> {
  const list = (raw.generatedResources ?? []) as GeneratedResourceRecord[];
  const entry: GeneratedResourceRecord = {
    name: naming.singular,
    plural: naming.plural,
    addedAt: new Date().toISOString().slice(0, 10),
    stackforgeVersion: getStackforgeVersion(),
    ...(ui ? { ui } : {}),
  };
  return {
    ...raw,
    generatedResources: [...list, entry],
  };
}

function patchSchema(schema: string, ctx: GenerateResourceContext): string {
  const { pascal, table } = ctx.naming;
  const uncommented = schema.replace(/("(?:[^"\\]|\\.)*")|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
    (_match, quoted: string | undefined) => quoted ?? '');
  for (const model of uncommented.matchAll(/\b(?:model|view)\s+(\w+)\s*\{((?:"(?:[^"\\]|\\.)*"|[^"}])*)\}/g)) {
    if (model[1].toLowerCase() === pascal.toLowerCase()) {
      throw new Error(`Prisma model ${pascal} already exists in schema.prisma.`);
    }
    const mapped = model[2].match(/@@map\s*\(\s*("(?:[^"\\]|\\.)*")\s*\)/);
    if ((mapped ? JSON.parse(mapped[1]) : model[1]).toLowerCase() === table.toLowerCase()) {
      throw new Error(`Prisma table ${table} already exists in schema.prisma.`);
    }
  }
  return `${schema.trimEnd()}\n\n${renderPrismaModelBlock(ctx)}\n`;
}

function backendChanges(ctx: GenerateResourceContext, reads: ReadPrecondition[]): FileChange[] {
  const { projectRoot, apiRoot, contractsRoot, naming } = ctx;
  const src = relativePath(projectRoot, path.join(apiRoot, 'src'));
  const resource = `${src}/${naming.plural}`;
  const contracts = relativePath(projectRoot, path.join(contractsRoot, 'src'));
  const generated = renderContractsFile(ctx);
  const barrel = `${contracts}/index.ts`;
  return [
    { path: `${resource}/${naming.plural}.module.ts`, content: renderModule(ctx) },
    { path: `${resource}/${naming.plural}.controller.ts`, content: renderController(ctx) },
    { path: `${resource}/${naming.plural}.service.ts`, content: renderService(ctx) },
    { path: `${resource}/dto/create-${naming.singular}.dto.ts`, content: renderCreateDto(ctx) },
    { path: `${resource}/dto/update-${naming.singular}.dto.ts`, content: renderUpdateDto(ctx) },
    { path: `${resource}/${naming.plural}.service.spec.ts`, content: renderServiceSpec(ctx) },
    { path: `${contracts}/${naming.plural}.ts`, content: generated },
    { path: relativePath(projectRoot, path.join(apiRoot, 'prisma/schema.prisma')), content: (bytes) => patchSchema(bytes.toString(), ctx) },
    { path: `${src}/app.module.ts`, content: (bytes) => patchAppModule(bytes.toString(), ctx) },
    {
      path: barrel,
      content: (bytes) => patchContractsBarrel(bytes.toString(), barrel, naming.plural, generated, async (modulePath) => {
        const candidates = modulePath.endsWith('.ts') ? [modulePath] : [`${modulePath}.ts`, `${modulePath}/index.ts`];
        for (const candidate of candidates) {
          if (!await inspectPath(projectRoot, candidate)) continue;
          const source = (await readProjectFile(projectRoot, candidate)).bytes;
          reads.push({ path: candidate, hash: hash(source) });
          return { path: candidate, content: source.toString() };
        }
        throw new Error(`Cannot resolve wildcard contract export: ${modulePath}.`);
      }),
    },
  ];
}

export type RunGenerateResourceOptions = {
  cwd: string;
  name: string;
  fields: string[];
  dryRun: boolean;
  withUi?: boolean;
};

export async function planResourceGeneration(options: RunGenerateResourceOptions) {
  const projectRoot = await fs.realpath(options.cwd);
  validateResourceName(options.name);
  const naming = resourceNaming(options.name);
  const fields = resolveFields(naming.singular, options.fields);
  const manifestOriginal = (await readProjectFile(projectRoot, 'stackforge.json')).bytes;
  const manifest = JSON.parse(manifestOriginal.toString()) as StackforgeManifestV2;
  if (manifest?.schemaVersion !== 2) throw new Error('stackforge g resource requires stackforge.json schemaVersion 2.');
  const web = options.withUi ? await preflightResourceUi(projectRoot, manifest, naming.plural) : undefined;
  const api = manifest.apps?.api;
  if (typeof api !== 'string' || !api) throw new Error('stackforge.json is missing apps.api path.');
  pathParts(api);
  const apiRoot = path.join(projectRoot, api);
  const contractsRoot = path.join(projectRoot, 'packages/contracts');
  if (!(await inspectPath(projectRoot, 'packages/contracts'))?.isDirectory()) {
    throw new Error('Missing packages/contracts. Use a StackForge monorepo project.');
  }
  const packagePath = `${api}/package.json`;
  const packageBytes = (await readProjectFile(projectRoot, packagePath)).bytes;
  const pkg = JSON.parse(packageBytes.toString());
  if (typeof pkg.name !== 'string' || !pkg.name.includes('/')) {
    throw new Error('Could not read npm scope from the API package.json.');
  }
  const checkManifest = (raw: Record<string, unknown>) => {
    const list = raw.generatedResources ?? [];
    if (!Array.isArray(list) || list.some((record) => !record || typeof record.name !== 'string' || typeof record.plural !== 'string')) {
      throw new Error('Invalid generatedResources in stackforge.json.');
    }
    if (list.some((record) => record.name.toLowerCase() === naming.singular || record.plural.toLowerCase() === naming.plural)) {
      throw new Error(`Resource "${naming.singular}" is already registered in stackforge.json.`);
    }
  };
  checkManifest(manifest as unknown as Record<string, unknown>);
  await validateCreate(projectRoot, `${api}/src/${naming.plural}`);
  const context: GenerateResourceContext = {
    projectRoot, apiRoot, contractsRoot, scope: pkg.name.split('/')[0], naming, fields,
    dryRun: options.dryRun, withUi: options.withUi,
  };
  const reads = [{ path: packagePath, hash: hash(packageBytes) }];
  const changes = backendChanges(context, reads);
  const frontend = web ? await frontendChanges(projectRoot, web.src, naming, fields, web.contractsName) : undefined;
  if (frontend) changes.push(...frontend);
  changes.push({
    path: 'stackforge.json',
    content: (bytes) => {
      if (!bytes.equals(manifestOriginal)) throw new Error('stackforge.json changed during planning.');
      const completedUi = frontend ? { path: `/dashboard/${naming.plural}` } : undefined;
      return JSON.stringify(patchManifest(JSON.parse(bytes.toString()), naming, completedUi), null, 2) + '\n';
    },
  });
  validateDestinations(changes.map((change) => change.path));
  return { plan: { ...await materializePlan(projectRoot, changes), reads }, api };
}

export async function runGenerateResource(options: RunGenerateResourceOptions): Promise<void> {
  const root = await fs.realpath(options.cwd);
  if (options.dryRun) {
    const { plan } = await planResourceGeneration({ ...options, cwd: root });
    for (const step of plan.changes) info(`${step.action}  ${step.path}`);
    return;
  }

  const api = await withResourceLock(root, async (apply) => {
    const { plan, api } = await planResourceGeneration({ ...options, cwd: root });
    await apply(plan);
    return api;
  });
  const naming = resourceNaming(options.name);
  success(`Generated resource "${naming.singular}" (${naming.plural}).`);
  if (options.withUi) {
    const apiFilter = "'" + ('./' + api).replace(/'/g, "'\\''") + "'";
    info(`API: /${naming.plural}`);
    info(`Dashboard: /dashboard/${naming.plural}`);
    info(`1. pnpm --filter ${apiFilter} exec prisma migrate dev --name add_${naming.singular}`);
    info('2. pnpm --filter ./packages/contracts run build');
    info('3. pnpm dev');
    return;
  }
  info(`Next: pnpm --filter ./apps/api exec prisma migrate dev --name add_${naming.singular}`);
  info('Then: pnpm --filter ./packages/contracts run build && pnpm dev');
}
