import { createHash } from 'node:crypto';
import path from 'node:path';
import { inspectPath, pathParts, readProjectFile } from './paths.js';

export type FileChange = {
  path: string;
  content: string | Buffer | ((original: Buffer) => string | Buffer | Promise<string | Buffer>);
};

export type MaterializedChange = {
  path: string;
  action: 'CREATE' | 'MODIFY';
  proposed: Buffer;
  proposedHash: string;
  original?: Buffer;
  originalHash?: string;
  mode?: number;
  identity?: { dev: number; ino: number };
};

export type ReadPrecondition = { path: string; hash: string };
export type ResourcePlan = { root: string; changes: MaterializedChange[]; reads?: ReadPrecondition[] };

export function hash(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function validateDestinations(paths: string[]): void {
  const seen = new Map<string, { spelling: string; leaf: boolean }>();
  for (const destination of paths) {
    const parts = pathParts(destination);
    for (const [index] of parts.entries()) {
      const spelling = parts.slice(0, index + 1).join('/');
      const key = spelling.normalize('NFC').toLowerCase();
      const leaf = index === parts.length - 1;
      const previous = seen.get(key);
      if (previous && (previous.spelling !== spelling || leaf || previous.leaf)) {
        throw new Error(`Duplicate or case-related planned path: ${spelling}`);
      }
      seen.set(key, { spelling, leaf });
    }
  }
}

export async function validateCreate(root: string, relative: string): Promise<void> {
  if (await inspectPath(root, relative)) {
    throw new Error(`Refusing to overwrite existing file: ${relative}`);
  }
}

export async function materializePlan(root: string, changes: FileChange[]): Promise<ResourcePlan> {
  validateDestinations(changes.map((change) => change.path));
  const materialized: MaterializedChange[] = [];
  for (const change of changes) {
    if (typeof change.content === 'function') {
      const { bytes, mode, stat } = await readProjectFile(root, change.path);
      const proposed = Buffer.from(await change.content(Buffer.from(bytes)));
      materialized.push({
        path: change.path, action: 'MODIFY', proposed, proposedHash: hash(proposed),
        original: bytes, originalHash: hash(bytes), mode, identity: { dev: stat.dev, ino: stat.ino },
      });
    } else {
      await validateCreate(root, change.path);
      const proposed = Buffer.from(change.content);
      materialized.push({ path: change.path, action: 'CREATE', proposed, proposedHash: hash(proposed) });
    }
  }
  return { root, changes: materialized };
}

export async function revalidateChange(root: string, change: MaterializedChange): Promise<void> {
  if (change.action === 'CREATE') return validateCreate(root, change.path);
  const { bytes, mode, stat } = await readProjectFile(root, change.path);
  if (hash(bytes) !== change.originalHash || mode !== change.mode ||
      stat.dev !== change.identity?.dev || stat.ino !== change.identity?.ino) {
    throw new Error(`File changed since planning: ${change.path}`);
  }
}

export function relativePath(root: string, absolute: string): string {
  return path.relative(root, absolute).split(path.sep).join('/');
}
