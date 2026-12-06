import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, symlink, rm, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { projectContext } from '../src/context.js';

test('context reports current checkout, bounds files and refuses external evidence links', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'pi-context-'));
  try {
    const repo = path.join(root, 'sample');
    await mkdir(repo);
    const git = (...args) => execFileSync('/usr/bin/git', ['-C', repo, ...args], { stdio: 'pipe' });
    git('init');
    await writeFile(path.join(repo, 'AGENTS.md'), 'a'.repeat(8000));
    git('add', 'AGENTS.md');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture');
    git('config', 'core.fsmonitor', `touch ${root}/EXECUTED`);
    await symlink('/etc/passwd', path.join(repo, 'deployment-manifest.md'));
    const result = await projectContext(repo, root);
    assert.equal(result.project, 'sample');
    assert.match(result.revision, /^[0-9a-f]{40}$/);
    assert.equal(result.runtime_verified, false);
    assert.equal(result.evidence.find(p => p.path.endsWith('AGENTS.md')).excerpt.length, 6000);
    assert.equal(result.evidence.find(p => p.path.endsWith('deployment-manifest.md')).error, 'outside repository');
    const { existsSync } = await import('node:fs');
    assert.equal(existsSync(path.join(root, 'EXECUTED')), false);
    await assert.rejects(projectContext(repo, root, { checkFolder: () => { throw Error('denied'); } }), /denied/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('agent home does not become a guessed project', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'pi-no-project-'));
  try { assert.equal((await projectContext(folder, folder)).status, 'NO_REPOSITORY'); }
  finally { await rm(folder, { recursive: true, force: true }); }
});
