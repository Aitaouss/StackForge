import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const name = 'create-stackforge-app';
const repo = 'Aitaouss/StackForge';
const repositoryUrl = 'https://github.com/Aitaouss/StackForge.git';
const registry = 'https://registry.npmjs.org/';
const report = 'release-evidence.json';
const run = (file, args, cwd) => execFileSync(file, args, { cwd, encoding: 'utf8' });
const digest = (algorithm, bytes, encoding = 'hex') => createHash(algorithm).update(bytes).digest(encoding);
const shaPattern = /^[0-9a-f]{40}$/;
const checks = [
  ['ci.yml', ['build-cli', 'smoke-sqlite', 'smoke-postgresql']],
  ['landing-ci.yml', ['validate', 'published-cli-parity']],
];

export function releaseVersion(tag) {
  assert.ok(typeof tag === 'string' && tag === tag.trim() &&
    /^v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/.test(tag),
  'Expected an exact stable tag vMAJOR.MINOR.PATCH');
  return tag.slice(1);
}

export function verifyManifest(manifest, tag) {
  assert.equal(manifest.name, name, 'Unexpected npm package name');
  assert.equal(manifest.version, releaseVersion(tag), 'Package version does not match release tag');
  assert.equal(manifest.repository?.url, repositoryUrl, 'Unexpected package repository URL');
}

export function verifyRegistryResponse(metadata, version) {
  assert.ok(metadata?.name === name && metadata.versions && typeof metadata.versions === 'object' &&
    !Array.isArray(metadata.versions) && Object.keys(metadata.versions).length > 0 &&
    metadata['dist-tags']?.latest && metadata.versions[metadata['dist-tags'].latest]?.version === metadata['dist-tags'].latest,
  'Inconclusive npm registry metadata');
  assert.ok(!Object.hasOwn(metadata.versions, version), `${name}@${version} already exists on npm`);
}

async function json(url, headers = {}, request = fetch) {
  const response = await request(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20_000) });
  assert.equal(response.status, 200, `Inconclusive response from ${new URL(url).hostname} (HTTP ${response.status})`);
  return response.json();
}

export async function verifyRegistry(tag, request = fetch) {
  const version = releaseVersion(tag);
  verifyRegistryResponse(await json(registry + name, { 'Cache-Control': 'no-cache', Accept: 'application/json' }, request), version);
}

function resolveRelease(tag) {
  releaseVersion(tag);
  const tagRef = `refs/tags/${tag}`;
  const target = run('git', ['rev-parse', '--verify', `${tagRef}^{commit}`]).trim();
  assert.match(target, shaPattern);
  const tagObject = run('git', ['rev-parse', '--verify', tagRef]).trim();
  const remoteRefs = Object.fromEntries(run('git', [
    'ls-remote', '--exit-code', 'origin', 'refs/heads/main', tagRef, `${tagRef}^{}`,
  ]).trim().split('\n').map(line => line.split('\t').reverse()));
  assert.equal(remoteRefs[tagRef], tagObject, 'Remote release tag does not match checkout');
  assert.equal(remoteRefs[`${tagRef}^{}`] ?? remoteRefs[tagRef], target, 'Remote tag points at a different commit');
  const main = run('git', ['rev-parse', '--verify', 'refs/remotes/origin/main']).trim();
  assert.equal(remoteRefs['refs/heads/main'], main, 'Remote main moved during checkout, rerun the rehearsal');
  run('git', ['merge-base', '--is-ancestor', target, main]);
  return { commit: target, tagObject };
}

