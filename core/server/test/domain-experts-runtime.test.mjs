import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inProcessHome} from './server-harness.mjs';
import {fakeModel} from './fake-model.mjs';

inProcessHome('domain-experts-runtime-');
let expertRequest;
const model = await fakeModel(request => {
  const last = JSON.stringify(request.messages.at(-1)?.content || '');
  if (last.includes('EXPERT ENGAGEMENT')) {
    expertRequest = request;
    return JSON.stringify({status:'done',findings:['EXPERT_ENGAGEMENT_COMPLETE'],evidence:[],changes:[],verification:[],uncertainties:[],engagements:[]});
  }
  if (last.includes('Start the expert test')) return {name:'expert_engage',args:{expert:'regency',objective:'Return the identity boundary evidence; do not use tools',authority:'inspect',acceptance:['Return a concise identity report']}};
  return 'Parent integrated the expert result.';
});
fs.writeFileSync(path.join(process.env.PI_CODING_AGENT_DIR,'models.json'),JSON.stringify(model.models()));
const host = await import('../dist/extension-host.js');
const {createSession,childSessions,getDb,getSettings,setSettings,eventsSince} = await import('../dist/db.js');
const {createAgent} = await import('../dist/agents.js');
const {sessions} = await import('../dist/session-manager.js');
setSettings({...getSettings(),provider:'fake',model:'m'});
const expert = createAgent({name:'Regency'});
fs.writeFileSync(path.join(expert.home,'SOUL.md'),'REG_EXPERT_IDENTITY');
fs.writeFileSync(path.join(expert.home,'MEMORY.md'),'REG_PRIVATE_FACT');
fs.writeFileSync(path.join(process.env.AGENT_HOME,'SOUL.md'),'COORDINATOR_IDENTITY');
fs.writeFileSync(path.join(process.env.AGENT_HOME,'MEMORY.md'),'COORDINATOR_PRIVATE_FACT');
fs.writeFileSync(path.join(process.env.DATA_DIR,'domain-agents.json'),JSON.stringify({experts:{regency:{home:expert.home}}}));
await host.syncServerHalves([{name:'pithagoras-domain-agents',version:'0.1.0',file:fileURLToPath(new URL('../../../extensions/domain-agents/src/server.js',import.meta.url)),rev:'test'}]);
after(async () => {
  for (const id of [...sessions.live.keys()]) await sessions.stop(id);
  await host.stopServerHalves();
  getDb().close();
});

test('real Pi tool calling engages a named expert in its isolated context', async () => {
  createSession({id:'caller',title:'Caller',workspace:process.env.AGENT_HOME,executor:'host',role:'primary',tools_off:'write'});
  await sessions.prompt('caller','Start the expert test');
  for (let i=0;i<1000;i++) {
    if (eventsSince('caller').some(e => e.type === 'portal_status' && JSON.parse(e.payload).status === 'idle')) break;
    await new Promise(resolve => setTimeout(resolve,10));
  }
  const children = childSessions('caller');
  assert.equal(children.length,1);
  assert.equal(children[0].workspace,expert.home);
  assert.match(JSON.stringify(expertRequest.messages),/REG_EXPERT_IDENTITY/);
  assert.match(JSON.stringify(expertRequest.messages),/REG_PRIVATE_FACT/);
  assert.doesNotMatch(JSON.stringify(expertRequest.messages),/COORDINATOR_PRIVATE_FACT|COORDINATOR_IDENTITY/);
  assert.ok(!expertRequest.tools.some(t => t.function.name === 'expert_engage'));
  assert.ok(!expertRequest.tools.some(t => t.function.name === 'write'));
  assert.equal(globalThis[Symbol.for('pithagoras-subagent:slots')].running,0);
});
