import fs from 'node:fs/promises';
import path from 'node:path';

export const transactionDirectory = '.stackforge-resource-transaction';
export const lockDirectory = '.stackforge-resource-lock';

export function pathParts(relative: string): string[] {
  const parts = relative.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[\\:\0]/.test(part)) ||
      [transactionDirectory, lockDirectory].includes(parts[0].toLowerCase())) {
    throw new Error(`Unsafe project path: ${relative}`);
  }
  return parts;
}

export function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export async function inspectPath(root: string, relative: string) {
  const parts = pathParts(relative);
  let current = root;
  for (const [index, part] of parts.entries()) {
    const siblings = await fs.readdir(current);
    if (siblings.some((name) => name !== part && name.normalize('NFC').toLowerCase() === part.normalize('NFC').toLowerCase())) {
      throw new Error(`Case-related path collision: ${relative}`);
    }
    current = path.join(current, part);
    const stat = await fs.lstat(current).catch((error) => {
      if (missing(error)) return undefined;
      throw error;
    });
    if (!stat) return undefined;
    if (stat.isSymbolicLink() || (index < parts.length - 1 && !stat.isDirectory())) {
      throw new Error(`Unsafe symlink or parent in project path: ${relative}`);
    }
    if (index === parts.length - 1) return stat;
  }
}

export async function readProjectFile(root: string, relative: string) {
  const stat = await inspectPath(root, relative);
  if (!stat?.isFile() || stat.nlink !== 1) throw new Error(`Expected a regular project file: ${relative}`);
  return { bytes: await fs.readFile(path.join(root, relative)), mode: stat.mode & 0o777, stat };
}