function github(endpoint) {
  assert.ok(process.env.GH_TOKEN, 'GitHub read token is required for CI evidence');
  return json(`https://api.github.com/repos/${repo}${endpoint}`, {
    Authorization: `Bearer ${process.env.GH_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  });
}

export function requireRun(response, workflow, commit, tag) {
  const { workflow_runs: runs, total_count: count } = response;
  assert.ok(Array.isArray(runs) && Number.isInteger(count) && count === runs.length, `Incomplete CI run listing for ${workflow}`);
  const eligible = runs.filter(item => item.head_sha === commit && item.head_repository?.full_name === repo &&
    (item.event === 'push' && item.head_branch === 'main' ||
      workflow === 'landing-ci.yml' && item.event === 'workflow_dispatch' && ['main', tag, `refs/tags/${tag}`].includes(item.head_branch)));
  eligible.sort((a, b) => b.run_number - a.run_number);
  const latest = eligible[0];
  assert.ok(latest, `Missing ${workflow} coverage for ${commit}. Path-filtered runs are not treated as passes.`);
  assert.equal(latest.status, 'completed', `${workflow} has not completed for ${commit}`);
  assert.equal(latest.conclusion, 'success', `${workflow} failed for ${commit}`);
  assert.ok(Number.isSafeInteger(latest.id) && Number.isSafeInteger(latest.run_attempt), 'Invalid CI run identity');
  return latest;
}

export function requireJobs(response, required, runId) {
  assert.ok(Array.isArray(response.jobs) && response.total_count === response.jobs.length, 'Incomplete CI job listing');
  for (const name of required) {
    const matches = response.jobs.filter(job => job.name === name);
    assert.equal(matches.length, 1, `Missing or ambiguous required job: ${name}`);
    assert.equal(matches[0].run_id, runId, `Unexpected CI run for ${name}`);
    assert.equal(matches[0].status, 'completed', `Required job incomplete: ${name}`);
    assert.equal(matches[0].conclusion, 'success', `Required job did not pass: ${name}`);
  }
}

async function verifyCI(tag, commit) {
  for (const [workflow, required] of checks) {
    // Prevent an older or differently configured workflow from satisfying today's release policy.
    const definition = `.github/workflows/${workflow}`;
    assert.equal(run('git', ['rev-parse', `${commit}:${definition}`]).trim(),
      run('git', ['rev-parse', `HEAD:${definition}`]).trim(), `Release commit has a different ${workflow} definition`);
    const response = await github(`/actions/workflows/${workflow}/runs?head_sha=${commit}&per_page=100`);
    const latest = requireRun(response, workflow, commit, tag);
    const jobs = await github(`/actions/runs/${latest.id}/attempts/${latest.run_attempt}/jobs?per_page=100`);
    requireJobs(jobs, required, latest.id);
    console.log(`Verified ${workflow} run ${latest.id} attempt ${latest.run_attempt} for ${commit}`);
  }
}

function packagePath(directory, tag) {
  return path.join(directory, `${name}-${releaseVersion(tag)}.tgz`);
}

function inspect(directory, tag) {
  const file = packagePath(directory, tag);
  const bytes = fs.readFileSync(file);
  const inventory = run('tar', ['-tzf', file]).trimEnd().split('\n');
  assert.equal(new Set(inventory).size, inventory.length, 'Duplicate package paths');
  for (const entry of inventory) {
    assert.match(entry, /^package\/(?:bin\/|dist\/|templates\/|docs\/|(?:README\.md|CHANGELOG\.md|LICENSE|package\.json)$)/);
    assert.ok(!entry.split('/').some(part => ['.', '..', '.git', 'node_modules'].includes(part)), `Unsafe package path: ${entry}`);
    assert.doesNotMatch(entry, /(?:\.stackforge-resource-|\.DS_Store|\.tsbuildinfo|\/\.env(?:\.local)?$)/);
  }
  for (const required of ['package.json', 'bin/stackforge.js', 'bin/create-stackforge-app.js', 'dist/src/index.js', 'templates/resource/web/page.tsx.ejs']) {
    assert.ok(inventory.includes(`package/${required}`), `Missing required package file: ${required}`);
  }
  const manifest = JSON.parse(run('tar', ['-xOzf', file, 'package/package.json']));
  verifyManifest(manifest, tag);
  return {
    file: path.basename(file), bytes: bytes.length,
    sha256: digest('sha256', bytes), integrity: 'sha512-' + digest('sha512', bytes, 'base64'),
    manifest, inventory,
  };
}

export function recordCandidate(directory, tag, commit) {
  assert.match(commit, shaPattern);
  assert.deepEqual(fs.readdirSync(directory), [path.basename(packagePath(directory, tag))], 'Expected exactly one npm tarball');
  const evidence = { tag, commit, ...inspect(directory, tag) };
  const data = JSON.stringify(evidence, null, 2) + '\n';
  fs.writeFileSync(path.join(directory, report), data, { flag: 'wx' });
  return { ...evidence, evidenceSha256: digest('sha256', data) };
}

export function verifyCandidate(directory, tag, commit, expected) {
  assert.match(commit, shaPattern);
  assert.deepEqual(fs.readdirSync(directory).sort(), [path.basename(packagePath(directory, tag)), report].sort(),
    'Expected the tarball and its release evidence');
  const tarball = fs.readFileSync(packagePath(directory, tag));
  assert.equal(digest('sha256', tarball), expected.sha256, 'Tarball SHA-256 mismatch');
  assert.equal('sha512-' + digest('sha512', tarball, 'base64'), expected.integrity, 'Tarball SHA-512 mismatch');
  const data = fs.readFileSync(path.join(directory, report));
  assert.equal(digest('sha256', data), expected.evidenceSha256, 'Release evidence SHA-256 mismatch');
  const evidence = JSON.parse(data);
  assert.deepEqual(evidence, { tag, commit, ...inspect(directory, tag) }, 'Release evidence differs from candidate');
  return evidence;
}

export const acceptanceCases = [
  ...['sqlite', 'postgresql'].flatMap(provider => [
    ...['dashboard', 'minimal', 'api'].map(preset => ({
      suite: `${provider}-${preset}`, provider, preset, browser: preset !== 'api',
    })),
    { suite: `${provider}-historical`, provider, historical: true },
  ]),
  { suite: 'docker' },
];

export function requireAcceptance(response, runId) {
  requireJobs(response, acceptanceCases.map(({ suite }) => `acceptance / ${suite}`), runId);
  for (const { suite } of acceptanceCases) {
    const job = response.jobs.find(item => item.name === `acceptance / ${suite}`);
    const steps = job.steps?.filter(step => step.name === 'Run packaged acceptance suite');
    assert.equal(steps?.length, 1, `Missing mandatory acceptance step: ${suite}`);
    assert.equal(steps[0].conclusion, 'success', `Mandatory acceptance step did not pass: ${suite}`);
  }
}

export function requireUnchangedTag(actual, expected) {
  assert.match(expected.commit, shaPattern, 'Missing or invalid expected release commit');
  assert.match(expected.tagObject, shaPattern, 'Missing or invalid expected tag object');
  assert.deepEqual(actual, expected, 'Release tag changed after packaging');
}

async function downloadHistorical(directory) {
  const url = `${registry}${name}/-/${name}-1.6.0.tgz`;
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, 'Unable to download the historical npm fixture');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(digest('sha256', bytes), 'cb84093c62e8c4a80456b1d86d6120eaba4b50debeee5bc2859718937048e164');
  assert.equal(digest('sha512', bytes, 'base64'), 'W9ruUjdWherw/iOYR7JaipQVcwEFEjJ+NbqSl4z9BUpAFK/hR3EUPxtW0WD5Aup7cSdTXar0lt9/6vcVmdmU+A==');
  const file = path.join(directory, `${name}-1.6.0.tgz`);
  fs.writeFileSync(file, bytes, { flag: 'wx' });
  return file;
}

function expectedEvidence() {
  return {
    sha256: process.env.RELEASE_SHA256, integrity: process.env.RELEASE_INTEGRITY,
    evidenceSha256: process.env.RELEASE_EVIDENCE_SHA256,
  };
}

async function accept(directory, tag, commit, suite) {
  const config = acceptanceCases.find(item => item.suite === suite);
  assert.ok(config, 'Unknown acceptance suite');
  verifyCandidate(directory, tag, commit, expectedEvidence());
  const start = performance.now();
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stackforge-release-acceptance-'));
  const execute = (script, args) => execFileSync(process.execPath, [
    fileURLToPath(new URL(script, import.meta.url)), ...args,
  ], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: '1',
      STACKFORGE_CANDIDATE_TARBALL: path.resolve(packagePath(directory, tag)),
      STACKFORGE_AUTHORIZATION_SMOKE: '1',
    },
  });

  try {
    if (config.provider === 'postgresql') {
      assert.ok(process.env.STACKFORGE_SMOKE_DATABASE_URL, 'Acceptance requires a disposable PostgreSQL database');
    }
    if (config.browser) {
      assert.ok(process.env.CHROME_BIN, 'Chromium is mandatory for this acceptance suite');
      fs.accessSync(process.env.CHROME_BIN, fs.constants.X_OK);
    }
    if (suite === 'docker') {
      execute('smoke-docker-generated-app.mjs', []);
    } else if (config.historical) {
      const fixture = await downloadHistorical(temporary);
      execute('smoke-historical-remediation.mjs', [fixture, config.provider]);
    } else {
      execute('smoke-generate-resource.mjs', [config.provider, config.preset]);
    }
    verifyCandidate(directory, tag, commit, expectedEvidence());
    console.log(`[acceptance] PASS ${suite} (${Math.round((performance.now() - start) / 1000)}s)`);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

function output(values) {
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join('');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
  else process.stdout.write(lines);
}

async function main([mode, tag, directory, commit, suite]) {
  releaseVersion(tag);
  switch (mode) {
    case 'preflight': {
      assert.equal(process.env.GITHUB_REPOSITORY, repo);
      assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch');
      assert.equal(process.env.GITHUB_REF, 'refs/heads/main', 'Dispatch the rehearsal from main');
      const { commit: target, tagObject } = resolveRelease(tag);
      verifyManifest(JSON.parse(run('git', ['show', `${target}:package.json`])), tag);
      await verifyRegistry(tag);
      await verifyCI(tag, target);
      output({ commit: target, tagObject });
      break;
    }
    case 'record': {
      const { sha256, integrity, evidenceSha256 } = recordCandidate(directory, tag, commit);
      output({ sha256, integrity, evidenceSha256, matrix: JSON.stringify({ include: acceptanceCases }) });
      break;
    }
    case 'accept':
      await accept(directory, tag, commit, suite);
      break;
    case 'verify': {
      const runId = Number(process.env.GITHUB_RUN_ID);
      const attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
      assert.ok(Number.isSafeInteger(runId) && runId > 0 && Number.isSafeInteger(attempt) && attempt > 0,
        'A GitHub Actions run and attempt are required');
      verifyCandidate(directory, tag, commit, expectedEvidence());
      requireAcceptance(await github(`/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`), runId);
      requireUnchangedTag(resolveRelease(tag), { commit, tagObject: process.env.RELEASE_TAG_OBJECT });
      await verifyCI(tag, commit);
      await verifyRegistry(tag);
      console.log('Rehearsal complete. All packaged acceptance suites passed. npm registry was only read.');
      break;
    }
    default: throw new Error('Expected preflight, record, accept or verify');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
