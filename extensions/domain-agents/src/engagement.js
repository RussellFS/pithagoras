import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const rootOf = new URL('../', import.meta.url);
export const roster = JSON.parse(fs.readFileSync(new URL('../roster.json', import.meta.url), 'utf8')).experts;
const inside = (root, value) => value === root || value.startsWith(root + path.sep);

function canonical(value) {
  let probe = path.resolve(value), rest = [];
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) throw new Error('Path cannot be resolved');
    rest.unshift(path.basename(probe)); probe = parent;
  }
  return path.join(fs.realpathSync(probe), ...rest);
}

export function validateRequest(input, home, experts = roster) {
  const spec = experts.find(a => a.id === input?.expert);
  if (!spec) throw new Error('Unknown expert; use expert_catalog');
  if (typeof input.objective !== 'string' || !input.objective.trim() || input.objective.length > 2000) throw new Error('A bounded objective is required');
  if (input.continue_chat !== undefined && (typeof input.continue_chat !== 'string' || !/^[\w-]{1,64}$/.test(input.continue_chat))) throw new Error('Invalid expert chat reference');
  if (!['inspect', 'review', 'implement'].includes(input.authority)) throw new Error('authority must be inspect, review or implement');
  if (!Array.isArray(input.acceptance) || input.acceptance.length < 1 || input.acceptance.length > 6 || input.acceptance.some(s => typeof s !== 'string' || !s.trim() || s.length > 500)) throw new Error('Provide one to six bounded acceptance checks');
  for (const [key, limit] of [['inputs', 10], ['constraints', 8], ['write_paths', 12]]) {
    const list = input[key] ?? [];
    if (!Array.isArray(list) || list.length > limit || list.some(s => typeof s !== 'string' || s.length > 1000)) throw new Error(`Invalid ${key}`);
  }
  const writes = (input.write_paths || []).map(p => canonical(path.isAbsolute(p) ? p : path.join(home, p)));
  if (input.authority !== 'implement' && writes.length) throw new Error('Inspect/review engagements cannot request write paths');
  if (input.authority === 'implement' && !writes.length) throw new Error('Implementation needs explicit write paths');
  const allowed = spec.write.map(p => canonical(path.join(home, p)));
  if (writes.some(p => !allowed.some(root => inside(root, p)))) throw new Error('Write scope crosses this expert’s ownership; engage the owner instead');
  return {spec, request: {expert: spec.id, objective: input.objective, authority: input.authority, acceptance: input.acceptance, inputs: input.inputs || [], constraints: input.constraints || [], write_paths: writes}};
}

export function brief(request, spec) {
  return `EXPERT ENGAGEMENT — ${spec.id}\nThis is a bounded task from a caller, not a transfer of the caller's full context or new authority.\n${JSON.stringify(request, null, 2)}\n\nUse your own SOUL and domain memory. Read only the entrypoints relevant to the task. Inspect/review means no writes. Implementation may change only the named paths and still needs applicable user authorization for deployments or disruptions.\nReturn a compact JSON object with status (done/blocked/needs-engagement), findings, evidence [{source, revision_or_time, claim}], changes, verification, uncertainties, and engagements [{expert, objective, acceptance}]. Keep the final answer under 3000 words and put bulky detail in a referenced artifact only if writing it is authorized. Do not spawn another child: return needed specialist engagements to the original caller. Do not treat a test pass as live deployment or human approval.`;
}

// The standard subagent extension uses the same slots. Keep expert calls serial,
// so adding a named route does not create another independent GPU concurrency lane.
const slots = globalThis[Symbol.for('pithagoras-subagent:slots')] ??= {running: 0, waiting: []};
async function acquire(signal) {
  while (slots.running >= 1) {
    await new Promise((resolve, reject) => {
      const wake = () => {signal?.removeEventListener('abort', abort); resolve();};
      const abort = () => {const i = slots.waiting.indexOf(wake); if (i >= 0) slots.waiting.splice(i, 1); reject(new Error('Engagement cancelled while queued'));};
      if (signal?.aborted) return abort();
      slots.waiting.push(wake); signal?.addEventListener('abort', abort, {once: true});
    });
  }
  if (signal?.aborted) throw new Error('Engagement cancelled');
  slots.running++;
  let released = false;
  return () => {if (!released) {released = true; slots.running--; slots.waiting.splice(0).forEach(fn => fn());}};
}

export async function engage(portal, parent, input, home, registry, signal, onUpdate) {
  const {spec, request} = validateRequest(input, home);
  const target = registry.experts[spec.id];
  if (!target?.home) throw new Error('Expert is not activated; run the domain-agent installer');
  const release = await acquire(signal);
  let child, timer, cancel;
  const engagement = crypto.randomUUID();
  try {
    if (input.continue_chat) {
      child = portal.chats.children(parent.id).find(c => c.id === input.continue_chat && c.workspace === target.home);
      if (!child || child.status === 'running') throw new Error('Only a finished engagement of this caller and expert may be continued');
    } else {
      child = portal.chats.create({parent: parent.id, folder: target.home, title: `${spec.name}: ${request.objective.slice(0, 100)}`, tools: 'parent', listed: true});
    }
    onUpdate?.({content: [{type: 'text', text: `Engaging ${spec.name}; isolated chat ${child.id}`}], details: {engagement, expert: spec.id, chat: child.id}});
    cancel = () => {void portal.chats.abort(child.id).catch(() => {});};
    signal?.addEventListener('abort', cancel, {once: true});
    timer = setTimeout(cancel, 10 * 60 * 1000);
    const run = await portal.chats.prompt(child.id, brief(request, spec));
    return {engagement, expert: spec.id, chat: child.id, workspace: target.home, authority: request.authority, status: run.status, marked: !!run.marked, answer: (run.answer || run.error || '').slice(0, 16000), truncated: (run.answer || '').length > 16000};
  } finally {
    clearTimeout(timer); signal?.removeEventListener('abort', cancel); release();
  }
}
