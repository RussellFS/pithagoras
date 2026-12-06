import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {inProcessHome} from './server-harness.mjs';

const home = inProcessHome('expert-child-folders-');
const {getDb,createSession,getSession} = await import('../dist/db.js');
const {createAgent} = await import('../dist/agents.js');
const {newChildChat} = await import('../dist/child-chats.js');
const {extraContextFiles} = await import('../dist/pi/sdk-client.js');
const expert = createAgent({name:'Specialist'});
fs.writeFileSync(path.join(expert.home,'SOUL.md'),'EXPERT_IDENTITY');
fs.writeFileSync(path.join(expert.home,'MEMORY.md'),'EXPERT_PRIVATE_MEMORY');
fs.writeFileSync(path.join(process.env.AGENT_HOME,'SOUL.md'),'PARENT_IDENTITY');
fs.writeFileSync(path.join(process.env.AGENT_HOME,'MEMORY.md'),'PARENT_PRIVATE_MEMORY');
createSession({id:'parent',title:'Parent',workspace:process.env.AGENT_HOME,executor:'host',role:'guest',last_person_key:'guest-id',tools_off:'bash\nwrite',tools_on:'read'});
after(() => getDb().close());

test('expert child changes context but preserves caller authority and tool restrictions', () => {
  const child = newChildChat({parent:'parent',folder:expert.home,title:'Expert task'},'test-expert');
  assert.equal(child.workspace,expert.home);
  assert.equal(child.role,'guest');
  assert.equal(child.last_person_key,'guest-id');
  assert.equal(child.tools_off,getSession('parent').tools_off);
  assert.equal(child.tools_on,getSession('parent').tools_on);
  const context = extraContextFiles(child.workspace,child.role,child.id).map(f => f.content).join('\n');
  assert.match(context,/EXPERT_IDENTITY/);
  assert.doesNotMatch(context,/PARENT_IDENTITY|PARENT_PRIVATE_MEMORY|EXPERT_PRIVATE_MEMORY/);
});

test('primary expert loads its own memory, not the parent memory', () => {
  createSession({id:'owner',title:'Owner',workspace:process.env.AGENT_HOME,executor:'host',role:'primary'});
  const child = newChildChat({parent:'owner',folder:expert.home,title:'Owner expert task'},'test-expert');
  const context = extraContextFiles(child.workspace,child.role,child.id).map(f => f.content).join('\n');
  assert.match(context,/EXPERT_PRIVATE_MEMORY/);
  assert.doesNotMatch(context,/PARENT_PRIVATE_MEMORY/);
  assert.throws(() => newChildChat({parent:child.id,folder:expert.home,title:'Nested'},'test-expert'),/cannot have children/);
});

test('unknown folders and requests to drop inherited tool restrictions fail', () => {
  assert.throws(() => newChildChat({parent:'parent',folder:home,title:'Bad folder'},'test-expert'),/existing agent home or project root/);
  assert.throws(() => newChildChat({parent:'parent',folder:expert.home,title:'Bad defaults',tools:'defaults'},'test-expert'),/inherit/);
});
