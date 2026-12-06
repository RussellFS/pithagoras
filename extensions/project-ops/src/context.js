import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { realpath, open } from 'node:fs/promises';
import path from 'node:path';

const exec = promisify(execFile);
const ROOT = '/home/rs/Projects';
const files = ['AGENTS.md', 'docs/PROJECT_WORKING_CONTEXT_AND_SCOPE.md', 'docs/PROJECT_OVERVIEW.md', 'deployment-manifest.md', 'docs/HANDOFF.md', 'coordination/STATUS.md', 'coordination/ROADMAP.md'];
const inside = (root, file) => file === root || file.startsWith(root + path.sep);

async function evidence(root, name) {
  const file = path.join(root, name);
  try {
    const resolved = await realpath(file);
    if (!inside(root, resolved)) return { path: file, error: 'outside repository' };
    const handle = await open(resolved, 'r');
    try {
      const info = await handle.stat();
      if (!info.isFile()) return { path: file, error: 'not a regular file' };
      const buffer = Buffer.alloc(6000);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      return { path: file, modified_at: info.mtime.toISOString(), excerpt: buffer.subarray(0, bytesRead).toString('utf8'), truncated: info.size > bytesRead };
    } finally { await handle.close(); }
  } catch (e) { return { path: file, error: e.code ?? 'unavailable' }; }
}

export async function projectContext(folder, root = ROOT, access = {}) {
  const cwd = await realpath(folder);
  const base = await realpath(root);
  access.checkFolder?.(cwd);
  const git = async (...args) => (await exec('/usr/bin/git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', cwd, ...args], {
    timeout: 5000, maxBuffer: 20000, env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0' },
  })).stdout.trim();
  let repository;
  try { repository = await realpath(await git('rev-parse', '--show-toplevel')); }
  catch { return { observed_at: new Date().toISOString(), workspace: cwd, status: 'NO_REPOSITORY', coordination: path.join(base, 'ProjectOps/coordination/STATUS.md') }; }
  if (!inside(base, repository)) return { workspace: cwd, status: 'REPOSITORY_OUTSIDE_PROJECT_ROOT', repository };
  access.checkFolder?.(repository);
  const [revision, branch, status, pointers] = await Promise.all([
    git('rev-parse', 'HEAD'), git('branch', '--show-current'), git('status', '--porcelain', '--untracked-files=no'),
    Promise.all(files.map(name => access.evidence ? access.evidence(repository, name) : evidence(repository, name))),
  ]);
  let coordination_revision;
  try { coordination_revision = (await exec('/usr/bin/git', ['-C', path.join(base, 'ProjectOps'), 'rev-parse', 'HEAD'], { timeout: 5000, env: { PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } })).stdout.trim(); } catch { coordination_revision = null; }
  return { observed_at: new Date().toISOString(), workspace: cwd, repository, project: path.basename(repository), revision, branch: branch || '(detached)', tracked_changes: status, untracked_files_checked: false,
    evidence: pointers.filter(p => p.error !== 'ENOENT'),
    coordination: { source: 'local checkout; remote freshness unverified', revision: coordination_revision, paths: ['STATUS.md', 'ROADMAP.md', 'CONFIGURATION.md'].map(p => path.join(base, 'ProjectOps/coordination', p)) },
    runtime_verified: false,
  };
}
