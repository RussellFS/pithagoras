import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ReviewStore} from '../src/store.js';
import register from '../src/server.js';

const id = '0123456789abcdef', revision = 'a'.repeat(64);
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'review-store-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const folder = path.join(root, '2026-12-05');
  await mkdir(folder);
  const file = path.join(folder, 'proposals.json');
  const proposal = {id, revision, title: 'Test', draft: 'never execute', evidence: []};
  await writeFile(file, JSON.stringify({proposals: [proposal]}));
  return {root, file, proposal, store: new ReviewStore(root)};
}

test('decisions persist against the exact draft and are auditable', async t => {
  const {store, root} = await fixture(t);
  await store.decide(id, {revision, status: 'approved', note: 'Keep output bounded'}, {id: 'owner', name: 'Owner'});
  assert.equal((await store.list()).proposals[0].status, 'approved');
  const record = JSON.parse(await readFile(path.join(root, 'decisions.json')));
  assert.equal(record.history.length, 1);
  assert.equal(record.items[id].by.id, 'owner');
});

test('changed drafts reset approval and stale submissions fail', async t => {
  const {store, file, proposal} = await fixture(t);
  await store.decide(id, {revision, status: 'approved'}, {id: 'owner'});
  await writeFile(file, JSON.stringify({proposals: [{...proposal, revision: 'b'.repeat(64)}]}));
  const p = (await store.list()).proposals[0];
  assert.equal(p.status, 'pending');
  assert.equal(p.previous_decision.status, 'approved');
  await assert.rejects(store.decide(id, {revision, status: 'approved'}, {id: 'owner'}), e => e.status === 409);
});

test('invalid decisions and unknown proposal IDs are refused', async t => {
  const {store} = await fixture(t);
  await assert.rejects(store.decide('../escape', {revision, status: 'approved'}, {}), e => e.status === 400);
  await assert.rejects(store.decide(id, {revision, status: 'execute'}, {}), e => e.status === 400);
  await assert.rejects(store.decide('f'.repeat(16), {revision, status: 'approved'}, {}), e => e.status === 404);
});

test('serialized concurrent decisions retain audit history', async t => {
  const {store} = await fixture(t);
  await Promise.all(['deferred', 'approved'].map(status => store.decide(id, {revision, status}, {id: 'owner'})));
  assert.equal((await store.decisions()).history.length, 2);
});

test('only primary-user requests reach the review routes', () => {
  let middleware;
  register({router: {use(fn) {middleware = fn;}, get() {}, post() {}}, http: {person: req => req.person, json: () => () => {}}, log() {}});
  let next = false, status;
  const res = {status(s) {status = s; return this;}, json() {}, setHeader() {}};
  middleware({person: {role: 'colleague'}}, res, () => {next = true;});
  assert.equal(status, 403);
  assert.equal(next, false);
  middleware({person: {role: 'primary'}}, res, () => {next = true;});
  assert.equal(next, true);
});
