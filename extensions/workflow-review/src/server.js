import os from 'node:os';
import path from 'node:path';
import { ReviewStore, ReviewError } from './store.js';

export default function workflowReview(portal) {
  const store = new ReviewStore(path.join(os.homedir(), '.local/share/chat-review'));
  portal.router.use((req, res, next) => {
    if (portal.http.person(req)?.role !== 'primary') return res.status(403).json({error: 'Only the owner can review private chat improvements'});
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  const answer = work => async (req, res) => {
    try { res.json(await work(req)); }
    catch (e) {
      portal.log(`workflow-review: ${e.message}`);
      res.status(e instanceof ReviewError ? e.status : 500).json({error: e instanceof ReviewError ? e.message : 'The review could not be loaded or saved'});
    }
  };
  portal.router.get('/reviews', answer(() => store.list()));
  portal.router.post('/proposals/:id/decision', portal.http.json({limit: '16kb'}), answer(req => store.decide(String(req.params.id), req.body, portal.http.person(req))));
  // Deliberately no agent tool for approving or executing a proposal.
}
