import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {roster,validateRequest,engage,brief} from '../src/engagement.js';

const task = {expert:'regency',objective:'Review this change',authority:'review',acceptance:['Return evidence']};
test('roster has six domain agents and six LLMLab node experts', () => {
  assert.equal(roster.length,12);
  assert.equal(new Set(roster.map(a => a.id)).size,12);
  assert.equal(roster.filter(a => a.parent === 'llmlab').length,6);
  for (const a of roster) for (const target of a.handoffs) assert.ok(roster.some(b => b.id === target));
});
test('engagement requires objective, acceptance and explicit implementation scope', () => {
  assert.throws(() => validateRequest({...task,acceptance:[]},os.homedir()),/acceptance/);
  assert.throws(() => validateRequest({...task,authority:'implement'},os.homedir()),/explicit write/);
  assert.throws(() => validateRequest({...task,write_paths:['Projects/Regency']},os.homedir()),/cannot request write/);
  assert.doesNotThrow(() => validateRequest({...task,authority:'implement',write_paths:['Projects/Regency/scripts/example.py']},os.homedir()));
});
test('cross-domain and symlink write escapes are refused', t => {
  assert.throws(() => validateRequest({...task,authority:'implement',write_paths:['Projects/LLMLab']},os.homedir()),/crosses/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'expert-scope-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'Projects/Regency'),{recursive:true});
  fs.mkdirSync(path.join(root,'outside'));
  fs.symlinkSync(path.join(root,'outside'),path.join(root,'Projects/Regency/link'));
  assert.throws(() => validateRequest({...task,authority:'implement',write_paths:['Projects/Regency/link/new.py']},root),/crosses/);
});
test('Daggerheart audit role cannot acquire implementation authority', () => {
  assert.throws(() => validateRequest({...task,expert:'daggerheart',authority:'implement',write_paths:['Documents/Obsidian/RPG/daggerheart-srd-main/contents/Combat.md']},os.homedir()),/crosses/);
});
test('named engagement uses an isolated child, bounded brief and bounded result', async () => {
  let options, sent;
  const portal = {chats:{create(o){options=o;return{id:'child'};},async prompt(id,text){sent=text;return{status:'done',answer:'x'.repeat(20000)};},async abort(){}}};
  const registry = {experts:{regency:{home:'/expert/regency'}}};
  const result = await engage(portal,{id:'caller'},task,os.homedir(),registry);
  assert.equal(options.folder,'/expert/regency');
  assert.equal(options.parent,'caller');
  assert.equal(options.tools,'parent');
  assert.equal(result.answer.length,16000);
  assert.equal(result.truncated,true);
  assert.ok(sent.includes('Inspect/review means no writes'));
  assert.ok(brief(task,roster.find(a=>a.id==='regency')).includes('EXPERT ENGAGEMENT'));
});
test('failed engagements release the shared concurrency slot', async () => {
  const portal={chats:{create(){throw new Error('failed');}}};
  await assert.rejects(engage(portal,{id:'caller'},task,os.homedir(),{experts:{regency:{home:'/expert'}}}),/failed/);
  assert.equal(globalThis[Symbol.for('pithagoras-subagent:slots')].running,0);
});
test('follow-ups reuse only a finished child of the same caller and expert', async () => {
  let prompts=0;
  const portal={chats:{children(){return[{id:'existing',workspace:'/expert/regency',status:'idle'}];},create(){throw new Error('should reuse');},async prompt(){prompts++;return{status:'done',answer:'follow-up'};},async abort(){}}};
  const registry={experts:{regency:{home:'/expert/regency'}}};
  const result=await engage(portal,{id:'caller'},{...task,continue_chat:'existing'},os.homedir(),registry);
  assert.equal(result.chat,'existing');assert.equal(prompts,1);
  await assert.rejects(engage(portal,{id:'caller'},{...task,continue_chat:'another-callers-chat'},os.homedir(),registry),/Only a finished/);
});
