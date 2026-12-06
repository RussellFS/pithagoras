import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTools, BROKER } from '../src/server.js';

test('LAN tools can only invoke the fixed broker, with no shell and outside-content guards', async () => {
  const tools = new Map();
  const calls = [];
  registerTools({ registerTool: t => tools.set(t.name, t) }, () => '/unused', async (...args) => {
    calls.push(args);
    return { stdout: '{"exit_code":0}' };
  });
  assert.equal(tools.size, 5);
  for (const tool of tools.values()) {
    assert.deepEqual(tool.guard, { outside: true });
    assert.equal(tool.parameters.additionalProperties, false);
  }
  const malicious = 'llm; touch /tmp/should-not-exist';
  await tools.get('lan_gpu_inventory').execute('id', { node: malicious });
  assert.equal(calls[0][0], '/usr/bin/sudo');
  assert.deepEqual(calls[0][1], ['-n', '--', BROKER, JSON.stringify({ node: malicious, operation: 'gpu_inventory' })]);
  assert.equal(calls[0][2].shell, undefined);
  assert.deepEqual(calls[0][2].env, { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' });
});

test('broker failure is closed and does not attempt raw SSH', async () => {
  const tools = new Map();
  let attempts = 0;
  registerTools({ registerTool: t => tools.set(t.name, t) }, () => '/', async () => { attempts++; throw Error('sudo failure'); });
  await assert.rejects(tools.get('lan_nodes').execute('id', {}), /LAN_INSPECTION_UNAVAILABLE/);
  assert.equal(attempts, 1);
});
