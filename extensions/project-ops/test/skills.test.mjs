import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSkillsFromDir } from '@earendil-works/pi-coding-agent';
import { fileURLToPath } from 'node:url';

test('the installed PI SDK discovers both skills with no diagnostics', () => {
  const result = loadSkillsFromDir({ dir: fileURLToPath(new URL('../skills/', import.meta.url)), source: 'test' });
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.skills.map(s => s.name).sort(), ['lan-inspection', 'project-context']);
  assert.ok(result.skills.every(s => !s.disableModelInvocation));
});
