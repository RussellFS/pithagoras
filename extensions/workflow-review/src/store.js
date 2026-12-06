import { readFile, readdir, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';

export class ReviewError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export class ReviewStore {
  constructor(root) { this.root = root; this.queue = Promise.resolve(); }
  async decisions() {
    try { return JSON.parse(await readFile(path.join(this.root, 'decisions.json'), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return {items: {}, history: []}; throw e; }
  }
  async list() {
    let names;
    try { names = await readdir(this.root); }
    catch (e) { if (e.code === 'ENOENT') return {proposals: [], latest: null, warnings: []}; throw e; }
    const dates = names.filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort().reverse().slice(0, 30);
    const proposals = new Map(), warnings = [];
    let latest = null;
    for (const date of dates) {
      let report;
      try { report = JSON.parse(await readFile(path.join(this.root, date, 'proposals.json'), 'utf8')); }
      catch (e) { if (e.code !== 'ENOENT') warnings.push(`Cannot read review for ${date}`); continue; }
      latest ??= {date, generated_at: report.generated_at, coverage: report.coverage};
      for (const p of report.proposals || []) {
        if (/^[a-f0-9]{16}$/.test(p.id) && /^[a-f0-9]{64}$/.test(p.revision) && !proposals.has(p.id)) {
          proposals.set(p.id, {...p, date});
        }
      }
    }
    const decisions = await this.decisions();
    return {latest, warnings, proposals: [...proposals.values()].map(p => {
      const previous = decisions.items[p.id];
      const decision = previous?.revision === p.revision ? previous : null;
      return {...p, status: decision?.status || 'pending', decision, previous_decision: previous || null};
    })};
  }
  decide(id, body, person) {
    const work = async () => {
      if (!/^[a-f0-9]{16}$/.test(id) || !body || !['approved', 'rejected', 'deferred', 'pending'].includes(body.status) || typeof body.revision !== 'string' || typeof (body.note ?? '') !== 'string' || (body.note || '').length > 2000) {
        throw new ReviewError(400, 'Invalid decision');
      }
      const proposal = (await this.list()).proposals.find(p => p.id === id);
      if (!proposal) throw new ReviewError(404, 'Proposal not found');
      if (proposal.revision !== body.revision) throw new ReviewError(409, 'This draft changed. Refresh and review the current version.');
      const decisions = await this.decisions();
      const decision = {id, revision: body.revision, status: body.status, note: body.note || '', at: new Date().toISOString(), by: {id: person.id, name: person.name}};
      decisions.items[id] = decision;
      decisions.history.push(decision);
      await mkdir(this.root, {recursive: true, mode: 0o700});
      const target = path.join(this.root, 'decisions.json');
      await writeFile(target+'.tmp', JSON.stringify(decisions, null, 2), {mode: 0o600});
      await rename(target+'.tmp', target);
      return decision;
    };
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }
}
