import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  acceptanceCases, recordCandidate, releaseVersion, requireAcceptance, requireJobs, requireRun,
  requireUnchangedTag, verifyCandidate, verifyManifest, verifyRegistry,
} from './release-npm.mjs';

const tag = 'v1.7.0';
const commit = 'a'.repeat(40);
const manifest = {
  name: 'create-stackforge-app', version: '1.7.0',
  repository: { type: 'git', url: 'https://github.com/Aitaouss/StackForge.git' },
};
const run = {
  id: 12, run_attempt: 2, run_number: 50, event: 'push', head_branch: 'main',
  head_sha: commit, head_repository: { full_name: 'Aitaouss/StackForge' }, status: 'completed', conclusion: 'success',
};
const runs = (...workflow_runs) => ({ total_count: workflow_runs.length, workflow_runs });
const job = { name: 'build-cli', status: 'completed', conclusion: 'success', run_id: 12 };
const jobs = (...entries) => ({ total_count: entries.length, jobs: entries });

test('only exact stable tags are accepted', () => {
  assert.equal(releaseVersion(tag), '1.7.0');
  for (const invalid of [undefined, '', '1.7.0', 'refs/tags/v1.7.0', 'v01.7.0', 'v1.7.0-rc.1', 'v1.7.0+build', 'v1.7.0\n', 'v1.7.0; echo test']) {
    assert.throws(() => releaseVersion(invalid), /exact stable tag/);
  }
});

test('manifest package identity and tag must agree', () => {
  verifyManifest(manifest, tag);
  assert.throws(() => verifyManifest({ ...manifest, name: 'other' }, tag), /package name/);
  assert.throws(() => verifyManifest(manifest, 'v1.7.1'), /does not match/);
  assert.throws(() => verifyManifest({ ...manifest, repository: undefined }, tag), /repository URL/);
});

test('CI rejects missing, wrong-commit, fork, incomplete and failed evidence', () => {
  assert.equal(requireRun(runs(run), 'ci.yml', commit, tag).run_attempt, 2);
  for (const untrusted of [
    { head_sha: 'b'.repeat(40) }, { event: 'pull_request' }, { head_branch: 'feature' },
    { head_repository: { full_name: 'fork/StackForge' } },
  ]) assert.throws(() => requireRun(runs({ ...run, ...untrusted }), 'ci.yml', commit, tag), /Missing/);
  assert.throws(() => requireRun(runs(), 'landing-ci.yml', commit, tag), /Path-filtered/);
  assert.throws(() => requireRun({ ...runs(run), total_count: 101 }, 'ci.yml', commit, tag), /Incomplete CI run listing/);
  assert.throws(() => requireRun(runs(run, { ...run, run_number: 51, conclusion: 'failure' }), 'ci.yml', commit, tag), /failed/);
  assert.throws(() => requireRun(runs({ ...run, status: 'in_progress' }), 'ci.yml', commit, tag), /not completed/);
  const manual = { ...run, event: 'workflow_dispatch', head_branch: tag };
  assert.equal(requireRun(runs(manual), 'landing-ci.yml', commit, tag).id, run.id);
  assert.throws(() => requireRun(runs(manual), 'ci.yml', commit, tag), /Missing/);
});

test('all required jobs must pass on the selected run', () => {
  requireJobs(jobs(job), ['build-cli'], 12);
  assert.throws(() => requireJobs(jobs(), ['build-cli'], 12), /Missing/);
  assert.throws(() => requireJobs(jobs(job, job), ['build-cli'], 12), /ambiguous/);
  assert.throws(() => requireJobs(jobs(job), ['build-cli'], 13), /Unexpected CI run/);
  for (const conclusion of ['failure', 'skipped', 'cancelled']) {
    assert.throws(() => requireJobs(jobs({ ...job, conclusion }), ['build-cli'], 12), /did not pass/);
  }
});

