import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { inspectPath, lockDirectory, missing, pathParts, readProjectFile, transactionDirectory } from './paths.js';
import { hash, revalidateChange, validateDestinations } from './plan.js';
import type { ResourcePlan } from './plan.js';

type Identity = { dev: number; ino: number };
type Operation = {
  path: string;
  action: 'CREATE' | 'MODIFY';
  original?: string;
  originalHash?: string;
  proposedHash: string;
  mode?: number;
  staged?: Identity;
  backup?: Identity;
};
type Journal = {
  version: 1;
  id: string;
  state: 'preparing' | 'applying' | 'committed' | 'rolled-back';
  started: number;
  directories: { path: string; identity?: Identity }[];
  operations: Operation[];
};
type Checkpoint = (event: string, target: string) => void | Promise<void>;

function identity(stat: Identity): Identity {
  return { dev: stat.dev, ino: stat.ino };
}

function same(actual: Identity, expected?: Identity): boolean {
  return Boolean(expected && actual.dev === expected.dev && actual.ino === expected.ino);
}

async function writePrivate(filename: string, bytes: Buffer | string, mode = 0o600) {
  const handle = await fs.open(filename, 'wx', 0o600);
  try {
    await handle.writeFile(bytes);
    await handle.chmod(mode);
    await handle.sync();
    return identity(await handle.stat());
  } finally {
    await handle.close();
  }
}

async function save(work: string, journal: Journal): Promise<void> {
  const next = path.join(work, 'journal.next');
  await writePrivate(next, JSON.stringify(journal));
  await fs.rename(next, path.join(work, 'journal.json'));
}

function temporary(operation: Operation, journal: Journal, index: number, backup = false): string {
  const slash = operation.path.lastIndexOf('/');
  return operation.path.slice(0, slash + 1) + `.stackforge-${journal.id}-${index}${backup ? '-restore' : ''}.tmp`;
}

async function unlinkOwned(root: string, relative: string, owner?: Identity, expectedHash?: string): Promise<void> {
  const stat = await inspectPath(root, relative);
  if (!stat) return;
  if (!stat.isFile() || !same(stat, owner) ||
      (expectedHash && hash(await fs.readFile(path.join(root, relative))) !== expectedHash)) {
    throw new Error(`Ownership or contents are ambiguous: ${relative}`);
  }
  await fs.unlink(path.join(root, relative));
}

async function ensureParents(root: string, work: string, journal: Journal, relative: string): Promise<void> {
  const parts = pathParts(relative).slice(0, -1);
  for (let index = 1; index <= parts.length; index++) {
    const parent = parts.slice(0, index).join('/');
    const stat = await inspectPath(root, parent);
    if (stat?.isDirectory()) continue;
    if (stat) throw new Error(`Expected a directory: ${parent}`);
    const directory: Journal['directories'][number] = { path: parent };
    journal.directories.push(directory);
    await save(work, journal);
    const absolute = path.join(root, parent);
    await fs.mkdir(absolute);
    directory.identity = identity(await fs.lstat(absolute));
    await save(work, journal);
  }
}

