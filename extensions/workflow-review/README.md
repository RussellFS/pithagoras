# Workflow review inbox

The **Workflow review** page in the Pithagoras sidebar shows the last 30 days of proposals from `~/.local/share/chat-review`. It includes observed repetition, exact source references, draft text, a validation plan, optional review notes, and Approve / Reject / Defer / Reopen controls. A changed draft revision returns to pending. Counts changing alone do not change the draft revision. No generated code is installed or executed by this extension.

Approval records permission to implement the exact draft, with the primary user's identity, timestamp, revision, and notes in `decisions.json`; decision history is retained. Implementation and testing are a separate step. This extension exposes no approval tool to chat agents. Its API uses the portal's existing login and additionally requires the primary role. It renders model content as plain text, not executable HTML.

Build with `node build.mjs`; validate with `npm test` and the repository's `node_modules/.bin/tsc -p tsconfig.json`. Install in Settings → Extensions using the local folder `/home/rs/Projects/pithagoras/extensions/workflow-review`, or with `pi install` followed by a portal restart while chats are idle.

Page: `/x/pithagoras-workflow-review/workflow-review`

API routes under `/api/x/pithagoras-workflow-review`:

- `GET /reviews`: available proposals, decisions, and source coverage.
- `POST /proposals/:id/decision`: `{revision, status, note}`; status is `approved`, `rejected`, `deferred`, or `pending`. A stale revision returns 409. Writes are serialized and atomically replaced.