test('release acceptance fails on missing, skipped or failed lanes or mandatory steps', () => {
  assert.deepEqual(acceptanceCases.map(({ suite }) => suite), [
    'sqlite-dashboard', 'sqlite-minimal', 'sqlite-api', 'sqlite-historical',
    'postgresql-dashboard', 'postgresql-minimal', 'postgresql-api', 'postgresql-historical', 'docker',
  ]);
  const step = { name: 'Run packaged acceptance suite', conclusion: 'success' };
  const all = acceptanceCases.map(({ suite }) => ({ ...job, name: `acceptance / ${suite}`, steps: [step] }));
  const [first, ...rest] = all;
  requireAcceptance(jobs(...all), 12);
  assert.throws(() => requireAcceptance(jobs(...rest), 12), /Missing/);
  for (const conclusion of ['skipped', 'failure']) {
    assert.throws(() => requireAcceptance(jobs({ ...first, conclusion }, ...rest), 12), /did not pass/);
    assert.throws(() => requireAcceptance(jobs({ ...first, steps: [{ ...step, conclusion }] }, ...rest), 12), /Mandatory acceptance step did not pass/);
  }
  assert.throws(() => requireAcceptance(jobs({ ...first, steps: [] }, ...rest), 12), /Missing mandatory acceptance step/);
});

test('rejects a moved tag even if a replacement tag object points at the same commit', () => {
  const original = { commit, tagObject: 'b'.repeat(40) };
  requireUnchangedTag(original, original);
  assert.throws(() => requireUnchangedTag({ ...original, commit: 'c'.repeat(40) }, original), /tag changed/);
  assert.throws(() => requireUnchangedTag({ ...original, tagObject: 'c'.repeat(40) }, original), /tag changed/);
  assert.throws(() => requireUnchangedTag(original, { commit }), /expected tag object/);
});

test('registry permits only an absent version on a conclusive package response', async () => {
  const packument = { name: manifest.name, versions: { '1.7.0': { version: '1.7.0' } }, 'dist-tags': { latest: '1.7.0' } };
  const request = async (url, options) => {
    assert.equal(url, 'https://registry.npmjs.org/create-stackforge-app');
    assert.equal(options.redirect, 'error');
    return Response.json(packument);
  };
  await verifyRegistry('v1.7.1', request);
  await assert.rejects(verifyRegistry(tag, request), /already exists/);
  for (const status of [404, 429, 503]) {
    await assert.rejects(verifyRegistry(tag, async () => new Response(null, { status })), /Inconclusive response/);
  }
  await assert.rejects(verifyRegistry(tag, async () => Response.json({ error: 'unavailable' })), /Inconclusive/);
  await assert.rejects(verifyRegistry(tag, async () => Response.json({ ...packument, versions: {} })), /Inconclusive/);
  await assert.rejects(verifyRegistry(tag, async () => new Response('not json')), SyntaxError);
  await assert.rejects(verifyRegistry(tag, async () => { throw new Error('network timeout'); }), /timeout/);
});

test('artifact handoff rejects changed tarball, evidence or source identity', t => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stackforge-artifact-test-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const files = ['package.json', 'bin/stackforge.js', 'bin/create-stackforge-app.js', 'dist/src/index.js', 'templates/resource/web/page.tsx.ejs'];
  for (const file of files) {
    const target = path.join(temporary, 'package', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file === 'package.json' ? JSON.stringify(manifest) : '');
  }
  const candidate = path.join(temporary, 'candidate');
  const received = path.join(temporary, 'received');
  fs.mkdirSync(candidate);
  const tarball = `${manifest.name}-${manifest.version}.tgz`;
  execFileSync('tar', ['-czf', path.join(candidate, tarball), '-C', temporary, ...files.map(file => 'package/' + file)]);
  const evidence = recordCandidate(candidate, tag, commit);
  fs.cpSync(candidate, received, { recursive: true });
  assert.equal(verifyCandidate(received, tag, commit, evidence).inventory.length, evidence.inventory.length);
  assert.throws(() => verifyCandidate(received, tag, 'b'.repeat(40), evidence), /differs from candidate/);
  assert.throws(() => verifyCandidate(received, tag, commit, { ...evidence, integrity: 'wrong' }), /SHA-512 mismatch/);
  fs.appendFileSync(path.join(received, 'release-evidence.json'), ' ');
  assert.throws(() => verifyCandidate(received, tag, commit, evidence), /evidence SHA-256 mismatch/);
  fs.appendFileSync(path.join(received, tarball), ' ');
  assert.throws(() => verifyCandidate(received, tag, commit, evidence), /Tarball SHA-256 mismatch/);
  fs.rmSync(path.join(received, tarball));
  assert.throws(() => verifyCandidate(received, tag, commit, evidence), /Expected the tarball/);
  fs.rmSync(path.join(candidate, 'release-evidence.json'));
  assert.throws(() => verifyCandidate(candidate, tag, commit, evidence), /Expected the tarball/);
});
