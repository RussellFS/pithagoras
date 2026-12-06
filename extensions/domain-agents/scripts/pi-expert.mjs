#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {roster} from '../src/engagement.js';

const [id, ...messages] = process.argv.slice(2);
if (!id || id === '--list') {
  for (const a of roster) console.log(`${a.id.padEnd(24)} ${a.summary}`);
  process.exit(0);
}
const spec = roster.find(a => a.id === id);
if (!spec) {console.error('Unknown expert; use pi-expert --list'); process.exit(2);}
const home = os.homedir();
const saved = JSON.parse(fs.readFileSync(path.join(home,'.local/share/pithagoras-data/domain-agents.json'),'utf8'));
const expert = saved.experts[id];
if (!expert) throw new Error('Expert not activated');
const soul = fs.readFileSync(path.join(expert.home,'SOUL.md'),'utf8');
const memory = fs.readFileSync(path.join(expert.home,'MEMORY.md'),'utf8').slice(0,12000);
const cwd = spec.project ? path.join(home,'Projects',spec.project) : expert.home;
const sessionDir = path.join(expert.home, 'pi-sessions');
fs.mkdirSync(sessionDir,{recursive:true,mode:0o700});
const command = [ '--no-context-files', '--session-dir', sessionDir, '--append-system-prompt', soul+'\n\nDomain memory (verify against sources):\n'+memory ];
const instructions = path.join(cwd,'AGENTS.md');
if (fs.existsSync(instructions)) command.push('--append-system-prompt',fs.readFileSync(instructions,'utf8'));
command.push('--',...messages);
const result = spawnSync(path.join(home,'.local/bin/pi'), command, {cwd,stdio:'inherit'});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
