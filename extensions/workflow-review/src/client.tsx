import {useEffect, useState} from 'react';
import type {Portal} from '@pithagoras/extension-api';
import './client.css';

type Decision = {status: string; note: string; at: string; by: {name: string}};
type Proposal = {id: string; revision: string; title: string; owner?: string; kind: string; rationale: string; draft: string; validation: string; date: string; status: string; decision: Decision | null; previous_decision: Decision | null; evidence: {id: string; call: string; occurrences: number; sessions: number; evidence: {ref: string; cwd: string}[]}[]};
type Reviews = {proposals: Proposal[]; warnings: string[]; latest: {date: string; coverage: Record<string, {events: number; present: boolean; errors: string[]}>} | null};

export default function workflowReview(portal: Portal) {
  function ReviewPage() {
    const [data, setData] = useState<Reviews | null>(null);
    const [selected, select] = useState('');
    const [filter, setFilter] = useState('pending');
    const [note, setNote] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    async function refresh() {
      setError('');
      try { setData(await portal.api.json<Reviews>(portal.api.url('/reviews'))); }
      catch (e) { setError(e instanceof Error ? e.message : 'Unable to load reviews'); }
    }
    useEffect(() => { void refresh(); }, []);
    const visible = data?.proposals.filter(p => filter === 'all' || p.status === filter) || [];
    const current = visible.find(p => p.id === selected) || visible[0];
    useEffect(() => { setNote(current?.decision?.note || ''); }, [current?.id, current?.revision, current?.decision?.at]);
    async function decide(status: string) {
      if (!current) return;
      setBusy(true); setError(''); setNotice('');
      try {
        await portal.api.json(portal.api.url(`/proposals/${current.id}/decision`), {method: 'POST', body: JSON.stringify({status, revision: current.revision, note})});
        setNotice(status === 'approved' ? 'Draft approved. No code has been installed or run.' : `Decision saved: ${status}.`);
        await refresh();
      } catch (e) { setError(e instanceof Error ? e.message : 'Decision could not be saved'); }
      finally { setBusy(false); }
    }
    return <main className="wr-page">
      <header className="wr-heading"><div><p className="wr-eyebrow">DAILY WORKFLOW REVIEW</p><h1>Make repeated work reusable</h1><p>Review chat evidence and draft improvements. Approve a specific draft for implementation, reject it, or return to it later.</p></div><button disabled={busy} onClick={() => void refresh()}>Refresh</button></header>
      {error && <p role="alert" className="wr-error">{error}</p>}
      {notice && <p role="status" className="wr-notice">{notice}</p>}
      <section className="wr-summary" aria-label="Review summary">
        {['pending', 'approved', 'deferred', 'rejected'].map(status => <button key={status} className={filter === status ? 'wr-active' : ''} onClick={() => setFilter(status)}><strong>{data?.proposals.filter(p => p.status === status).length || 0}</strong><span>{status}</span></button>)}
      </section>
      <div className="wr-toolbar"><label>Show <select value={filter} onChange={e => setFilter(e.target.value)}>{['pending', 'approved', 'deferred', 'rejected', 'all'].map(s => <option key={s}>{s}</option>)}</select></label><span>Latest review: {data?.latest?.date || 'not yet available'} · Daily at 4 a.m. Toronto</span></div>
      {!data ? <p role="status">Loading reviews…</p> : !current ? <section className="wr-empty"><h2>{data.latest ? 'No proposals in this view' : 'Your first review is being prepared'}</h2><p>{data.latest ? 'Choose another status to review previous decisions.' : 'Refresh after the daily review finishes. Evidence collection can complete before draft generation.'}</p></section> : <div className="wr-layout">
        <nav className="wr-list" aria-label="Improvement proposals">{visible.map(p => <button key={p.id} onClick={() => select(p.id)} className={current.id === p.id ? 'wr-selected' : ''}><span className="wr-kind">{p.kind} · {p.date}</span><strong>{p.title}</strong><span>{p.status}</span></button>)}</nav>
        <article className="wr-detail" key={current.id}>
          <span className="wr-kind">{current.kind} / {current.status}{current.owner ? ` / owner: ${current.owner}` : ''}</span><h2>{current.title}</h2><p>{current.rationale}</p>
          {current.previous_decision && !current.decision && <p className="wr-notice">This draft changed after a previous decision. Review this version before approving it.</p>}
          <section><h3>Observed repetition</h3><p className="wr-muted">Counts are collected observations. Repetition may be a necessary freshness check; performance benefits are unmeasured.</p>{current.evidence.map(e => <details key={e.id}><summary>{e.occurrences} calls across {e.sessions} sessions · {e.id}</summary><pre>{e.call}</pre><ul>{e.evidence.map((ref, i) => <li key={i}><code>{ref.ref}</code></li>)}</ul></details>)}</section>
          <section><h3>Draft implementation</h3><p className="wr-muted">Generated draft · untested · no automatic execution</p><pre tabIndex={0} className="wr-code">{current.draft}</pre></section>
          <section><h3>Validation plan</h3><p>{current.validation}</p></section>
          <section className="wr-decision"><h3>Your decision</h3><p>Approval applies to this exact draft. It records permission to implement; it does not install or run the draft.</p><label htmlFor="wr-note">Review notes (optional)</label><textarea id="wr-note" value={note} maxLength={2000} onChange={e => setNote(e.target.value)} placeholder="Changes needed, constraints, or why this should be reused…" /><div className="wr-actions"><button className="wr-primary" disabled={busy} onClick={() => void decide('approved')}>Approve draft</button><button disabled={busy} onClick={() => void decide('deferred')}>Defer</button><button disabled={busy} onClick={() => void decide('rejected')}>Reject</button>{current.status !== 'pending' && <button disabled={busy} onClick={() => void decide('pending')}>Reopen</button>}</div>{current.decision && <p className="wr-muted">Saved by {current.decision.by.name} · {new Date(current.decision.at).toLocaleString()}</p>}</section>
        </article>
      </div>}
      {data?.latest && <details className="wr-coverage"><summary>Chat coverage and collection status</summary><ul>{Object.entries(data.latest.coverage).map(([source, c]) => <li key={source}><strong>{source}</strong>: {c.events} events {c.present ? '' : '(store absent)'} · {c.errors.length} read errors</li>)}</ul>{data.warnings.map(w => <p key={w}>{w}</p>)}</details>}
    </main>;
  }
  portal.slots.register('nav.page', {id: 'workflow-review', title: 'Workflow review', component: ReviewPage});
}