async function readJournal(work: string): Promise<Journal | undefined> {
  const journalFile = path.join(work, 'journal.json');
  const stat = await fs.lstat(journalFile).catch((error) => {
    if (missing(error)) return undefined;
    throw error;
  });
  if (!stat) return undefined;
  if (!stat.isFile() || stat.nlink !== 1 || stat.mode & 0o077) throw new Error('Unsafe resource journal file.');
  const journal = JSON.parse(await fs.readFile(journalFile, 'utf8')) as Journal;
  if (journal.version !== 1 || !/^[0-9a-f-]{36}$/.test(journal.id) ||
      !['preparing', 'applying', 'committed', 'rolled-back'].includes(journal.state) ||
      !Array.isArray(journal.operations) || !Array.isArray(journal.directories) ||
      !Number.isInteger(journal.started) || journal.started < 0 || journal.started > journal.operations.length) {
    throw new Error('Unrecognized resource journal. Preserve it for manual recovery.');
  }
  validateDestinations(journal.operations.map((operation) => operation.path));
  for (const operation of journal.operations) {
    if (!/^[a-f0-9]{64}$/.test(operation.proposedHash) ||
        (operation.action !== 'CREATE' && operation.action !== 'MODIFY') ||
        (operation.action === 'MODIFY' && (
          typeof operation.original !== 'string' || hash(Buffer.from(operation.original, 'base64')) !== operation.originalHash ||
          !Number.isInteger(operation.mode) || operation.mode! < 0 || operation.mode! > 0o777
        ))) throw new Error('Invalid resource journal operation.');
  }
  for (const directory of journal.directories) {
    pathParts(directory.path);
    if (!journal.operations.some((operation) => operation.path.startsWith(directory.path + '/'))) {
      throw new Error('Invalid resource journal directory.');
    }
  }
  return journal;
}

async function cleanup(work: string): Promise<void> {
  const entries = await fs.readdir(work, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !/^(journal\.(json|next)|\d+\.(new|old))$/.test(entry.name)) {
      throw new Error(`Unexpected transaction artifact: ${entry.name}`);
    }
  }
  for (const entry of entries) {
    if (entry.name !== 'journal.json') await fs.unlink(path.join(work, entry.name));
  }
  if (entries.some((entry) => entry.name === 'journal.json')) await fs.unlink(path.join(work, 'journal.json'));
  await fs.rmdir(work);
}

async function rollback(root: string, work: string, journal: Journal): Promise<void> {
  const failures: string[] = [];
  for (let index = journal.started - 1; index >= 0; index--) {
    const operation = journal.operations[index];
    try {
      const absolute = path.join(root, operation.path);
      const next = temporary(operation, journal, index);
      const restore = temporary(operation, journal, index, true);
      const stat = await inspectPath(root, operation.path);
      if (stat && !stat.isFile()) throw new Error('Destination is no longer a regular file.');
      if (stat) {
        const current = hash(await fs.readFile(absolute));
        if (same(stat, operation.staged) && current === operation.proposedHash &&
            (operation.mode === undefined || (stat.mode & 0o777) === operation.mode)) {
          if (operation.action === 'CREATE') {
            const latest = await inspectPath(root, operation.path);
            if (!latest || !same(latest, stat) || hash(await fs.readFile(absolute)) !== current) {
              throw new Error('Destination changed during recovery.');
            }
            await fs.unlink(absolute);
          } else {
            const source = path.join(work, `${index}.old`);
            const backup = await fs.lstat(source);
            if (!backup.isFile() || !same(backup, operation.backup) ||
                hash(await fs.readFile(source)) !== operation.originalHash ||
                (backup.mode & 0o777) !== operation.mode) throw new Error('Invalid original-byte backup.');
            const existing = await inspectPath(root, restore);
            if (existing && !same(existing, operation.backup)) throw new Error('Restore path was occupied.');
            if (!existing) await fs.link(source, path.join(root, restore));
            const latest = await inspectPath(root, operation.path);
            if (!latest || !same(latest, stat) || hash(await fs.readFile(absolute)) !== current ||
                (latest.mode & 0o777) !== operation.mode) throw new Error('Destination changed during recovery.');
            await fs.rename(path.join(root, restore), absolute);
          }
        } else if (operation.action !== 'MODIFY' || current !== operation.originalHash ||
            (stat.mode & 0o777) !== operation.mode) {
          throw new Error('Destination has external or ambiguous changes. File preserved.');
        }
      } else if (operation.action === 'MODIFY') {
        throw new Error('Edited file is missing. Recovery requires manual review.');
      }
      await unlinkOwned(root, next, operation.staged, operation.proposedHash);
      await unlinkOwned(root, restore, operation.backup, operation.originalHash);
    } catch (error) {
      failures.push(`${operation.path}: ${(error as Error).message}`);
    }
  }

  for (const directory of [...journal.directories].reverse()) {
    try {
      const stat = await inspectPath(root, directory.path);
      if (!stat) continue;
      if (!stat.isDirectory() || !same(stat, directory.identity)) throw new Error('Directory ownership is ambiguous.');
      await fs.rmdir(path.join(root, directory.path));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOTEMPTY') {
        failures.push(`${directory.path}: ${(error as Error).message}`);
      }
    }
  }
  if (failures.length) throw new Error(`Recovery needs manual review in ${transactionDirectory}. ${failures.join(' | ')}`);
  journal.state = 'rolled-back';
  await save(work, journal);
}

