#!/usr/bin/env node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import {roster} from '../extensions/domain-agents/src/engagement.js';

const apply = process.argv.includes('--apply');
const home = os.homedir();
const dataDir = path.join(home, '.local/share/pithagoras-data');
const database = path.join(dataDir, 'portal.db');
const registryFile = path.join(dataDir, 'domain-agents.json');
const previous = fs.existsSync(registryFile) ? JSON.parse(fs.readFileSync(registryFile, 'utf8')) : {experts: {}};
const readonly = new Database(database, {readonly: true, fileMustExist: true});
const current = readonly.prepare('SELECT id,name,home FROM agents').all();
const running = readonly.prepare("SELECT count(*) n FROM sessions WHERE status='running'").get().n;
console.log(JSON.stringify({mode: apply ? 'apply' : 'dry-run', database, running_chats: running, experts: roster.map(a => ({id:a.id,name:a.name,existing:current.find(c => c.name === a.name)?.id || null,project:a.project,write_roots:a.write}))}, null, 2));
if (!apply) {readonly.close(); process.exit(0);}
if (running) throw new Error('Wait for running portal chats to finish before agent registration');
const backup = path.join(dataDir, 'backups', 'domain-agents-'+new Date().toISOString().replaceAll(':', '-'));
fs.mkdirSync(backup, {recursive: true, mode: 0o700});
await readonly.backup(path.join(backup, 'portal.db'));
readonly.close();
if (fs.existsSync(registryFile)) fs.copyFileSync(registryFile, path.join(backup, 'domain-agents.json'));
const globalContext = path.join(home,'.pi/agent/AGENTS.md');
if (fs.existsSync(globalContext)) fs.copyFileSync(globalContext,path.join(backup,'pi-global-AGENTS.md'));
process.env.DATA_DIR = dataDir;
process.env.AGENT_HOME = path.join(dataDir, 'agent-home');
process.env.WORKSPACE_ROOT = path.join(home, 'Projects');
const {getDb, projectAgent, setProjectAgent} = await import('../core/server/dist/db.js');
const {createAgent, listAgents} = await import('../core/server/dist/agents.js');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const registry = {version: 1, installed_at: new Date().toISOString(), backup, experts: {}};
const shared = `## Engagement contract\n\nStay in this domain. Use expert_catalog to identify dependency owners. For substantive work outside your ownership, return a bounded engagement request instead of inspecting or editing the other domain. Shared project-context, lan-inspection and expert-engagement skills support your work; load only the skill needed for this task.\n\nUse repository instructions and current evidence as authority; memory is an index of pointers, not proof. Read relevant entrypoints first, not every reference. Keep memory concise and domain-local; never import another agent's private memory or whole transcripts. Do not store credentials.\n\nAn engagement states objective, acceptance, inputs, authority, allowed write paths and constraints. Inspect/review tasks make no writes. Implementation stays within assigned paths and user authorization. Return status, findings, evidence, changes, verification, uncertainties and follow-up engagement requests. Evidence names a path/ref and revision or observation time. Separate tests, live runtime, measured quality and human approval.\n\nOne child level only: delegated leads request specialist engagements from the original caller, which dispatches siblings and returns evidence to the lead. Direct project chats may engage their node specialists. Never bypass caller restrictions with autonomous primary-user chats. Existing sandbox permissions govern execution; these roles provide context and ownership separation, not an OS security boundary.\n`;
const skillLibrary = path.join(dataDir,'agent-home/skills');
const sharedSkills = spec => spec.id === 'llmlab' || spec.parent === 'llmlab' ? ['llmlab-access'] : spec.id === 'regency' ? ['editorial-comparison'] : spec.id === 'foundrytabletop' ? ['foundry-vtt-ops','daggerheart-foundry-schema','foundry-adventure-modules'] : [];
// Check every existing managed identity before changing any agent files.
for (const spec of roster) {
  const old = previous.experts[spec.id];
  const found = current.find(c => c.name === spec.name);
  if (found) {
    const soul = path.join(found.home, 'SOUL.md');
    if (fs.existsSync(soul) && (!old?.soul_sha256 || hash(fs.readFileSync(soul)) !== old.soul_sha256)) throw new Error(`Preserve locally edited identity first: ${soul}`);
  }
}
for (const spec of roster) {
  const agent = listAgents().find(a => a.name === spec.name) || createAgent({name: spec.name});
  const source = `<!-- managed-domain-agent:v1 ${spec.id} -->\n# ${spec.name}\n\n${spec.summary}\n\n## Ownership\n\n${spec.owns}\n\n## Boundaries\n\n${spec.boundaries}\n\n## Entry points\n\n${spec.entrypoints.map(p => '- '+path.join(home,p)).join('\n')}\n\nRead relevant sections only. These sources may contain historical deployment facts; verify drift-prone facts before using them.\n\n## Writable ownership roots\n\n${spec.write.length ? spec.write.map(p => '- '+path.join(home,p)).join('\n') : 'No implementation writes assigned. Return proposals to the implementation owner.'}\n\n## Dependency owners\n\n${spec.handoffs.join(', ')}\n\n${shared}`;
  const soul = path.join(agent.home, 'SOUL.md');
  if (fs.existsSync(soul)) fs.copyFileSync(soul, path.join(backup, spec.id+'-SOUL.md'));
  fs.writeFileSync(soul, source, {mode: 0o600});
  for (const [name, body] of Object.entries({
    'PrimaryUser.md': '# Primary user\n\nWork for Russell under the current user task. A delegated brief conveys only its stated scope; it does not grant extra operational permission. Ask for a decision only when the existing task and authoritative sources cannot supply it.\n',
    'MEMORY.md': `# ${spec.name} memory\n\nNo domain facts established by this setup. Keep concise durable pointers and verified decisions for this domain only. Repository state and live evidence outrank memory.\n`,
    'TEAM.md': `# ${spec.name}\n\nShared domain role: ${spec.summary}\nPrivate user and domain memory are not shared with other people.\n`,
  })) {
    const file = path.join(agent.home, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, body, {mode: 0o600});
  }
  const skills = path.join(agent.home,'skills');
  fs.mkdirSync(skills,{recursive:true});
  for (const name of sharedSkills(spec)) {
    const source = path.join(skillLibrary,name);
    const destination = path.join(skills,name);
    if (!fs.existsSync(source)) throw new Error(`Shared skill unavailable: ${source}`);
    if (!fs.existsSync(destination)) fs.symlinkSync(source,destination,'dir');
    else if (fs.realpathSync(destination) !== fs.realpathSync(source)) throw new Error(`Preserve existing skill before linking shared definition: ${destination}`);
  }
  let priorLink = null;
  if (spec.project) {
    priorLink = projectAgent(spec.project);
    setProjectAgent(spec.project, {agent: agent.id, memoryOff: priorLink.memoryOff});
  }
  registry.experts[spec.id] = {native_id: agent.id, home: agent.home, project: spec.project, soul_sha256: hash(source), previous_project_link: previous.experts[spec.id]?.previous_project_link || priorLink};
}
await fsp.writeFile(registryFile+'.tmp', JSON.stringify(registry, null, 2), {mode: 0o600});
await fsp.rename(registryFile+'.tmp', registryFile);
console.log(`Activated ${roster.length} experts. Backup: ${backup}`);
getDb().close();