async function recover(root: string): Promise<void> {
  const work = path.join(root, transactionDirectory);
  const stat = await fs.lstat(work).catch((error) => {
    if (missing(error)) return undefined;
    throw error;
  });
  if (!stat) return;
  if (!stat.isDirectory() || stat.mode & 0o077) throw new Error(`Unsafe resource journal directory: ${work}`);
  const pending = path.join(work, 'journal.next');
  const next = await fs.lstat(pending).catch((error) => {
    if (missing(error)) return undefined;
    throw error;
  });
  if (next && (!next.isFile() || next.nlink !== 1 || next.mode & 0o077)) {
    throw new Error(`Unsafe pending journal update: ${pending}`);
  }
  // A pending update was never committed. Every target mutation depends on a prior committed intent.
  const journal = await readJournal(work);
  if (!journal && (await fs.readdir(work)).some((entry) => entry !== 'journal.next')) {
    throw new Error(`Missing resource journal. Preserve ${work} for manual recovery.`);
  }
  if (next) await fs.unlink(pending);
  if (journal?.state === 'applying') await rollback(root, work, journal);
  await cleanup(work);
}

export async function withResourceLock<T>(
  root: string,
  action: (apply: (plan: ResourcePlan, checkpoint?: Checkpoint) => Promise<void>) => Promise<T>,
): Promise<T> {
  root = await fs.realpath(root);
  const lock = path.join(root, lockDirectory);
  const ownerFile = path.join(lock, 'owner.json');
  try {
    await fs.mkdir(lock, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    let status = 'unverified';
    const stat = await fs.lstat(lock);
    if (stat.isDirectory() && !(stat.mode & 0o077)) {
      try {
        const ownerStat = await fs.lstat(ownerFile);
        if (!ownerStat.isFile() || ownerStat.nlink !== 1 || ownerStat.mode & 0o077) throw new Error('Unsafe owner record');
        const owner = JSON.parse(await fs.readFile(ownerFile, 'utf8'));
        if (owner.host === os.hostname() && Number.isSafeInteger(owner.pid) && owner.pid > 0) {
          try {
            process.kill(owner.pid, 0);
            status = 'possibly active';
          } catch (probe) {
            if ((probe as NodeJS.ErrnoException).code === 'ESRCH') status = 'apparently stale';
          }
        }
      } catch { /* Leave malformed or incomplete locks alone. */ }
    }
    throw new Error(`Resource lock is ${status}: ${lock}. Confirm no writer is active before moving the lock directory aside, then rerun to recover. Keep the transaction journal in place.`);
  }
  const lockIdentity = identity(await fs.lstat(lock));
  let ownerIdentity: Identity | undefined;
  let application: Promise<void> | undefined;
  let active = true;
  try {
    ownerIdentity = await writePrivate(ownerFile, JSON.stringify({
      id: randomUUID(), pid: process.pid, host: os.hostname(), startedAt: new Date().toISOString(),
    }));
    await recover(root);
    return await action((plan, checkpoint) => {
      if (!active || application) throw new Error('Resource lock can apply one plan while held.');
      if (plan.root !== root) throw new Error('Materialized plan belongs to a different project.');
      application = applyResourcePlan(plan, checkpoint);
      return application;
    });
  } finally {
    active = false;
    // Hold the lock until any launched write settles.
    await application?.catch(() => {});
    const currentLock = await fs.lstat(lock);
    if (!currentLock.isDirectory() || !same(currentLock, lockIdentity)) {
      throw new Error(`Resource lock changed while held. Review ${lock}.`);
    }
    if (ownerIdentity) {
      const owner = await fs.lstat(ownerFile);
      if (!owner.isFile() || !same(owner, ownerIdentity)) {
        throw new Error(`Resource lock owner changed while held. Review ${lock}.`);
      }
      await fs.unlink(ownerFile);
    }
    await fs.rmdir(lock);
  }
}

async function applyResourcePlan(plan: ResourcePlan, checkpoint?: Checkpoint): Promise<void> {
  const { root, changes } = plan;
  if (await fs.realpath(root) !== root) throw new Error('Project root changed since planning.');
  validateDestinations(changes.map((change) => change.path));
  const manifest = changes.findIndex((change) => change.path === 'stackforge.json');
  if (manifest !== -1 && manifest !== changes.length - 1) throw new Error('The manifest must be written last.');
  for (const change of changes) {
    if (hash(change.proposed) !== change.proposedHash ||
        (change.action === 'MODIFY' && (!change.original || hash(change.original) !== change.originalHash))) {
      throw new Error(`Invalid materialized bytes: ${change.path}`);
    }
    await revalidateChange(root, change);
  }

  for (const read of plan.reads ?? []) {
    if (hash((await readProjectFile(root, read.path)).bytes) !== read.hash) {
      throw new Error(`Read dependency changed since planning: ${read.path}`);
    }
  }

  const work = path.join(root, transactionDirectory);
  await fs.mkdir(work, { mode: 0o700 });
  const journal: Journal = {
    version: 1, id: randomUUID(), state: 'preparing', started: 0, directories: [],
    operations: changes.map((change) => ({
      path: change.path, action: change.action, original: change.original?.toString('base64'),
      originalHash: change.originalHash, proposedHash: change.proposedHash, mode: change.mode ?? (0o666 & ~process.umask()),
    })),
  };
  try {
    await save(work, journal);
    for (const [index, change] of changes.entries()) {
      const operation = journal.operations[index];
      operation.staged = await writePrivate(path.join(work, `${index}.new`), change.proposed,
        operation.mode);
      if (change.original) {
        operation.backup = await writePrivate(path.join(work, `${index}.old`), change.original, change.mode);
      }
    }
    journal.state = 'applying';
    await save(work, journal);
    for (const [index, change] of changes.entries()) {
      await ensureParents(root, work, journal, change.path);
      await checkpoint?.('before-write', change.path);
      await revalidateChange(root, change);
      journal.started = index + 1;
      await save(work, journal);
      await checkpoint?.('write-intent', change.path);
      await revalidateChange(root, change);
      const destination = path.join(root, change.path);
      const operation = journal.operations[index];
      const staged = path.join(work, `${index}.new`);
      const stageStat = await fs.lstat(staged);
      if (!stageStat.isFile() || !same(stageStat, operation.staged) ||
          hash(await fs.readFile(staged)) !== operation.proposedHash ||
          (stageStat.mode & 0o777) !== operation.mode) {
        throw new Error(`Staged resource file changed: ${change.path}`);
      }
      if (change.action === 'CREATE') {
        await checkpoint?.('before-exclusive-create', change.path);
        await fs.link(staged, destination);
      } else {
        const next = temporary(operation, journal, index);
        if (await inspectPath(root, next)) throw new Error(`Temporary path already exists: ${next}`);
        await fs.link(staged, path.join(root, next));
        await revalidateChange(root, change);
        await fs.rename(path.join(root, next), destination);
      }
      await checkpoint?.('after-write', change.path);
    }
    journal.state = 'committed';
    await save(work, journal);
    await checkpoint?.('committed', '');
    await cleanup(work);
  } catch (error) {
    try {
      await recover(root);
    } catch (recoveryError) {
      throw new Error(`Resource write interrupted: ${(error as Error).message}. ${(recoveryError as Error).message}`);
    }
    throw error;
  }
}
